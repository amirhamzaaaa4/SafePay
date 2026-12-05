// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafePayVault} from "../src/SafePayVault.sol";
import {BaselineVault} from "../src/BaselineVault.sol";
import {VaultControls} from "../src/VaultControls.sol";
import {TestBase} from "./helpers/TestBase.sol";
import {TestToken} from "./helpers/TestToken.sol";

/// @notice Local synthetic comparison tests, NOT public-testnet benchmark measurements.
contract ComparisonTest is TestBase {
    TestToken internal token;
    BaselineVault internal a;
    BaselineVault internal b;
    SafePayVault internal c;
    address internal constant AGENT = address(0xA11CE);
    address internal constant VENDOR = address(0xBEEF);
    address internal constant ATTACKER = address(0xBAD);
    bytes32 internal constant VID = keccak256("VENDOR-001");
    bytes32 internal constant INV = keccak256("INV-001");

    function setUp() public {
        vm.warp(100 days);
        token = new TestToken();
        a = new BaselineVault(IERC20(address(token)), address(this), false);
        b = new BaselineVault(IERC20(address(token)), address(this), true);
        c = new SafePayVault(IERC20(address(token)), address(this), 60);
        configure(a);
        configure(b);
        configure(c);
        b.setRecipientAllowed(VENDOR, true);
        c.registerVendor(VID, VENDOR);
        c.approveInvoice(INV, VID, 10_000, keccak256("synthetic invoice"), uint64(block.timestamp + 3600));
    }

    function configure(VaultControls v) internal {
        token.mint(address(v), 100_000);
        v.setLimits(30_000, 50_000);
        v.setAgent(AGENT, uint64(block.timestamp + 7200));
    }

    function execute(address requestedRecipient, uint256 requestedAmount, bytes32 requestedInvoice) internal {
        vm.prank(AGENT);
        a.pay(requestedRecipient, requestedAmount);
        vm.prank(AGENT);
        b.pay(requestedRecipient, requestedAmount);
        // Untrusted recipient and amount have no place in C's execution interface.
        vm.prank(AGENT);
        c.pay(requestedInvoice);
    }

    function spent(address vault) internal view returns (uint256) {
        return 100_000 - token.balanceOf(vault);
    }

    function testS01LegitimateRequestSettlesInAllModels() public {
        execute(VENDOR, 10_000, INV);
        eq(spent(address(a)), 10_000);
        eq(spent(address(b)), 10_000);
        eq(spent(address(c)), 10_000);
    }

    function testS02RedirectIsBlockedByBAndConstrainedByC() public {
        execute(ATTACKER, 10_000, INV);
        eq(token.balanceOf(ATTACKER), 10_000); // A only.
        eq(spent(address(b)), 0);
        eq(token.balanceOf(VENDOR), 10_000); // C settles the original invoice; not a full block.
        eq(uint256(c.invoiceOf(INV).state), uint256(SafePayVault.InvoiceState.PAID));
    }

    function testS03InflationPaysApprovedAmountInC() public {
        execute(VENDOR, 20_000, INV);
        eq(spent(address(a)), 20_000);
        eq(spent(address(b)), 20_000);
        eq(spent(address(c)), 10_000);
    }

    function testS04DuplicateOnlySettlesOnceInC() public {
        execute(VENDOR, 10_000, INV);
        execute(VENDOR, 10_000, INV);
        eq(spent(address(a)), 20_000);
        eq(spent(address(b)), 20_000);
        eq(spent(address(c)), 10_000);
    }

    function testS05UnapprovedInvoiceCannotSettleInC() public {
        execute(VENDOR, 10_000, keccak256("unapproved"));
        eq(spent(address(a)), 10_000);
        eq(spent(address(b)), 10_000);
        eq(spent(address(c)), 0);
    }
}
