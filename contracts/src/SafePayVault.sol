// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {VaultControls} from "./VaultControls.sol";

/// @notice An executor can name an invoice, never a recipient or amount.
contract SafePayVault is VaultControls {

    enum InvoiceState {
        ABSENT,
        APPROVED,
        PAID,
        REVOKED
    }

    struct Vendor {
        address recipient;
        uint64 epoch;
        address pendingRecipient;
        uint256 readyAt;
    }

    struct Invoice {
        bytes32 vendorId;
        bytes32 digest;
        address recipient;
        uint64 vendorEpoch;
        uint64 expiresAt;
        uint256 amount;
        InvoiceState state;
    }

    uint256 public immutable vendorChangeDelay;
    mapping(bytes32 => Vendor) private _vendors;
    mapping(bytes32 => Invoice) private _invoices;

    error InvalidVendor();
    error InvalidInvoice();
    error ChangeNotReady();

    event VendorRegistered(bytes32 indexed vendorId, address recipient, uint64 epoch);
    event VendorChangeProposed(bytes32 indexed vendorId, address recipient, uint256 readyAt);
    event VendorChangeActivated(bytes32 indexed vendorId, address recipient, uint64 epoch);
    event VendorChangeCancelled(bytes32 indexed vendorId, uint64 epoch);
    event InvoiceApproved(
        bytes32 indexed invoiceId,
        bytes32 indexed vendorId,
        address recipient,
        uint256 amount,
        uint64 vendorEpoch,
        uint64 expiresAt,
        bytes32 digest
    );
    event InvoiceRevoked(bytes32 indexed invoiceId);
    event PaymentSettled(
        bytes32 indexed invoiceId, bytes32 indexed vendorId, uint64 epoch, address recipient, uint256 amount
    );
    event PaymentBlocked(bytes32 indexed invoiceId, address indexed caller, Reason reason);

    constructor(IERC20 token_, address owner_, uint256 delay_) VaultControls(token_, owner_) {
        if (delay_ == 0 || delay_ > 30 days) revert InvalidConfiguration();
        vendorChangeDelay = delay_;
    }

    function registerVendor(bytes32 id, address recipient) external onlyOwner {
        if (
            id == bytes32(0) || recipient == address(0) || recipient == address(this)
                || _vendors[id].recipient != address(0)
        ) revert InvalidVendor();
        _vendors[id] = Vendor(recipient, 1, address(0), 0);
        emit VendorRegistered(id, recipient, 1);
    }

    function approveInvoice(bytes32 id, bytes32 vendorId, uint256 amount, bytes32 digest, uint64 expiresAt)
        external
        onlyOwner
    {
        Vendor storage v = _vendors[vendorId];
        if (
            id == bytes32(0) || _invoices[id].state != InvoiceState.ABSENT || amount == 0
                || digest == bytes32(0) || expiresAt <= block.timestamp
        ) revert InvalidInvoice();
        if (v.recipient == address(0) || v.pendingRecipient != address(0)) revert InvalidVendor();
        _invoices[id] =
            Invoice(vendorId, digest, v.recipient, v.epoch, expiresAt, amount, InvoiceState.APPROVED);
        emit InvoiceApproved(id, vendorId, v.recipient, amount, v.epoch, expiresAt, digest);
    }

    function revokeInvoice(bytes32 id) external onlyOwner {
        Invoice storage inv = _invoices[id];
        if (inv.state != InvoiceState.APPROVED) revert InvalidInvoice();
        inv.state = InvoiceState.REVOKED;
        emit InvoiceRevoked(id);
    }

    function proposeVendorAddress(bytes32 id, address next) external onlyOwner {
        Vendor storage v = _vendors[id];
        if (
            v.recipient == address(0) || v.pendingRecipient != address(0) || next == address(0)
                || next == address(this) || next == v.recipient
        ) revert InvalidVendor();
        v.pendingRecipient = next;
        v.readyAt = block.timestamp + vendorChangeDelay;
        emit VendorChangeProposed(id, next, v.readyAt);
    }

    function activateVendorAddress(bytes32 id) external onlyOwner {
        Vendor storage v = _vendors[id];
        if (v.pendingRecipient == address(0)) revert InvalidVendor();
        if (block.timestamp < v.readyAt) revert ChangeNotReady();
        v.recipient = v.pendingRecipient;
        v.pendingRecipient = address(0);
        v.readyAt = 0;
        ++v.epoch;
        emit VendorChangeActivated(id, v.recipient, v.epoch);
    }

    function cancelVendorAddress(bytes32 id) external onlyOwner {
        Vendor storage v = _vendors[id];
        if (v.pendingRecipient == address(0)) revert InvalidVendor();
        v.pendingRecipient = address(0);
        v.readyAt = 0;
        ++v.epoch; // Cancellation never silently revives old invoice authority.
        emit VendorChangeCancelled(id, v.epoch);
    }

    function invoiceOf(bytes32 id) external view returns (Invoice memory) {
        return _invoices[id];
    }

    function vendorOf(bytes32 id) external view returns (Vendor memory) {
        return _vendors[id];
    }

    /// @notice Policy preview only; caller authorization and token success are not guaranteed by this view.
    function previewPayment(bytes32 id) public view returns (Reason) {
        Reason session = _sessionReason();
        if (session != Reason.NONE) return session;
        Invoice storage inv = _invoices[id];
        if (inv.state == InvoiceState.ABSENT) return Reason.NOT_APPROVED;
        if (inv.state == InvoiceState.PAID) return Reason.ALREADY_PAID;
        if (inv.state == InvoiceState.REVOKED) return Reason.APPROVAL_REVOKED;
        if (block.timestamp >= inv.expiresAt) return Reason.APPROVAL_EXPIRED;
        Vendor storage v = _vendors[inv.vendorId];
        if (v.pendingRecipient != address(0)) return Reason.VENDOR_FROZEN;
        if (inv.vendorEpoch != v.epoch) return Reason.STALE_EPOCH;
        return _amountReason(inv.amount);
    }

    function pay(bytes32 id) external onlyAgentIdentity nonReentrant returns (PaymentResult) {
        Reason reason = previewPayment(id);
        if (reason != Reason.NONE) {
            emit PaymentBlocked(id, msg.sender, reason);
            return PaymentResult.BLOCKED;
        }
        Invoice storage inv = _invoices[id];
        inv.state = InvoiceState.PAID;
        _recordSpend(inv.amount);
        _transferExact(inv.recipient, inv.amount);
        emit PaymentSettled(id, inv.vendorId, inv.vendorEpoch, inv.recipient, inv.amount);
        return PaymentResult.SETTLED;
    }
}
