// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafePayVault} from "../../src/SafePayVault.sol";
import {TestBase} from "../helpers/TestBase.sol";

interface TokenMetadata {
    function decimals() external view returns (uint8);
    function implementation() external view returns (address);
    function admin() external view returns (address);
}

/// @notice Explicit opt-in LOCAL fork simulation. Remote RPC is read-only; no signed/broadcast transaction.
contract RealTokenForkTest is TestBase {
    IERC20 internal constant TOKEN = IERC20(0x456569838f1d43009A91ebA4263147Afd7233483);
    address internal constant FUNDER = 0xA6b4B9BF22328137CB8fB57CF012D9e85c0362Bf;
    address internal constant IMPLEMENTATION =
        address(bytes20(hex"d6be708f41b07b2f4a7b48889b8e16626e317597"));
    address internal constant ADMIN = address(bytes20(hex"6032e6e660d5c05846b7f305f8a186fa59c6fb88"));
    bytes32 internal constant PROXY_CODEHASH =
        0x8ca3f6515f44e17a06beb2b30237e8437b0f4e49df2a82553b2531b5e7866ee8;
    bytes32 internal constant IMPLEMENTATION_CODEHASH =
        0x4502bbaa17e9d02985ef04ecf150b2d1ff330b907efd9f312e76ca2743ec5dc2;

    function testPinnedRealTokenBalanceDeltas() public {
        if (!vm.envOr("SAFEPAY_RUN_FORK", false)) {
            vm.skip(true);
            return;
        }
        vm.createSelectFork("https://rpc-test.qday.info", 4_161_683);
        require(block.chainid == 44005 && block.number == 4_161_683, "Wrong fork chain/block");
        require(address(TOKEN).codehash == PROXY_CODEHASH, "Pinned proxy bytecode differs");
        require(IMPLEMENTATION.codehash == IMPLEMENTATION_CODEHASH, "Pinned implementation bytecode differs");
        require(
            address(
                    uint160(
                        uint256(vm.load(address(TOKEN), keccak256("org.zeppelinos.proxy.implementation")))
                    )
                ) == IMPLEMENTATION,
            "Pinned implementation slot differs"
        );
        require(
            address(uint160(uint256(vm.load(address(TOKEN), keccak256("org.zeppelinos.proxy.admin")))))
                == ADMIN,
            "Pinned admin slot differs"
        );
        require(
            TokenMetadata(address(TOKEN)).implementation() == IMPLEMENTATION, "Implementation getter differs"
        );
        require(TokenMetadata(address(TOKEN)).admin() == ADMIN, "Admin getter differs");
        require(
            address(TOKEN).code.length > 0 && TokenMetadata(address(TOKEN)).decimals() == 6, "Wrong token"
        );
        vm.chainId(440050); // Local domain separation; no signatures are used in this test.
        SafePayVault vault = new SafePayVault(TOKEN, address(this), 60);
        address agent = address(0xA11CE);
        address vendor = address(0xBEEF);
        bytes32 vid = keccak256("fork-vendor");
        bytes32 iid = keccak256("fork-invoice");
        uint256 beforeFunder = TOKEN.balanceOf(FUNDER);
        uint256 beforeVendor = TOKEN.balanceOf(vendor);
        vm.prank(FUNDER);
        require(TOKEN.transfer(address(vault), 10_000), "Fork-only funding failed");
        eq(TOKEN.balanceOf(FUNDER), beforeFunder - 10_000);
        eq(TOKEN.balanceOf(address(vault)), 10_000);
        vault.setLimits(30_000, 50_000);
        vault.setAgent(agent, uint64(block.timestamp + 7200));
        vault.registerVendor(vid, vendor);
        vault.approveInvoice(iid, vid, 10_000, keccak256("fork invoice"), uint64(block.timestamp + 3600));
        vm.prank(agent);
        vault.pay(iid);
        eq(TOKEN.balanceOf(vendor), beforeVendor + 10_000);
        eq(TOKEN.balanceOf(address(vault)), 0);
        eq(vault.rollingSpend(), 10_000);
        eq(uint256(vault.invoiceOf(iid).state), uint256(SafePayVault.InvoiceState.PAID));
    }
}
