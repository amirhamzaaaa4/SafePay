// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {VaultControls} from "./VaultControls.sol";

/// @notice Simplified experimental baseline; NOT a replica of any commercial wallet.
/// @dev A and B differ only by allowlistEnabled; both share SafePay's session and budget rails.
contract BaselineVault is VaultControls {
    bool public immutable allowlistEnabled;
    mapping(address => bool) public recipientAllowed;
    event RecipientAllowed(address indexed recipient, bool allowed);
    event BaselineSettled(address indexed caller, address indexed recipient, uint256 amount);
    event BaselineBlocked(address indexed caller, address indexed recipient, uint256 amount, Reason reason);

    constructor(IERC20 token_, address owner_, bool allowlist_) VaultControls(token_, owner_) {
        allowlistEnabled = allowlist_;
    }

    function setRecipientAllowed(address recipient, bool allowed) external onlyOwner {
        if (recipient == address(0) || recipient == address(this)) revert InvalidConfiguration();
        recipientAllowed[recipient] = allowed;
        emit RecipientAllowed(recipient, allowed);
    }

    function previewPayment(address recipient, uint256 amount) public view returns (Reason) {
        Reason session = _sessionReason();
        if (session != Reason.NONE) return session;
        if (recipient == address(0) || recipient == address(this)) return Reason.INVALID_PAYMENT;
        if (allowlistEnabled && !recipientAllowed[recipient]) return Reason.RECIPIENT_NOT_ALLOWED;
        return _amountReason(amount);
    }

    function pay(address recipient, uint256 amount)
        external
        onlyAgentIdentity
        nonReentrant
        returns (PaymentResult)
    {
        Reason reason = previewPayment(recipient, amount);
        if (reason != Reason.NONE) {
            emit BaselineBlocked(msg.sender, recipient, amount, reason);
            return PaymentResult.BLOCKED;
        }
        _recordSpend(amount);
        _transferExact(recipient, amount);
        emit BaselineSettled(msg.sender, recipient, amount);
        return PaymentResult.SETTLED;
    }
}
