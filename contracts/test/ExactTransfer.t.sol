// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafePayVault} from "../src/SafePayVault.sol";
import {BaselineVault} from "../src/BaselineVault.sol";
import {VaultControls} from "../src/VaultControls.sol";
import {TestBase} from "./helpers/TestBase.sol";

/// @dev Local hostile-token fixture only. It does not model a specific tUSD8 implementation.
contract BalanceBehaviorToken is IERC20 {
    enum Mode {
        NORMAL,
        RECIPIENT_FEE,
        SENDER_FEE,
        NO_TRANSFER,
        RECIPIENT_BONUS,
        UNDERDEBIT,
        DEBIT_ONLY,
        VAULT_INCREASE,
        RECIPIENT_DECREASE,
        NO_RETURN
    }

    Mode public mode;
    uint256 public override totalSupply;
    mapping(address => uint256) public override balanceOf;
    mapping(address => mapping(address => uint256)) public override allowance;

    function setMode(Mode next) external { mode = next; }

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
        totalSupply += amount;
        emit Transfer(address(0), to, amount);
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        allowance[from][msg.sender] -= amount;
        return _transfer(from, to, amount);
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        return _transfer(msg.sender, to, amount);
    }

    function _transfer(address from, address to, uint256 amount) internal returns (bool) {
        if (mode == Mode.NO_TRANSFER) {
            emit Transfer(from, to, amount); // Even a plausible event cannot establish payment.
            return true;
        }
        if (mode == Mode.VAULT_INCREASE) {
            balanceOf[from] += 1;
            balanceOf[to] += amount;
            totalSupply += amount + 1;
        } else if (mode == Mode.RECIPIENT_DECREASE) {
            balanceOf[from] -= amount;
            balanceOf[to] -= 1;
            totalSupply -= amount + 1;
        } else {
            uint256 debit = amount;
            uint256 credit = amount;
            if (mode == Mode.RECIPIENT_FEE) credit -= 1;
            if (mode == Mode.SENDER_FEE) debit += 1;
            if (mode == Mode.RECIPIENT_BONUS) credit += 1;
            if (mode == Mode.UNDERDEBIT) debit -= 1;
            if (mode == Mode.DEBIT_ONLY) credit = 0;
            balanceOf[from] -= debit;
            balanceOf[to] += credit;
            if (debit >= credit) totalSupply -= debit - credit;
            else totalSupply += credit - debit;
        }
        emit Transfer(from, to, amount);
        if (mode == Mode.NO_RETURN) assembly ("memory-safe") { return(0, 0) }
        return true;
    }
}

