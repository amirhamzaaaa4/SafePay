// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Shared rails for all three benchmark models. All amounts are token base units.
/// @dev Supports only a fixed, non-rebasing, non-fee ERC20. Payment deltas are checked;
/// token balance reporting and future implementation behavior remain trusted. Vault is not upgradeable.
abstract contract VaultControls is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // Append new reasons; do not reorder this public evidence encoding.
    enum Reason {
        NONE,
        AGENT_REVOKED,
        PAUSED,
        SESSION_EXPIRED,
        NOT_APPROVED,
        ALREADY_PAID,
        APPROVAL_REVOKED,
        APPROVAL_EXPIRED,
        VENDOR_FROZEN,
        STALE_EPOCH,
        PAYMENT_LIMIT,
        BUDGET,
        INSUFFICIENT_BALANCE,
        RECIPIENT_NOT_ALLOWED,
        INVALID_PAYMENT
    }
    enum PaymentResult {
        BLOCKED,
        SETTLED
    }

    struct Bucket {
        uint256 hour;
        uint256 amount;
    }

    IERC20 public immutable token;
    address public agent;
    uint64 public agentExpiresAt;
    bool public agentRevoked;
    uint256 public perPaymentLimit;
    uint256 public rollingLimit;
    Bucket[25] private _buckets;

    error InvalidConfiguration();
    error UnauthorizedAgent(address caller);
    error OwnershipRenunciationDisabled();
    error UnexpectedTokenBalanceDelta();

    event AgentAuthorised(address indexed agent, uint64 expiresAt);
    event AgentRevoked(address indexed agent);
    event LimitsChanged(uint256 perPayment, uint256 rolling);
    event FundsWithdrawn(address indexed to, uint256 amount);

    constructor(IERC20 token_, address owner_) Ownable(owner_) {
        if (address(token_).code.length == 0) revert InvalidConfiguration();
        token = token_;
    }

    modifier onlyAgentIdentity() {
        if (msg.sender != agent || agent == address(0)) revert UnauthorizedAgent(msg.sender);
        _;
    }

    function setAgent(address next, uint64 expiresAt) external onlyOwner {
        if (
            next == address(0) || next == owner() || next == pendingOwner() || next == address(this)
                || expiresAt <= block.timestamp
        ) revert InvalidConfiguration();
        // Rotation invalidates the previous agent; vault-wide spend is never reset.
        if (agent != address(0) && !agentRevoked) emit AgentRevoked(agent);
        agent = next;
        agentExpiresAt = expiresAt;
        agentRevoked = false;
        emit AgentAuthorised(next, expiresAt);
    }

    function revokeAgent() external onlyOwner {
        agentRevoked = true;
        emit AgentRevoked(agent);
    }

    function setLimits(uint256 perPayment, uint256 rolling) external onlyOwner {
        if (perPayment == 0 || rolling == 0 || perPayment > rolling) revert InvalidConfiguration();
        perPaymentLimit = perPayment;
        rollingLimit = rolling;
        emit LimitsChanged(perPayment, rolling);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function withdraw(address to, uint256 amount) external onlyOwner whenPaused nonReentrant {
        if (to == address(0) || to == address(this) || amount == 0) revert InvalidConfiguration();
        token.safeTransfer(to, amount);
        emit FundsWithdrawn(to, amount);
    }

    function transferOwnership(address next) public override onlyOwner {
        if (next == agent || next == address(this)) revert InvalidConfiguration();
        super.transferOwnership(next);
    }

    function renounceOwnership() public view override onlyOwner {
        revert OwnershipRenunciationDisabled();
    }

    /// @notice Conservative window: current hour plus 24 preceding hours (up to <25 hours).
    /// @dev Constant bound, no reset on session/configuration changes.
    function rollingSpend() public view returns (uint256 total) {
        uint256 hour = block.timestamp / 1 hours;
        for (uint256 i; i < 25; ++i) {
            Bucket memory b = _buckets[i];
            if (b.hour <= hour && hour - b.hour <= 24) total += b.amount;
        }
    }

    function bucketAt(uint256 slot) external view returns (Bucket memory) {
        return _buckets[slot];
    }

    function _sessionReason() internal view returns (Reason) {
        if (agentRevoked) return Reason.AGENT_REVOKED;
        if (paused()) return Reason.PAUSED;
        if (block.timestamp >= agentExpiresAt) return Reason.SESSION_EXPIRED;
        return Reason.NONE;
    }

    function _amountReason(uint256 amount) internal view returns (Reason) {
        if (amount == 0) return Reason.INVALID_PAYMENT;
        if (amount > perPaymentLimit) return Reason.PAYMENT_LIMIT;
        uint256 spent = rollingSpend();
        // Subtraction avoids overflow even if a caller supplies uint256.max.
        if (spent > rollingLimit || amount > rollingLimit - spent) return Reason.BUDGET;
        if (token.balanceOf(address(this)) < amount) return Reason.INSUFFICIENT_BALANCE;
        return Reason.NONE;
    }

    /// @dev Shared by A/B/C payments. A mismatch reverts transfer and prior spend/invoice writes.
    /// A token that lies consistently through balanceOf can defeat these checks.
    function _transferExact(address recipient, uint256 amount) internal {
        uint256 beforeVault = token.balanceOf(address(this));
        uint256 beforeRecipient = token.balanceOf(recipient);
        token.safeTransfer(recipient, amount);
        uint256 afterVault = token.balanceOf(address(this));
        uint256 afterRecipient = token.balanceOf(recipient);
        if (
            afterVault > beforeVault || beforeVault - afterVault != amount
                || afterRecipient < beforeRecipient || afterRecipient - beforeRecipient != amount
        ) revert UnexpectedTokenBalanceDelta();
    }

    function _recordSpend(uint256 amount) internal {
        uint256 hour = block.timestamp / 1 hours;
        Bucket storage b = _buckets[hour % 25];
        if (b.hour != hour) {
            b.hour = hour;
            b.amount = 0;
        }
        b.amount += amount;
    }
}
