import { codedError } from './safe-errors.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { addr, selector, words, TOKEN, attestToken, keccak } from './core.mjs';
export async function verifyDeployment({plan,address,expected,rpc,publicRpcApproved=false,head=currentRevision}) {
  if(!publicRpcApproved)throw codedError('APPROVAL_REQUIRED','Read-only public verifier requires owner approval');
  if(head()!==plan.commit)throw codedError('PLAN_OR_HEAD_CHANGED','Verifier HEAD changed');
  address=addr(address); const pin=await attestToken(rpc);
  const code=await rpc('eth_getCode',[address,pin.block]);
  if(code.toLowerCase()!==plan.runtime.toLowerCase())throw codedError('RUNTIME_MISMATCH','Runtime bytecode differs, including immutables/metadata');
  const wanted={owner:plan.owner,token:TOKEN,perPaymentLimit:'0',rollingLimit:'0',agent:'0x'+'0'.repeat(40),paused:'0',...(plan.model==='A'||plan.model==='B'?{allowlistEnabled:plan.model==='B'?'1':'0'}:{vendorChangeDelay:'60'}),...expected};
  const observed={};
  for(const [name,value] of Object.entries(wanted)){
    if(!['owner','token','perPaymentLimit','rollingLimit','agent','paused','vendorChangeDelay','allowlistEnabled'].includes(name))throw codedError('PREFLIGHT_FAILED','Unsupported verifier field');
    const w=words(await rpc('eth_call',[{to:address,data:selector(name+'()')},pin.block]));if(w.length!==1)throw codedError('PREFLIGHT_FAILED','Malformed readback');
    observed[name]=['owner','token','agent'].includes(name)?'0x'+w[0].slice(24):BigInt('0x'+w[0]).toString();
    if(observed[name]!==String(value).toLowerCase())throw Error('Readback mismatch: '+name);
  }
  if((await rpc('eth_getBlockByNumber',[pin.block,false]))?.hash!==pin.blockHash)throw codedError('REORG_DETECTED','Verifier pin reorg');
  if(head()!==plan.commit)throw codedError('PLAN_OR_HEAD_CHANGED','Verifier HEAD changed during readback');
  return {kind:'read_only_deployment_verification',chainId:44005,commit:plan.commit,address,block:pin.block,blockHash:pin.blockHash,runtimeHash:keccak(code),bytecodeExactMatch:true,observed,explorerVerification:false,results:null};
}

// Read-only CLI. An owner-configured plan outside the repository is required.
import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, approvedRpc, cleanRevision, currentRevision } from './core.mjs';
import { buildLocally } from './local-build.mjs';
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2);
 if(args.length!==5||args[0]!=='--plan'||args[2]!=='--address'||args[4]!=='--public-chain-approved')throw codedError('APPROVAL_REQUIRED','Usage: --plan FILE --address ADDRESS --public-chain-approved (requires prior owner chat approval; read-only)');
 const file=resolve(args[1]);externalStateDirectory(resolve(file,'..'));if(!file.endsWith('.json'))throw codedError('PREFLIGHT_FAILED','External public plan JSON required');
 const plan=JSON.parse(readFileSync(file,'utf8'));if(cleanRevision()!==plan.commit)throw codedError('PLAN_OR_HEAD_CHANGED','Clean matching revision required');
 const build=buildLocally(plan.owner,60,plan.model??'C',{stateDirectory:resolve(file,'..')});if(build.runtime!==plan.runtime||keccak(build.creationBytecode)!==plan.bytecodeHash)throw codedError('PREFLIGHT_FAILED','Plan differs from fresh local build');
 console.log(JSON.stringify(await verifyDeployment({plan,address:args[3],rpc:approvedRpc({publicRpcApproved:true}),publicRpcApproved:true}),null,2));
}
