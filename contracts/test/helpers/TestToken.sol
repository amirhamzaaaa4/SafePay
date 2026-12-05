// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @dev LOCAL TEST ONLY. Unrestricted mint/configuration, never deploy as a real token.
contract TestToken is IERC20 {
    uint8 public constant decimals = 6;
    uint256 public override totalSupply;
    mapping(address => uint256) public override balanceOf;
    mapping(address => mapping(address => uint256)) public override allowance;
    enum Mode {
        NORMAL,
        FALSE_RETURN,
        REVERT_TRANSFER,
        NO_RETURN,
        REENTER
    }
    Mode public mode;
    address public callback;
    bytes public callbackData;
    bool public reentrySucceeded;
    error MockTransferFailed();

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
        totalSupply += amount;
        emit Transfer(address(0), to, amount);
    }

    function setMode(Mode next) external {
        mode = next;
    }

    function setCallback(address target, bytes calldata data) external {
        callback = target;
        callbackData = data;
    }

    function callAsToken(address target, bytes calldata data) external returns (bytes memory result) {
        (bool ok, bytes memory out) = target.call(data);
        if (!ok) assembly ("memory-safe") { revert(add(out, 32), mload(out)) }
        return out;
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
        if (mode == Mode.REVERT_TRANSFER) revert MockTransferFailed();
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
        if (mode == Mode.FALSE_RETURN) return false;
        if (mode == Mode.REENTER) (reentrySucceeded,) = callback.call(callbackData);
        if (mode == Mode.NO_RETURN) assembly ("memory-safe") { return(0, 0) }
        return true;
    }
}
