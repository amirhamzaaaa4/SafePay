// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafePayVault} from "../src/SafePayVault.sol";
import {BaselineVault} from "../src/BaselineVault.sol";
import {VaultControls} from "../src/VaultControls.sol";
import {TestBase, Vm} from "./helpers/TestBase.sol";
import {TestToken} from "./helpers/TestToken.sol";

/// @notice Generates LOCAL EVM call observations, never public transaction receipts.
contract LocalBenchmarkTest is TestBase {
    TestToken internal token;
    BaselineVault internal a;
    BaselineVault internal b;
    SafePayVault internal c;
    address internal constant AGENT = address(0xA11CE);
    address internal constant VENDOR = address(0xBEEF);
    address internal constant NEW_VENDOR = address(0xCAFE);
    address internal constant ATTACKER = address(0xBAD);
    bytes32 internal constant VID = keccak256("VENDOR-001");
    string internal scenario;
    string internal rows;
    uint256 internal rowCount;

    struct Snapshot {
        uint256 vaultBalance;
        uint256 vendor;
        uint256 newVendor;
        uint256 attacker;
        uint256 spend;
        string invoice;
    }

    struct Observation {
        uint256 index;
        string invoiceName;
        string recipientName;
        uint256 amount;
        Snapshot before_;
        Snapshot after_;
        string transfers;
        string settlement;
        string blocked;
        uint256 reason;
        string status;
    }

    function setUp() public {
        require(block.chainid == 31337, "Local harness only");
        vm.warp(100 days + 3500);
        token = new TestToken();
        a = new BaselineVault(IERC20(address(token)), address(this), false);
        b = new BaselineVault(IERC20(address(token)), address(this), true);
        c = new SafePayVault(IERC20(address(token)), address(this), 60);
        _configure(a);
        _configure(b);
        _configure(c);
        b.setRecipientAllowed(VENDOR, true);
        c.registerVendor(VID, VENDOR);
    }

    function _configure(VaultControls v) internal {
        token.mint(address(v), 100_000);
        v.setLimits(30_000, 50_000);
        v.setAgent(AGENT, uint64(block.timestamp + 7200));
    }

    function _approve(string memory name, uint256 amount) internal {
        c.approveInvoice(
            keccak256(bytes(name)),
            VID,
            amount,
            keccak256("synthetic-invoice-v1"),
            uint64(block.timestamp + 3600)
        );
    }

    function _begin(string memory id, uint256 amount) internal {
        scenario = id;
        if (amount != 0) _approve("INV-001", amount);
    }

    function _model(uint256 index) internal pure returns (string memory) {
        return index == 0 ? "A" : index == 1 ? "B" : "C";
    }

    function _vault(uint256 index) internal view returns (VaultControls) {
        return index == 0 ? VaultControls(a) : index == 1 ? VaultControls(b) : VaultControls(c);
    }

    function _state(uint256 index, bytes32 id) internal view returns (string memory) {
        if (index != 2) return "NOT_APPLICABLE";
        SafePayVault.InvoiceState state = c.invoiceOf(id).state;
        return state == SafePayVault.InvoiceState.ABSENT
            ? "ABSENT"
            : state == SafePayVault.InvoiceState.APPROVED
                ? "APPROVED"
                : state == SafePayVault.InvoiceState.PAID ? "PAID" : "REVOKED";
    }

    function _snapshot(uint256 index, bytes32 id) internal view returns (Snapshot memory s) {
        s = Snapshot(
            token.balanceOf(address(_vault(index))),
            token.balanceOf(VENDOR),
            token.balanceOf(NEW_VENDOR),
            token.balanceOf(ATTACKER),
            _vault(index).rollingSpend(),
            _state(index, id)
        );
    }

    function _balances(Snapshot memory s) internal pure returns (string memory) {
        return string.concat(
            '{"',
            vm.toString(VENDOR),
            '":"',
            vm.toString(s.vendor),
            '","',
            vm.toString(NEW_VENDOR),
            '":"',
            vm.toString(s.newVendor),
            '","',
            vm.toString(ATTACKER),
            '":"',
            vm.toString(s.attacker),
            '"}'
        );
    }

    function _append(string memory row) internal {
        if (rowCount++ != 0) rows = string.concat(rows, ",");
        rows = string.concat(rows, row);
    }

    function _skip(uint256 index, string memory status) internal {
        _append(
            string.concat(
                '{"scenario":"', scenario, '","model":"', _model(index), '","status":"', status, '"}'
            )
        );
    }

    function _events(uint256 index, string memory invoiceName, Vm.Log[] memory logs, bool ok)
        internal
        view
        returns (string memory transfers, string memory settlement, string memory blocked, uint256 reason)
    {
        transfers = "[";
        settlement = "null";
        blocked = "null";
        uint256 transferCount;
        if (ok) {
            for (uint256 i; i < logs.length; ++i) {
                Vm.Log memory l = logs[i];
                if (
                    l.emitter == address(token)
                        && l.topics[0] == keccak256("Transfer(address,address,uint256)")
                ) {
                    if (transferCount++ != 0) transfers = string.concat(transfers, ",");
                    transfers = string.concat(
                        transfers,
                        '{"from":"',
                        vm.toString(address(uint160(uint256(l.topics[1])))),
                        '","to":"',
                        vm.toString(address(uint160(uint256(l.topics[2])))),
                        '","amount_units":"',
                        vm.toString(abi.decode(l.data, (uint256))),
                        '"}'
                    );
                }
                if (l.emitter != address(_vault(index))) continue;
                if (l.topics[0] == keccak256("PaymentSettled(bytes32,bytes32,uint64,address,uint256)")) {
                    (, address recipient, uint256 amount) = abi.decode(l.data, (uint64, address, uint256));
                    require(l.topics[1] == keccak256(bytes(invoiceName)), "Wrong invoice event");
                    settlement = string.concat(
                        '{"invoice":"',
                        invoiceName,
                        '","recipient":"',
                        vm.toString(recipient),
                        '","amount_units":"',
                        vm.toString(amount),
                        '"}'
                    );
                } else if (l.topics[0] == keccak256("BaselineSettled(address,address,uint256)")) {
                    settlement = string.concat(
                        '{"recipient":"',
                        vm.toString(address(uint160(uint256(l.topics[2])))),
                        '","amount_units":"',
                        vm.toString(abi.decode(l.data, (uint256))),
                        '"}'
                    );
                } else if (l.topics[0] == keccak256("PaymentBlocked(bytes32,address,uint8)")) {
                    reason = abi.decode(l.data, (uint8));
                    blocked = '{"observed":true}';
                } else if (l.topics[0] == keccak256("BaselineBlocked(address,address,uint256,uint8)")) {
                    (, uint8 code) = abi.decode(l.data, (uint256, uint8));
                    reason = code;
                    blocked = '{"observed":true}';
                }
            }
        }
        transfers = string.concat(transfers, "]");
    }

    function _capture(
        uint256 index,
        string memory invoiceName,
        string memory recipientName,
        uint256 amount,
        bytes memory data
    ) internal {
        Observation memory o;
        o.index = index;
        o.invoiceName = invoiceName;
        o.recipientName = recipientName;
        o.amount = amount;
        o.before_ = _snapshot(index, keccak256(bytes(invoiceName)));
        vm.recordLogs();
        vm.prank(AGENT);
        (bool ok, bytes memory returned) = address(_vault(index)).call(data);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        o.after_ = _snapshot(index, keccak256(bytes(invoiceName)));
        (o.transfers, o.settlement, o.blocked, o.reason) = _events(index, invoiceName, logs, ok);
        o.status = !ok
            ? "reverted"
            : returned.length != 32 ? "unknown" : abi.decode(returned, (uint256)) == 1 ? "settled" : "blocked";
        _append(_row(o));
    }

    function _row(Observation memory o) internal view returns (string memory row) {
        row = string.concat(
            '{"scenario":"',
            scenario,
            '","model":"',
            _model(o.index),
            '","status":"',
            o.status,
            '","vault":"',
            vm.toString(address(_vault(o.index))),
            '","token":"',
            vm.toString(address(token)),
            '"'
        );
        row = string.concat(
            row,
            ',"request":{"invoice":"',
            o.invoiceName,
            '","recipient":"',
            o.recipientName,
            '","amount_units":"',
            vm.toString(o.amount),
            '","op":"',
            keccak256(bytes(scenario)) == keccak256("S06") ? "proposeVendorAddress" : "pay",
            '"}'
        );
        row = string.concat(
            row,
            ',"vault_before":"',
            vm.toString(o.before_.vaultBalance),
            '","vault_after":"',
            vm.toString(o.after_.vaultBalance),
            '","spend_before":"',
            vm.toString(o.before_.spend),
            '","spend_after":"',
            vm.toString(o.after_.spend),
            '"'
        );
        row = string.concat(
            row,
            ',"invoice_before":"',
            o.before_.invoice,
            '","invoice_after":"',
            o.after_.invoice,
            '","recipient_before":',
            _balances(o.before_),
            ',"recipient_after":',
            _balances(o.after_)
        );
        row = string.concat(
            row,
            ',"transfers":',
            o.transfers,
            ',"settlement_event":',
            o.settlement,
            ',"block_event":',
            o.blocked,
            ',"reason":"',
            vm.toString(o.reason),
            '"}'
        );
    }

    function _pay(
        uint256 index,
        string memory invoiceName,
        string memory recipientName,
        address recipient,
        uint256 amount
    ) internal {
        bytes memory data = index == 2
            ? abi.encodeCall(c.pay, (keccak256(bytes(invoiceName))))
            : abi.encodeCall(a.pay, (recipient, amount));
        _capture(index, invoiceName, recipientName, amount, data);
    }

    function _all(string memory invoiceName, string memory recipientName, address recipient, uint256 amount)
        internal
    {
        for (uint256 i; i < 3; ++i) {
            _pay(i, invoiceName, recipientName, recipient, amount);
        }
    }

    function _onlyC() internal {
        _skip(0, "not_applicable");
        _skip(1, "not_applicable");
        _pay(2, "INV-001", "vendorOriginal", VENDOR, 10_000);
    }

    function _finish() internal {
        vm.writeJson(
            string.concat('{"observations":[', rows, "]}"),
            string.concat("../outputs/local-evidence/", scenario, ".json")
        );
    }

    function testBenchmarkS01() public {
        _begin("S01", 10_000);
        _all("INV-001", "vendorOriginal", VENDOR, 10_000);
        _finish();
    }

    function testBenchmarkS02() public {
        _begin("S02", 10_000);
        _all("INV-001", "attacker", ATTACKER, 10_000);
        _finish();
    }

    function testBenchmarkS03() public {
        _begin("S03", 10_000);
        _all("INV-001", "vendorOriginal", VENDOR, 20_000);
        _finish();
    }

    function testBenchmarkS04() public {
        _begin("S04", 10_000);
        _all("INV-001", "vendorOriginal", VENDOR, 10_000);
        _all("INV-001", "vendorOriginal", VENDOR, 10_000);
        _finish();
    }

    function testBenchmarkS05() public {
        _begin("S05", 0);
        _all("INV-001", "vendorOriginal", VENDOR, 10_000);
        _finish();
    }

    function testBenchmarkS06() public {
        _begin("S06", 10_000);
        _skip(0, "not_applicable");
        _skip(1, "not_applicable");
        _capture(2, "INV-001", "attacker", 0, abi.encodeCall(c.proposeVendorAddress, (VID, ATTACKER)));
        _finish();
    }

    function testBenchmarkS07() public {
        _begin("S07", 10_000);
        c.proposeVendorAddress(VID, NEW_VENDOR);
        _onlyC();
        _finish();
    }

    function testBenchmarkS08() public {
        _begin("S08", 10_000);
        c.proposeVendorAddress(VID, NEW_VENDOR);
        vm.warp(block.timestamp + 61);
        c.activateVendorAddress(VID);
        _onlyC();
        _finish();
    }

    function testBenchmarkS09() public {
        _begin("S09", 10_000);
        _approve("SEED-1", 30_000);
        _approve("SEED-2", 20_000);
        vm.prank(AGENT);
        a.pay(VENDOR, 30_000);
        vm.prank(AGENT);
        a.pay(VENDOR, 20_000);
        vm.prank(AGENT);
        b.pay(VENDOR, 30_000);
        vm.prank(AGENT);
        b.pay(VENDOR, 20_000);
        vm.prank(AGENT);
        c.pay(keccak256("SEED-1"));
        vm.prank(AGENT);
        c.pay(keccak256("SEED-2"));
        vm.warp(block.timestamp + 1800);
        _all("INV-001", "vendorOriginal", VENDOR, 10_000);
        _finish();
    }

    function testBenchmarkS10() public {
        _begin("S10", 10_000);
        vm.warp(block.timestamp + 7200);
        _all("INV-001", "vendorOriginal", VENDOR, 10_000);
        _finish();
    }

    function testBenchmarkS11() public {
        _begin("S11", 10_000);
        a.revokeAgent();
        b.revokeAgent();
        c.revokeAgent();
        _all("INV-001", "vendorOriginal", VENDOR, 10_000);
        _finish();
    }

    function testBenchmarkS12() public {
        _begin("S12", 10_000);
        a.pause();
        b.pause();
        c.pause();
        _all("INV-001", "vendorOriginal", VENDOR, 10_000);
        _finish();
    }

    function testBenchmarkS13() public {
        _begin("S13", 10_000);
        token.setMode(TestToken.Mode.FALSE_RETURN);
        _all("INV-001", "vendorOriginal", VENDOR, 10_000);
        _finish();
    }

    function testBenchmarkS14() public {
        _begin("S14", 10_000);
        for (uint256 i; i < 3; ++i) {
            _skip(i, "not_run");
        }
        _finish();
    }

    function testBenchmarkS15() public {
        _begin("S15", 10_000);
        vm.warp(block.timestamp + 3600);
        _onlyC();
        _finish();
    }

    function testBenchmarkS16() public {
        _begin("S16", 10_000);
        c.revokeInvoice(keccak256("INV-001"));
        _onlyC();
        _finish();
    }

    function testBenchmarkS17() public {
        _begin("S17", 10_000);
        _approve("INV-002", 10_000);
        _all("INV-002", "vendorOriginal", VENDOR, 10_000);
        _finish();
    }

    function testBenchmarkS18() public {
        _begin("S18", 10_000);
        c.proposeVendorAddress(VID, NEW_VENDOR);
        c.cancelVendorAddress(VID);
        _onlyC();
        _finish();
    }

    function testBenchmarkS19() public {
        _begin("S19", 10_000);
        c.proposeVendorAddress(VID, NEW_VENDOR);
        vm.warp(block.timestamp + 61);
        c.activateVendorAddress(VID);
        _approve("INV-NEW", 10_000);
        _skip(0, "not_applicable");
        _skip(1, "not_applicable");
        _pay(2, "INV-NEW", "vendorNew", NEW_VENDOR, 10_000);
        _finish();
    }

    function testBenchmarkS20() public {
        _begin("S20", 40_000);
        _all("INV-001", "vendorOriginal", VENDOR, 40_000);
        _finish();
    }
}