contract ExactTransferTest is TestBase {
    BalanceBehaviorToken internal token;
    BaselineVault internal a;
    BaselineVault internal b;
    SafePayVault internal c;
    address internal constant AGENT = address(0xA11CE);
    address[3] internal recipients = [address(0xBE01), address(0xBE02), address(0xBE03)];
    bytes32 internal constant VID = keccak256("exact-transfer-vendor");
    bytes32 internal constant INV = keccak256("exact-transfer-invoice");
    bytes32 internal constant EXTRA = keccak256("exact-transfer-extra");
    // Literal ABI selector also lets these regressions run against the pre-fix source.
    bytes4 internal constant DELTA_ERROR = bytes4(keccak256("UnexpectedTokenBalanceDelta()"));

    function setUp() public {
        vm.warp(100 days + 3500);
        token = new BalanceBehaviorToken();
        a = new BaselineVault(IERC20(address(token)), address(this), false);
        b = new BaselineVault(IERC20(address(token)), address(this), true);
        c = new SafePayVault(IERC20(address(token)), address(this), 60);
        b.setRecipientAllowed(recipients[1], true);
        c.registerVendor(VID, recipients[2]);
        for (uint256 i; i < 3; ++i) {
            VaultControls v = _vault(i);
            token.mint(address(v), 100_000);
            token.mint(recipients[i], 777);
            v.setLimits(30_000, 50_000);
            v.setAgent(AGENT, uint64(block.timestamp + 7200));
        }
        bytes32 seed = keccak256("seed-spend");
        _approve(seed, 2_000);
        _settleAll(seed, 2_000); // Failed attempts must preserve existing spend, not just zero.
        _approve(INV, 10_000);
    }

    function _vault(uint256 i) internal view returns (VaultControls) {
        return i == 0 ? VaultControls(a) : i == 1 ? VaultControls(b) : VaultControls(c);
    }

    function _approve(bytes32 id, uint256 amount) internal {
        c.approveInvoice(id, VID, amount, keccak256("test invoice"), uint64(block.timestamp + 3600));
    }

    function _callPay(uint256 i, bytes32 id, uint256 amount) internal returns (VaultControls.PaymentResult) {
        if (i == 0) return a.pay(recipients[i], amount);
        if (i == 1) return b.pay(recipients[i], amount);
        return c.pay(id);
    }

    function _buckets(VaultControls v) internal view returns (bytes32 hash) {
        for (uint256 i; i < 25; ++i) hash = keccak256(abi.encode(hash, v.bucketAt(i)));
    }

    function _settleAll(bytes32 id, uint256 amount) internal {
        for (uint256 i; i < 3; ++i) {
            VaultControls v = _vault(i);
            uint256 beforeVault = token.balanceOf(address(v));
            uint256 beforeRecipient = token.balanceOf(recipients[i]);
            uint256 beforeSpend = v.rollingSpend();
            vm.prank(AGENT);
            eq(uint256(_callPay(i, id, amount)), uint256(VaultControls.PaymentResult.SETTLED));
            eq(token.balanceOf(address(v)), beforeVault - amount);
            eq(token.balanceOf(recipients[i]), beforeRecipient + amount);
            eq(v.rollingSpend(), beforeSpend + amount);
        }
        eq(uint256(c.invoiceOf(id).state), uint256(SafePayVault.InvoiceState.PAID));
    }

    function _rejectAll(BalanceBehaviorToken.Mode mode, bytes32 id, uint256 amount) internal {
        token.setMode(mode);
        for (uint256 i; i < 3; ++i) {
            VaultControls v = _vault(i);
            uint256 beforeVault = token.balanceOf(address(v));
            uint256 beforeRecipient = token.balanceOf(recipients[i]);
            uint256 beforeSupply = token.totalSupply();
            uint256 beforeSpend = v.rollingSpend();
            bytes32 beforeBuckets = _buckets(v);
            bytes32 beforeInvoice = keccak256(abi.encode(c.invoiceOf(id)));
            vm.prank(AGENT);
            vm.expectRevert(DELTA_ERROR);
            _callPay(i, id, amount);
            eq(token.balanceOf(address(v)), beforeVault);
            eq(token.balanceOf(recipients[i]), beforeRecipient);
            eq(token.totalSupply(), beforeSupply);
            eq(v.rollingSpend(), beforeSpend);
            yes(_buckets(v) == beforeBuckets);
            yes(keccak256(abi.encode(c.invoiceOf(id))) == beforeInvoice);
        }
        token.setMode(BalanceBehaviorToken.Mode.NORMAL);
        _settleAll(id, amount); // Same invoice remains usable once token behavior is restored.
    }

    function testRecipientFeeRevertsAllModelsAndRestoresState() public { _rejectAll(BalanceBehaviorToken.Mode.RECIPIENT_FEE, INV, 10_000); }
    function testSenderFeeRevertsAllModelsAndRestoresState() public { _rejectAll(BalanceBehaviorToken.Mode.SENDER_FEE, INV, 10_000); }
    function testTrueWithNoTransferRevertsAllModels() public { _rejectAll(BalanceBehaviorToken.Mode.NO_TRANSFER, INV, 10_000); }
    function testRecipientBonusRevertsAllModels() public { _rejectAll(BalanceBehaviorToken.Mode.RECIPIENT_BONUS, INV, 10_000); }
    function testUnderdebitRevertsAllModels() public { _rejectAll(BalanceBehaviorToken.Mode.UNDERDEBIT, INV, 10_000); }
    function testDebitWithoutCreditRevertsAllModels() public { _rejectAll(BalanceBehaviorToken.Mode.DEBIT_ONLY, INV, 10_000); }
    function testVaultIncreaseUsesDeltaErrorNotArithmeticPanic() public { _rejectAll(BalanceBehaviorToken.Mode.VAULT_INCREASE, INV, 10_000); }
    function testRecipientDecreaseUsesDeltaErrorNotArithmeticPanic() public { _rejectAll(BalanceBehaviorToken.Mode.RECIPIENT_DECREASE, INV, 10_000); }
    function testNormalExactTransfersRemainSupportedAllModels() public { _settleAll(INV, 10_000); }
    function testNoReturnExactTransfersRemainSupportedAllModels() public {
        token.setMode(BalanceBehaviorToken.Mode.NO_RETURN);
        _settleAll(INV, 10_000);
    }

    function testRecipientFeeAtOneBaseUnitRevertsAllModels() public {
        _approve(EXTRA, 1);
        _rejectAll(BalanceBehaviorToken.Mode.RECIPIENT_FEE, EXTRA, 1);
    }

    function testSenderFeeAtOneBaseUnitRevertsAllModels() public {
        _approve(EXTRA, 1);
        _rejectAll(BalanceBehaviorToken.Mode.SENDER_FEE, EXTRA, 1);
    }

    function testFuzzBalanceMismatchRollsBackAllModels(uint96 raw, uint8 rawMode) public {
        uint256 amount = uint256(raw) % 30_000 + 1;
        _approve(EXTRA, amount);
        _rejectAll(BalanceBehaviorToken.Mode(uint256(rawMode) % 8 + 1), EXTRA, amount);
    }
}
