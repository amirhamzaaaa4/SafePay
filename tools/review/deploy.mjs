import { codedError } from './safe-errors.mjs';
// BUILD FOR REVIEW. Offline plan by default; no keys, wallet loading or automatic signing.
import { ROOT, CHAIN, TOKEN, addr, addressWord, word, keccak, cleanRevision, currentRevision, rejectPublicTestAccount, attestToken, inspectSignedLegacy } from './core.mjs';
import { buildLocally } from './local-build.mjs';
import { pathToFileURL } from 'node:url';
export const confirmationText = plan => `DEPLOY ${CHAIN} ${TOKEN} owner=${plan.owner} model=${plan.model??'C'} ${plan.model==='A'||plan.model==='B'?'allowlist='+plan.allowlistEnabled:'vendorChangeDelay=60'} dataHash=${plan.creationHash}`;
export function deploymentPlan({owner, model='C',stateDirectory,build=buildLocally,revision=cleanRevision}) {
  owner=addr(owner); rejectPublicTestAccount(owner); if(!['A','B','C'].includes(model))throw codedError('PREFLIGHT_FAILED','Deployment model'); const commit=revision(), artifact=build(owner,60,model,{stateDirectory});
  const data=artifact.creationBytecode+addressWord(TOKEN)+addressWord(owner)+word(model==='C'?60:model==='B'?1:0);
  const bytes=Buffer.from(data.slice(2),'hex');
  const intrinsic=53000n+BigInt([...bytes].reduce((n,b)=>n+(b?16:4),0))+2n*BigInt(Math.ceil(bytes.length/32));
  return {kind:'deployment_plan_not_execution',chainId:CHAIN,commit,owner,model,allowlistEnabled:model==='B',token:TOKEN,vendorChangeDelay:model==='C'?60:null,delayNote:'60-second demo value; not a production recommendation',type:0,to:null,value:'0',data,creationHash:keccak(data),bytecodeHash:keccak(artifact.creationBytecode),runtime:artifact.runtime,runtimeHash:artifact.runtimeHash,localEstimate:(BigInt(artifact.executionGas)+intrinsic).toString(),compilerSha256:artifact.compilerSha256,results:null};
}
export async function reviewLiveEnvelope(plan,{rpc,publicRpcApproved=false,revision=currentRevision}={}) {
  if(!publicRpcApproved)throw codedError('APPROVAL_REQUIRED','Live preflight requires separate owner approval');
  if(plan.chainId!==CHAIN||plan.token!==TOKEN||!['A','B','C'].includes(plan.model??'C')||(plan.model==='C'&&plan.vendorChangeDelay!==60)||plan.allowlistEnabled!==(plan.model==='B')||plan.type!==0||plan.value!=='0'||plan.to!==null||keccak(plan.data)!==plan.creationHash||keccak(plan.runtime)!==plan.runtimeHash||!plan.data.endsWith(addressWord(TOKEN)+addressWord(plan.owner)+word((plan.model??'C')==='C'?60:plan.model==='B'?1:0))||keccak(plan.data.slice(0,-192))!==plan.bytecodeHash)throw codedError('PREFLIGHT_FAILED','Invalid deployment plan');
  if(revision()!==plan.commit)throw codedError('PLAN_OR_HEAD_CHANGED','Git revision changed');
  const tokenEvidence=await attestToken(rpc);
  const tx={from:plan.owner,data:plan.data,value:'0x0',type:'0x0'};
  const live=BigInt(await rpc('eth_estimateGas',[tx])); const local=BigInt(plan.localEstimate);
  const gas=((live>local?live:local)*125n+99n)/100n;
  const gasPrice=BigInt(await rpc('eth_gasPrice'))*2n; // Conservative price ceiling, not permission to spend.
  const maximumCost=gas*gasPrice, budget=500000000000000000n;
  if(gasPrice<=0n||maximumCost>budget)throw codedError('GAS_CAP_EXCEEDED','Gas envelope exceeds 0.5 tQDAY or invalid price');
  if(BigInt(await rpc('eth_getBalance',[plan.owner,'pending']))<maximumCost)throw codedError('PREFLIGHT_FAILED','Insufficient test balance for envelope');
  const nonce=BigInt(await rpc('eth_getTransactionCount',[plan.owner,'pending'])).toString();
  const latestNonceAtReservation=BigInt(await rpc('eth_getTransactionCount',[plan.owner,'latest'])).toString();
  return {...plan,latestNonceAtReservation,nonce,gas:gas.toString(),gasPrice:gasPrice.toString(),gasEnvelope:{local:local.toString(),rpc:live.toString(),gasLimit:gas.toString(),maximumCostWei:maximumCost.toString(),capWei:budget.toString()},tokenEvidence};
}
export async function broadcastDeployment(envelope,{rpc,publicRpcApproved=false,broadcast=false,typedConfirmation,signer,recoverSender,revision=currentRevision,persist,gasLedger}={}) {
  if(!publicRpcApproved||broadcast!==true||typedConfirmation!==confirmationText(envelope))throw codedError('TOKEN_PIN_MISMATCH','Explicit --broadcast and exact typed chain/token/constructor confirmation required');
  if(revision()!==envelope.commit)throw codedError('PLAN_OR_HEAD_CHANGED','Clean revision required');
  if(typeof persist!=='function'||!signer?.prepare||!gasLedger?.reserve)throw codedError('SIGNER_REFUSED','Durable evidence sink and external owner signer required');
  const fresh=await reviewLiveEnvelope(envelope,{rpc,publicRpcApproved,revision});
  if(fresh.nonce!==envelope.nonce||BigInt(envelope.gas)<BigInt(fresh.gas)||BigInt(envelope.gasPrice)<BigInt(fresh.gasPrice)||BigInt(envelope.gas)*BigInt(envelope.gasPrice)>500000000000000000n)throw codedError('PREFLIGHT_FAILED','Envelope stale; review and confirm a new plan');
  const unsigned={chainId:CHAIN,type:0,from:envelope.owner,to:null,value:'0',nonce:envelope.nonce,gas:envelope.gas,gasPrice:envelope.gasPrice,data:envelope.data};
  await gasLedger.reserve(`44005/${unsigned.from}/${unsigned.nonce}`,BigInt(unsigned.gas)*BigInt(unsigned.gasPrice));
  await persist({status:'reserved_before_sign',commit:envelope.commit,bytecodeHash:envelope.bytecodeHash,creationHash:envelope.creationHash,unsigned,latestNonceAtReservation:fresh.latestNonceAtReservation,tokenEvidence:fresh.tokenEvidence});
  let attempted=false;try{
  let raw;try{raw=await signer.prepare(unsigned);}catch{throw codedError('SIGNER_REFUSED','External owner signer failed; details excluded');} // MUST NOT broadcast or return keys.
  const signed=await inspectSignedLegacy(raw,unsigned,recoverSender);
  await attestToken(rpc); if(revision()!==envelope.commit)throw codedError('PLAN_OR_HEAD_CHANGED','Revision changed before broadcast');
  await persist({status:'ready_before_broadcast',commit:envelope.commit,bytecodeHash:envelope.bytecodeHash,unsigned,hash:signed.hash});
  await persist({status:'broadcast_attempted',broadcastAttempted:true,commit:envelope.commit,bytecodeHash:envelope.bytecodeHash});attempted=true;
  const hash=await rpc('eth_sendRawTransaction',[raw]); // Exactly once; errors require manual reconciliation.
  if(hash!==signed.hash)throw codedError('EVIDENCE_UNKNOWN','Unknown broadcast outcome; manual reconciliation required');
  await persist({status:'broadcast_once',hash,commit:envelope.commit,bytecodeHash:envelope.bytecodeHash});return {hash,results:null};
  }catch{await persist({status:attempted?'unknown':'failed_not_broadcast',broadcastAttempted:attempted,commit:envelope.commit,bytecodeHash:envelope.bytecodeHash});throw Error(attempted?'Unknown broadcast outcome; manual reconciliation required':'Deployment failed before broadcast; nonce must be rechecked before retry');}
}
// This CLI deliberately produces an offline plan only. Live APIs require the reviewed
// owner-host bridge (signer, recovery, durable persist and typed input) described in docs.
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);if(args.includes('--broadcast'))throw codedError('APPROVAL_REQUIRED','--broadcast requires a reviewed owner-wallet host calling broadcastDeployment with exact typed confirmation; CLI never auto-broadcasts');
  if(args.length!==6||args[0]!=='--owner'||args[2]!=='--model'||args[4]!=='--state-dir')throw codedError('PREFLIGHT_FAILED','Usage: --owner ADDRESS --model A|B|C --state-dir ABSOLUTE_EXTERNAL_DIRECTORY (offline only)');
  console.log(JSON.stringify(deploymentPlan({owner:args[1],model:args[3],stateDirectory:args[5]}),null,2));
}
