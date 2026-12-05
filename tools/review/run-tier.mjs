import { codedError } from './safe-errors.mjs';
import { printSafeFailure, safeFailure, failureError, trustedFailure } from './safe-errors.mjs';
// Owner-only entry point. Importing or parsing this module never signs or calls RPC.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { addr, sha } from './core.mjs';
import { validateTierPlan } from './tier.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { ownerTierHost } from './tier-host.mjs';

export const REQUIRED_APPROVAL_FLAGS=Object.freeze({
 '--scope-approved':'scopeApproved',
 '--public-rpc-approved':'publicRpcApproved',
 '--broadcast':'broadcastApproved',
 '--signing-approved':'signingApproved',
 '--package-approved':'packageApproved',
 '--lockfile-approved':'lockfileApproved',
 '--install-approved':'installApproved'
});
export function parseTierArguments(argv){
 const values={'--config':'configFile','--plan':'planFile','--state-dir':'directory'},optional={'--resume':'resume','--waiting-approved':'waitingApproved'},result={},seen=new Set();
 for(let i=0;i<argv.length;i++){
  const flag=argv[i];if(seen.has(flag))throw codedError('PREFLIGHT_FAILED','Duplicate tier flag');seen.add(flag);
  if(Object.hasOwn(values,flag)){
   const value=argv[++i];if(typeof value!=='string'||!value||value.startsWith('--'))throw codedError('PREFLIGHT_FAILED','Missing tier path');result[values[flag]]=value;
  }else if(Object.hasOwn(REQUIRED_APPROVAL_FLAGS,flag))result[REQUIRED_APPROVAL_FLAGS[flag]]=true;
  else if(Object.hasOwn(optional,flag))result[optional[flag]]=true;
  else throw codedError('EVIDENCE_UNKNOWN','Unknown tier flag');
 }
 if(!Object.values(values).every(k=>typeof result[k]==='string')||!Object.values(REQUIRED_APPROVAL_FLAGS).every(k=>result[k]===true))throw codedError('APPROVAL_REQUIRED','All tier paths and separate approvals required');
 return result;
}
export async function runTierCli(argv,{input=process.stdin,output=process.stdout,errorOutput=process.stderr,host=ownerTierHost,readConfig=readFileSync}={}){
 const options=parseTierArguments(argv); // Reject unknown/missing flags BEFORE any file, RPC or key access.
 if(!input.isTTY||!output.isTTY||!errorOutput.isTTY||typeof input.setRawMode!=='function')throw codedError('APPROVAL_REQUIRED','Interactive hidden-password TTY required');
 const configFile=externalStateDirectory(options.configFile),planFile=externalStateDirectory(options.planFile),directory=externalStateDirectory(options.directory);
 const config=JSON.parse(readConfig(configFile,'utf8'));
 if(!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).length!==4||Object.keys(config).some(k=>!['owner','agent','ownerKeystore','agentKeystore'].includes(k)))throw codedError('PREFLIGHT_FAILED','Config must contain public owner/agent addresses and encrypted keystore paths only');
 const owner=addr(config.owner),agent=addr(config.agent);if(owner===agent)throw codedError('PREFLIGHT_FAILED','Separate owner/agent required');
 const ownerKeystore=externalStateDirectory(config.ownerKeystore),agentKeystore=externalStateDirectory(config.agentKeystore);
 if(ownerKeystore.toLowerCase()===agentKeystore.toLowerCase())throw codedError('PREFLIGHT_FAILED','Separate keystore paths required');
 try{return await host({...options,planFile,directory,owner,agent,ownerKeystore,agentKeystore});}
 catch(error){
  if(trustedFailure(error))throw error;
  let context={step:'start',phase:'not_started',broadcastAttempted:false};
  try{const bytes=readFileSync(planFile),plan=validateTierPlan(JSON.parse(bytes));context={...context,tier:plan.tier,planSHA256:sha(bytes)};}catch{ /* Unreadable/invalid plans supply no untrusted context. */ }
  throw failureError(error,safeFailure(error,context));
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const result=await runTierCli(process.argv.slice(2));console.log(JSON.stringify({status:'observations_pending_validation',planSHA256:result.planSHA256,fixtures:result.fixtures.length,results:null}));}
 catch(error){printSafeFailure(error);process.exitCode=1;}
}
