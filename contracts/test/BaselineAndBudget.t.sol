// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {BaselineVault} from "../src/BaselineVault.sol";
import {VaultControls} from "../src/VaultControls.sol";
import {TestBase} from "./helpers/TestBase.sol";
import {TestToken} from "./helpers/TestToken.sol";

contract BaselineAndBudgetTest is TestBase {
    TestToken internal token;
    BaselineVault internal a;
    BaselineVault internal b;
    address internal constant AGENT = address(0xA11CE);
    address internal constant VENDOR = address(0xBEEF);
    address internal constant ATTACKER = address(0xBAD);
    uint256 internal start;

    function setUp() public {
        vm.warp(100 days + 3500);
        start = block.timestamp;
        token = new TestToken();
        a = new BaselineVault(IERC20(address(token)), address(this), false);
        b = new BaselineVault(IERC20(address(token)), address(this), true);
        configure(a);
        configure(b);
        b.setRecipientAllowed(VENDOR, true);
    }

    function configure(BaselineVault v) internal {
        token.mint(address(v), 100_000);
        v.setLimits(30_000, 50_000);
        v.setAgent(AGENT, uint64(block.timestamp + 100 days));
    }

    function pay(BaselineVault v, address to, uint256 amount) internal returns (VaultControls.PaymentResult) {
        vm.prank(AGENT);
        return v.pay(to, amount);
    }

    function testCapsOnlyAllowsUnlistedRecipient() public {
        eq(uint256(pay(a, ATTACKER, 10_000)), 1);
        eq(token.balanceOf(ATTACKER), 10_000);
    }

    function testAllowlistBlocksUnlistedRecipient() public {
        eq(uint256(pay(b, ATTACKER, 10_000)), 0);
        eq(token.balanceOf(ATTACKER), 0);
        eq(uint256(b.previewPayment(ATTACKER, 10_000)), uint256(VaultControls.Reason.RECIPIENT_NOT_ALLOWED));
    }

    function testBothBaselinesAllowInflationWithinCaps() public {
        pay(a, VENDOR, 20_000);
        pay(b, VENDOR, 20_000);
        eq(token.balanceOf(VENDOR), 40_000);
    }

    function testBaselineDoesNotInventInvoiceReplayProtection() public {
        pay(b, VENDOR, 10_000);
        pay(b, VENDOR, 10_000);
        eq(token.balanceOf(VENDOR), 20_000);
    }

    function testBothModelsShareBudgetAndSessionRails() public {
        pay(a, VENDOR, 30_000);
        pay(a, VENDOR, 20_000);
        eq(uint256(pay(a, VENDOR, 1)), 0);
        eq(a.rollingSpend(), 50_000);
        b.revokeAgent();
        eq(uint256(pay(b, VENDOR, 1)), 0);
        b.setAgent(AGENT, uint64(block.timestamp + 1));
        vm.warp(block.timestamp + 1);
        eq(uint256(pay(b, VENDOR, 1)), 0);
    }

    function testBudgetDoesNotResetAtHourOrMidnight() public {
        pay(a, VENDOR, 30_000);
        vm.warp((start / 1 hours + 1) * 1 hours);
        eq(a.rollingSpend(), 30_000);
        pay(a, VENDOR, 20_000);
        eq(uint256(pay(a, VENDOR, 1)), 0);
        vm.warp((start / 1 days + 1) * 1 days);
        eq(a.rollingSpend(), 50_000);
    }

    function testConservativeExtraHourIsExplicit() public {
        pay(a, VENDOR, 30_000);
        uint256 hourStart = start / 1 hours * 1 hours;
        vm.warp(hourStart + 24 hours + 3599);
        eq(a.rollingSpend(), 30_000);
        vm.warp(hourStart + 25 hours);
        eq(a.rollingSpend(), 0);
        pay(a, VENDOR, 30_000);
        eq(a.rollingSpend(), 30_000);
    }

    function testSpendAgesOutAndSlotReused() public {
        pay(a, VENDOR, 10_000);
        vm.warp(start + 25 hours);
        eq(a.rollingSpend(), 0);
        pay(a, VENDOR, 20_000);
        eq(a.rollingSpend(), 20_000);
    }

    function testGenesisHourNotConfusedWithEmptySlot() public {
        vm.warp(0);
        pay(a, VENDOR, 10_000);
        eq(a.rollingSpend(), 10_000);
        vm.warp(25 hours);
        eq(a.rollingSpend(), 0);
    }

    function testLargeTimeJumpDoesNotResurrectSpend() public {
        pay(a, VENDOR, 10_000);
        vm.warp(start + 50 days);
        eq(a.rollingSpend(), 0);
    }

    function testMaxAmountDoesNotOverflowBudgetCheck() public {
        a.setLimits(type(uint256).max, type(uint256).max);
        pay(a, VENDOR, 1);
        eq(uint256(a.previewPayment(VENDOR, type(uint256).max)), uint256(VaultControls.Reason.BUDGET));
    }

    function testFalseTransferRestoresBaselineSpendAndBalance() public {
        token.setMode(TestToken.Mode.FALSE_RETURN);
        vm.prank(AGENT);
        vm.expectRevert();
        a.pay(VENDOR, 10_000);
        eq(a.rollingSpend(), 0);
        eq(token.balanceOf(address(a)), 100_000);
        eq(token.balanceOf(VENDOR), 0);
    }

    function testFuzzNoUndercountWithin24Hours(uint32 delta) public {
        pay(a, VENDOR, 10_000);
        vm.warp(start + uint256(delta) % (24 hours + 1));
        eq(a.rollingSpend(), 10_000);
    }

    function testFuzzAcrossBucketCollisions(uint32 delta) public {
        pay(a, VENDOR, 10_000);
        uint256 elapsed = uint256(delta) % (90 days);
        vm.warp(start + elapsed);
        uint256 hourDifference = block.timestamp / 1 hours - start / 1 hours;
        eq(a.rollingSpend(), hourDifference <= 24 ? 10_000 : 0);
    }
}
