// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafePayVault} from "../src/SafePayVault.sol";
import {VaultControls} from "../src/VaultControls.sol";
import {TestBase} from "./helpers/TestBase.sol";
import {TestToken} from "./helpers/TestToken.sol";

contract SafePayHandler is TestBase {
    SafePayVault public vault;
    TestToken public token;
    address public constant AGENT = address(0xA11CE);
    address public constant VENDOR = address(0xBEEF);
    bytes32 public constant VID = keccak256("invariant-vendor");
    uint256 public count;
    uint256 public settled;
    uint256 public settlementCount;
    uint256[] public paidTimes;
    uint256[] public paidAmounts;
    mapping(bytes32 => bool) public ghostPaid;
    mapping(bytes32 => uint256) public approvedAmount;

    constructor() {
        token = new TestToken();
        vault = new SafePayVault(IERC20(address(token)), address(this), 60);
        token.mint(address(vault), 1_000_000_000);
        vault.setLimits(30_000, 50_000);
        vault.setAgent(AGENT, uint64(block.timestamp + 100 days));
        vault.registerVendor(VID, VENDOR);
    }

    function approve(uint96 raw) external {
        bytes32 id = bytes32(++count);
        uint256 amount = uint256(raw) % 30_000 + 1;
        approvedAmount[id] = amount;
        vault.approveInvoice(
            id, VID, amount, keccak256(abi.encode(id, amount)), uint64(block.timestamp + 100 days)
        );
    }

    function pay(uint256 raw) external {
        if (count == 0) return;
        bytes32 id = bytes32(raw % count + 1);
        vm.prank(AGENT);
        VaultControls.PaymentResult result = vault.pay(id);
        if (result == VaultControls.PaymentResult.SETTLED) {
            yes(!ghostPaid[id]);
            ghostPaid[id] = true;
            settled += approvedAmount[id];
            ++settlementCount;
            paidTimes.push(block.timestamp);
            paidAmounts.push(approvedAmount[id]);
        }
    }

    function revoke(uint256 raw) external {
        if (count == 0) return;
        bytes32 id = bytes32(raw % count + 1);
        if (vault.invoiceOf(id).state == SafePayVault.InvoiceState.APPROVED) vault.revokeInvoice(id);
    }

    function togglePause() external {
        if (vault.paused()) vault.unpause();
        else vault.pause();
    }

    function rotateSession(bool revoke_) external {
        if (revoke_) vault.revokeAgent();
        else vault.setAgent(AGENT, uint64(block.timestamp + 100 days));
    }

    function advance(uint32 raw) external {
        vm.warp(block.timestamp + uint256(raw) % (26 hours));
    }

    function changeLimits(uint96 raw) external {
        uint256 limit = uint256(raw) % 100_000 + 1;
        vault.setLimits(limit < 30_000 ? limit : 30_000, limit);
    }

    function recentActualSpend() external view returns (uint256 total) {
        for (uint256 i; i < paidTimes.length; ++i) {
            if (block.timestamp - paidTimes[i] <= 24 hours) total += paidAmounts[i];
        }
    }
}

contract SafePayInvariantTest is TestBase {
    struct FuzzSelector {
        address addr;
        bytes4[] selectors;
    }

    struct FuzzArtifactSelector {
        string artifact;
        bytes4[] selectors;
    }

    struct FuzzInterface {
        address addr;
        string[] artifacts;
    }
    SafePayHandler internal handler;
    address[] internal targets;

    function setUp() public {
        vm.warp(100 days);
        handler = new SafePayHandler();
        handler.approve(9_999);
        handler.pay(0); // Ensure every campaign begins with an actual nonzero settlement.
        targets.push(address(handler));
    }

    // Same discovery ABI as forge-std StdInvariant, avoiding an unnecessary test dependency.
    function targetContracts() public view returns (address[] memory) {
        return targets;
    }

    function targetArtifactSelectors() public pure returns (FuzzArtifactSelector[] memory) {
        return new FuzzArtifactSelector[](0);
    }

    function targetArtifacts() public pure returns (string[] memory) {
        return new string[](0);
    }

    function excludeArtifacts() public pure returns (string[] memory) {
        return new string[](0);
    }

    function targetSenders() public pure returns (address[] memory) {
        return new address[](0);
    }

    function excludeSenders() public pure returns (address[] memory) {
        return new address[](0);
    }

    function excludeContracts() public pure returns (address[] memory) {
        return new address[](0);
    }

    function targetInterfaces() public pure returns (FuzzInterface[] memory) {
        return new FuzzInterface[](0);
    }

    function targetSelectors() public pure returns (FuzzSelector[] memory) {
        return new FuzzSelector[](0);
    }

    function excludeSelectors() public pure returns (FuzzSelector[] memory) {
        return new FuzzSelector[](0);
    }

    function invariantConservation() public view {
        TestToken t = handler.token();
        SafePayVault v = handler.vault();
        eq(t.balanceOf(address(v)) + t.balanceOf(handler.VENDOR()), 1_000_000_000);
        eq(t.balanceOf(handler.VENDOR()), handler.settled());
    }

    function invariantRollingWindowNeverUndercounts() public view {
        yes(handler.vault().rollingSpend() >= handler.recentActualSpend());
    }

    function invariantInvoiceFieldsAndSettlementAgree() public view {
        SafePayVault v = handler.vault();
        uint256 paid;
        for (uint256 i = 1; i <= handler.count(); ++i) {
            bytes32 id = bytes32(i);
            SafePayVault.Invoice memory inv = v.invoiceOf(id);
            eq(inv.amount, handler.approvedAmount(id));
            eq(inv.recipient, handler.VENDOR());
            eq(inv.vendorEpoch, 1);
            yes((inv.state == SafePayVault.InvoiceState.PAID) == handler.ghostPaid(id));
            if (inv.state == SafePayVault.InvoiceState.PAID) ++paid;
        }
        eq(paid, handler.settlementCount());
    }
}
