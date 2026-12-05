// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface Vm {
    function load(address target, bytes32 slot) external view returns (bytes32);
    function envOr(string calldata name, bool defaultValue) external view returns (bool);
    function createSelectFork(string calldata urlOrAlias, uint256 blockNumber) external returns (uint256);
    function chainId(uint256 id) external;
    function skip(bool skipTest) external;
    function writeJson(string calldata json, string calldata path) external;
    function toString(uint256 value) external pure returns (string memory);
    function toString(address value) external pure returns (string memory);

    struct Log {
        bytes32[] topics;
        bytes data;
        address emitter;
    }
    function warp(uint256) external;
    function prank(address) external;
    function expectRevert() external;
    function expectRevert(bytes4) external;
    function expectRevert(bytes calldata) external;
    function recordLogs() external;
    function getRecordedLogs() external returns (Log[] memory);
}

abstract contract TestBase {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function eq(uint256 a, uint256 b) internal pure {
        require(a == b, "uint mismatch");
    }

    function eq(address a, address b) internal pure {
        require(a == b, "address mismatch");
    }

    function yes(bool value) internal pure {
        require(value, "assertion failed");
    }
}
