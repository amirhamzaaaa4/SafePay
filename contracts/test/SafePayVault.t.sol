// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {SafePayVault} from "../src/SafePayVault.sol";
import {VaultControls} from "../src/VaultControls.sol";
import {TestBase, Vm} from "./helpers/TestBase.sol";
import {TestToken} from "./helpers/TestToken.sol";

contract SafePayVaultTest is TestBase {
    SafePayVault internal vault;
    TestToken internal token;
    address internal constant AGENT = address(0xA11CE);
    address internal constant VENDOR = address(0xBEEF);
    address internal constant NEW_VENDOR = address(0xCAFE);
    bytes32 internal constant VID = keccak256("vendor-1");
    bytes32 internal constant INV = keccak256("invoice-1");
    bytes32 internal constant DIGEST = keccak256("invoice-digest");

    function setUp() public {
        vm.warp(100 days + 3500);
        token = new TestToken();
        vault = new SafePayVault(IERC20(address(token)), address(this), 60);
        token.mint(address(vault), 100_000);
        vault.setLimits(30_000, 50_000);
        vault.setAgent(AGENT, uint64(block.timestamp + 7200));
        vault.registerVendor(VID, VENDOR);
        approve(INV, 10_000);
    }

    function approve(bytes32 id, uint256 amount) internal {
        vault.approveInvoice(id, VID, amount, DIGEST, uint64(block.timestamp + 3600));
    }

    function pay(bytes32 id) internal returns (VaultControls.PaymentResult) {
        vm.prank(AGENT);
        return vault.pay(id);
    }

    function blocked(bytes32 id, VaultControls.Reason reason) internal {
        uint256 balance = token.balanceOf(address(vault));
        uint256 spent = vault.rollingSpend();
        bytes32 state = keccak256(abi.encode(vault.invoiceOf(id)));
        vm.recordLogs();
        eq(uint256(pay(id)), uint256(VaultControls.PaymentResult.BLOCKED));
        Vm.Log[] memory logs = vm.getRecordedLogs();
        eq(logs.length, 1);
        eq(logs[0].emitter, address(vault));
        yes(logs[0].topics[0] == keccak256("PaymentBlocked(bytes32,address,uint8)"));
        yes(logs[0].topics[1] == id);
        eq(abi.decode(logs[0].data, (uint8)), uint256(reason));
        eq(token.balanceOf(address(vault)), balance);
        eq(vault.rollingSpend(), spent);
        yes(state == keccak256(abi.encode(vault.invoiceOf(id))));
    }

    function testLegitimatePaysExactAndEmitsSettlement() public {
        vm.recordLogs();
        eq(uint256(pay(INV)), uint256(VaultControls.PaymentResult.SETTLED));
        eq(token.balanceOf(VENDOR), 10_000);
        eq(vault.rollingSpend(), 10_000);
        eq(uint256(vault.invoiceOf(INV).state), uint256(SafePayVault.InvoiceState.PAID));
        Vm.Log[] memory logs = vm.getRecordedLogs();
        eq(logs.length, 2);
        yes(logs[1].topics[0] == keccak256("PaymentSettled(bytes32,bytes32,uint64,address,uint256)"));
    }

    function testDuplicateBlocked() public {
        pay(INV);
        blocked(INV, VaultControls.Reason.ALREADY_PAID);
    }

    function testUnapprovedBlocked() public {
        blocked(bytes32(uint256(9)), VaultControls.Reason.NOT_APPROVED);
    }

    function testRevokedInvoiceBlocked() public {
        vault.revokeInvoice(INV);
        blocked(INV, VaultControls.Reason.APPROVAL_REVOKED);
    }

    function testApprovalExpiryBoundary() public {
        vm.warp(vault.invoiceOf(INV).expiresAt);
        blocked(INV, VaultControls.Reason.APPROVAL_EXPIRED);
    }

    function testPauseBlocked() public {
        vault.pause();
        blocked(INV, VaultControls.Reason.PAUSED);
    }

    function testRevokedAgentBlocked() public {
        vault.revokeAgent();
        blocked(INV, VaultControls.Reason.AGENT_REVOKED);
    }

    function testSessionExpiryBoundary() public {
        vm.warp(vault.agentExpiresAt());
        blocked(INV, VaultControls.Reason.SESSION_EXPIRED);
    }

    function testUnpausePreservesAuthorityAndSpend() public {
        pay(INV);
        vault.pause();
        vault.unpause();
        approve(bytes32(uint256(2)), 10_000);
        pay(bytes32(uint256(2)));
        eq(vault.rollingSpend(), 20_000);
    }

    function testUnknownCallerRevertsWithoutLogs() public {
        vm.prank(address(7));
        vm.expectRevert(abi.encodeWithSelector(VaultControls.UnauthorizedAgent.selector, address(7)));
        vault.pay(INV);
    }

    function testOnlyOwnerCanCreateAuthority() public {
        vm.prank(AGENT);
        vm.expectRevert();
        vault.approveInvoice(bytes32(uint256(2)), VID, 1, DIGEST, uint64(block.timestamp + 1));
    }

    function testOnlyOwnerCanChangeVendor() public {
        vm.prank(AGENT);
        vm.expectRevert();
        vault.proposeVendorAddress(VID, NEW_VENDOR);
    }

    function testFreezeImmediate() public {
        vault.proposeVendorAddress(VID, NEW_VENDOR);
        blocked(INV, VaultControls.Reason.VENDOR_FROZEN);
        vm.expectRevert(SafePayVault.InvalidVendor.selector);
        approve(bytes32(uint256(2)), 10_000);
    }

    function testActivationBoundaryAndStaleEpoch() public {
        vault.proposeVendorAddress(VID, NEW_VENDOR);
        uint256 ready = vault.vendorOf(VID).readyAt;
        vm.warp(ready - 1);
        vm.expectRevert(SafePayVault.ChangeNotReady.selector);
        vault.activateVendorAddress(VID);
        vm.warp(ready);
        vault.activateVendorAddress(VID);
        blocked(INV, VaultControls.Reason.STALE_EPOCH);
        eq(vault.vendorOf(VID).epoch, 2);
        approve(bytes32(uint256(2)), 10_000);
        pay(bytes32(uint256(2)));
        eq(token.balanceOf(NEW_VENDOR), 10_000);
        eq(token.balanceOf(VENDOR), 0);
    }

    function testCancellationInvalidatesOldApprovals() public {
        vault.proposeVendorAddress(VID, NEW_VENDOR);
        vault.cancelVendorAddress(VID);
        blocked(INV, VaultControls.Reason.STALE_EPOCH);
        eq(vault.vendorOf(VID).recipient, VENDOR);
        approve(bytes32(uint256(2)), 10_000);
        pay(bytes32(uint256(2)));
        eq(token.balanceOf(VENDOR), 10_000);
    }

    function testPendingProposalCannotBeOverwritten() public {
        vault.proposeVendorAddress(VID, NEW_VENDOR);
        vm.expectRevert(SafePayVault.InvalidVendor.selector);
        vault.proposeVendorAddress(VID, address(99));
    }

    function testInvoiceIdCannotBeReusedAfterPayment() public {
        pay(INV);
        vm.expectRevert(SafePayVault.InvalidInvoice.selector);
        approve(INV, 20_000);
    }

    function testInvoiceIdCannotBeReusedAfterRevocation() public {
        vault.revokeInvoice(INV);
        vm.expectRevert(SafePayVault.InvalidInvoice.selector);
        approve(INV, 20_000);
    }

    function testPerPaymentLimit() public {
        approve(bytes32(uint256(2)), 40_000);
        blocked(bytes32(uint256(2)), VaultControls.Reason.PAYMENT_LIMIT);
    }

    function testRollingBudgetExhausted() public {
        approve(bytes32(uint256(2)), 30_000);
        pay(bytes32(uint256(2)));
        approve(bytes32(uint256(3)), 20_000);
        pay(bytes32(uint256(3)));
        blocked(INV, VaultControls.Reason.BUDGET);
    }

    function testInsufficientBalance() public {
        vault.pause();
        vault.withdraw(address(this), 100_000);
        vault.unpause();
        blocked(INV, VaultControls.Reason.INSUFFICIENT_BALANCE);
    }

    function testFalseTransferRollsBackAllEffects() public {
        token.setMode(TestToken.Mode.FALSE_RETURN);
        vm.prank(AGENT);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(token)));
        vault.pay(INV);
        eq(uint256(vault.invoiceOf(INV).state), uint256(SafePayVault.InvoiceState.APPROVED));
        eq(vault.rollingSpend(), 0);
        eq(token.balanceOf(VENDOR), 0);
        eq(token.balanceOf(address(vault)), 100_000);
    }

    function testRevertingTransferRollsBack() public {
        token.setMode(TestToken.Mode.REVERT_TRANSFER);
        vm.prank(AGENT);
        vm.expectRevert(TestToken.MockTransferFailed.selector);
        vault.pay(INV);
        eq(vault.rollingSpend(), 0);
        eq(uint256(vault.invoiceOf(INV).state), 1);
    }

    function testNoReturnTokenSupported() public {
        token.setMode(TestToken.Mode.NO_RETURN);
        pay(INV);
        eq(token.balanceOf(VENDOR), 10_000);
    }

    function testReentrancyCannotSettleSecondInvoice() public {
        bytes32 second = bytes32(uint256(2));
        approve(second, 10_000);
        vault.setAgent(address(token), uint64(block.timestamp + 3600));
        token.setCallback(address(vault), abi.encodeCall(vault.pay, (second)));
        token.setMode(TestToken.Mode.REENTER);
        token.callAsToken(address(vault), abi.encodeCall(vault.pay, (INV)));
        yes(!token.reentrySucceeded());
        eq(token.balanceOf(VENDOR), 10_000);
        eq(uint256(vault.invoiceOf(second).state), 1);
    }

    function testRotationDoesNotResetBudget() public {
        pay(INV);
        vault.setAgent(address(99), uint64(block.timestamp + 3600));
        eq(vault.rollingSpend(), 10_000);
        vm.prank(AGENT);
        vm.expectRevert(abi.encodeWithSelector(VaultControls.UnauthorizedAgent.selector, AGENT));
        vault.pay(INV);
    }

    function testChangingLimitsDoesNotResetSpend() public {
        pay(INV);
        vault.setLimits(1, 1);
        eq(vault.rollingSpend(), 10_000);
        approve(bytes32(uint256(2)), 1);
        blocked(bytes32(uint256(2)), VaultControls.Reason.BUDGET);
    }

    function testWithdrawRequiresPauseAndOwner() public {
        vm.expectRevert();
        vault.withdraw(address(this), 1);
        vault.pause();
        vm.prank(AGENT);
        vm.expectRevert();
        vault.withdraw(AGENT, 1);
        vault.withdraw(address(this), 100_000);
        eq(token.balanceOf(address(this)), 100_000);
    }

    function testWrongApprovedInvoiceIsKnownLimitation() public {
        approve(bytes32(uint256(2)), 10_000);
        pay(bytes32(uint256(2)));
        eq(token.balanceOf(VENDOR), 10_000);
        eq(uint256(vault.invoiceOf(INV).state), 1);
    }

    function testOwnerCannotBeAgent() public {
        vm.expectRevert(VaultControls.InvalidConfiguration.selector);
        vault.setAgent(address(this), uint64(block.timestamp + 1));
    }

    function testOwnershipCannotTransferToAgent() public {
        vm.expectRevert(VaultControls.InvalidConfiguration.selector);
        vault.transferOwnership(AGENT);
    }

    function testPendingOwnerCannotBecomeAgent() public {
        vault.transferOwnership(address(99));
        vm.expectRevert(VaultControls.InvalidConfiguration.selector);
        vault.setAgent(address(99), uint64(block.timestamp + 1));
    }

    function testRenunciationDisabled() public {
        vm.expectRevert(VaultControls.OwnershipRenunciationDisabled.selector);
        vault.renounceOwnership();
    }

    function testFuzzExactImmutablePayment(uint96 raw) public {
        uint256 amount = uint256(raw) % 30_000 + 1;
        bytes32 id = bytes32(uint256(2));
        approve(id, amount);
        SafePayVault.Invoice memory before_ = vault.invoiceOf(id);
        pay(id);
        eq(token.balanceOf(VENDOR), amount);
        SafePayVault.Invoice memory after_ = vault.invoiceOf(id);
        eq(before_.recipient, after_.recipient);
        eq(before_.amount, after_.amount);
        yes(before_.digest == after_.digest);
        eq(before_.vendorEpoch, after_.vendorEpoch);
        blocked(id, VaultControls.Reason.ALREADY_PAID);
    }
}
