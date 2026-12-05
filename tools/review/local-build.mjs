import { codedError } from './safe-errors.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, addr, TOKEN, sha, keccak } from './core.mjs';
export function buildLocally(owner, delay=60, model='C', {stateDirectory}={}) {
  if(!['A','B','C'].includes(model))throw codedError('PREFLIGHT_FAILED','Invalid deployment model');
  const state=externalStateDirectory(stateDirectory);
  owner=addr(owner); if(delay!==60)throw codedError('PREFLIGHT_FAILED','Reviewed demo delay is 60 seconds; production delay requires separate review');
  const compiler=join(ROOT,'.tools/solc/solc-0.8.24.exe');
  if(sha(readFileSync(compiler))!=='580ee56b61bbcaad953117e1e4a0874d90e6af5cb4ce4359571d7da25f6620e9')throw codedError('PREFLIGHT_FAILED','Compiler checksum');
  mkdirSync(join(state,'builds'),{recursive:true}); const dir=mkdtempSync(join(state,'builds/build-'));
  for(const name of ['src','lib'])cpSync(join(ROOT,'contracts',name),join(dir,name),{recursive:true}); mkdirSync(join(dir,'test'));
  const output=join(dir,'result.json').replaceAll('\\','/');
  let config=readFileSync(join(ROOT,'contracts/foundry.toml'),'utf8');
  config=config.replace(/solc = .*/,`solc = ${JSON.stringify(compiler.replaceAll('\\','/'))}`).replace(/fs_permissions = .*/,`fs_permissions = [{ access = "write", path = ${JSON.stringify(output)} }]`);
  writeFileSync(join(dir,'foundry.toml'),config);
  writeFileSync(join(dir,'test/Build.t.sol'),`pragma solidity 0.8.24;
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafePayVault} from "../src/SafePayVault.sol";
import {BaselineVault} from "../src/BaselineVault.sol";
interface BuildVm {function etch(address,bytes calldata) external;function writeJson(string calldata,string calldata) external;function toString(uint256) external pure returns(string memory);function toString(bytes calldata) external pure returns(string memory);}
contract BuildTest {function testLocalCreation() public {require(block.chainid==31337,"Local build only");BuildVm vm=BuildVm(address(uint160(uint256(keccak256("hevm cheat code")))));address token=address(bytes20(hex"${TOKEN.slice(2)}"));vm.etch(token,hex"60006000f3");uint256 beforeGas=gasleft();${model==='C'?'SafePayVault v=new SafePayVault(IERC20(token),address(bytes20(hex"'+owner.slice(2)+'")),60);':'BaselineVault v=new BaselineVault(IERC20(token),address(bytes20(hex"'+owner.slice(2)+'")),'+(model==='B'?'true':'false')+');'}uint256 used=beforeGas-gasleft();vm.writeJson(string.concat('{"executionGas":"',vm.toString(used),'","runtime":"',vm.toString(address(v).code),'"}'),${JSON.stringify(output)});}}
`);
  const env=Object.fromEntries(['SystemRoot','WINDIR','SystemDrive','COMSPEC','PATH','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));env.FOUNDRY_PROFILE='default';env.FOUNDRY_CONFIG=join(dir,'foundry.toml');
  execFileSync(join(ROOT,'tools/toolchain/node_modules/@foundry-rs/forge-win32-amd64/bin/forge.exe'),['test','--offline','--match-path','test/Build.t.sol','--json'],{cwd:dir,env,stdio:['ignore','pipe','pipe'],timeout:60000,maxBuffer:8*1024*1024});
  const result=JSON.parse(readFileSync(output)), artifact=JSON.parse(readFileSync(join(dir,model==='C'?'out/SafePayVault.sol/SafePayVault.json':'out/BaselineVault.sol/BaselineVault.json')));
  return {creationBytecode:artifact.bytecode.object,runtime:result.runtime,executionGas:result.executionGas,compilerSha256:sha(readFileSync(compiler)),runtimeHash:keccak(result.runtime),localOnly:true};
}
