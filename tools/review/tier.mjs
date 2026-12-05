import { codedError, guarded, failureError, safeErrorCode } from './safe-errors.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { open, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { TOKEN, CHAIN, sha, addr, topic, selector, addressWord, word, keccak, cleanRevision, currentRevision } from './core.mjs';
import { GAS_CAP, GasLedger } from './gas-ledger.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { deploymentPlan, reviewLiveEnvelope, broadcastDeployment, confirmationText } from './deploy.mjs';
import { buildLocally } from './local-build.mjs';
import { withDeploymentEvidence } from './evidence-store.mjs';
import { contractAddressFromReceipt } from './receipts.mjs';
import { verifyDeployment } from './verify-deployment.mjs';
import { ownerSetupPlan, setupSession } from './setup.mjs';
import { generateCampaign, loadSpec, verifyCampaignState, SPEC_HASH } from '../../runner/public/campaign.mjs';
import { publicCoordinator } from '../../runner/public/adapter.mjs';
import { openTierState, recoveryError } from './tier-state.mjs';
import { tierGasPreflight, ceilingId } from './tier-gas.mjs';
import { reconcileTransaction, reconcileDeployment } from './tier-reconcile.mjs';
import { proveUnbroadcast, recordStep } from './unbroadcast-proof.mjs';
export const TIER0=Object.freeze(['S01','S03'].flatMap(s=>['A','B','C'].map(m=>`${s}/${m}`)));
export const TIER1A=Object.freeze(['S01','S02','S03','S04','S05','S17'].flatMap(s=>['A','B','C'].map(m=>`${s}/${m}`)));
export const TIER1B=Object.freeze(['S11','S12','S20'].flatMap(s=>['A','B','C'].map(m=>`${s}/${m}`)).concat(['S07/C','S16/C','S18/C']));
export const TIER2=Object.freeze(['S08/C','S19/C']);
export const S04C_RERUN_TIER='Tier1A-S04C-Rerun';
export const S04C_ORIGINAL_COMMIT='3c5cda0d694262c76b9f9213088b3db52b135677';
export const S04C_PRIOR_RESERVED_WEI='409500000000000000';
export const LOCAL_ONLY=Object.freeze(['S06','S09','S10','S13','S14','S15']);
const approvals=new WeakMap();
const placeholder=key=>'0x'+topic('SafePay-reviewed-fixture/'+key).slice(-40);
export function resolveFixture(plan,key,address,origin){
 const model=key.split('/')[1];return generateCampaign({owner:plan.owner,agent:plan.agent,addresses:plan.addresses,vaults:{[key]:{address,runtimeHash:plan.deployments[model].runtimeHash}},origins:{[key]:String(origin)},select:[key],waitingApproved:plan.tier==='Tier2'}).entries[0];
}
export function paymentIntent(entry,index){
 const request=entry.requests[index];if(!request)throw codedError('PREFLIGHT_FAILED','Payment outside plan');
 return {id:`${entry.scenario}_${entry.model}_r${index}`,chainId:CHAIN,from:entry.agent,to:entry.vault,value:'0',data:entry.model==='C'?selector('pay(bytes32)')+entry.invoice.slice(2):selector('pay(address,uint256)')+addressWord(entry.recipient)+word(entry.amount)};
}
function validateReplacement(reference){
 const keys=['kind','fixture','originalCommit','originalPlanSHA256','originalCheckpointSHA256','originalFixtureEvidenceSHA256','originalPlanFile','originalRunDirectory','ledgerDirectory','priorReservedFloorWei','reason'];
 if(!reference||Object.keys(reference).length!==keys.length||Object.keys(reference).some(k=>!keys.includes(k))||reference.kind!=='separate_rerun_preserve_original'||reference.fixture!=='S04/C'||reference.originalCommit!==S04C_ORIGINAL_COMMIT||reference.priorReservedFloorWei!==S04C_PRIOR_RESERVED_WEI||reference.reason!=='SHARED_BLOCK_UNVERIFIED_AT_FUND')throw codedError('PREFLIGHT_FAILED','Invalid S04/C rerun reference');
 for(const key of ['originalPlanSHA256','originalCheckpointSHA256','originalFixtureEvidenceSHA256'])if(!/^[a-f0-9]{64}$/.test(reference[key]))throw codedError('PREFLIGHT_FAILED','Invalid original evidence hash');
 for(const key of ['originalPlanFile','originalRunDirectory','ledgerDirectory'])if(externalStateDirectory(reference[key])!==reference[key])throw codedError('PREFLIGHT_FAILED','Canonical external rerun paths required');
 return reference;
}
function assemble({tier,owner,agent,addresses,commit,deployments,replacement}){
 const rerun=tier===S04C_RERUN_TIER;
 if(!['Tier0','Tier1A','Tier1B','Tier2',S04C_RERUN_TIER].includes(tier))throw codedError('EVIDENCE_UNKNOWN','Unknown tier');owner=addr(owner);agent=addr(agent);if(owner===agent)throw codedError('PREFLIGHT_FAILED','Separate owner/agent required');
 if(rerun){validateReplacement(replacement);if(Object.keys(deployments).join(',')!=='C')throw codedError('PREFLIGHT_FAILED','S04/C rerun deploys model C only');}else if(replacement!==undefined)throw codedError('PREFLIGHT_FAILED','Replacement metadata is restricted to S04/C rerun');
 const selected=rerun?['S04/C']:{Tier0:TIER0,Tier1A:TIER1A,Tier1B:TIER1B,Tier2:TIER2}[tier];
 const base={kind:'proposed_tier_template_plan',tier,chainId:CHAIN,token:TOKEN,specHash:SPEC_HASH,commit,owner,agent,addresses,gasCap:GAS_CAP.toString(),failurePolicy:'STOP_EXCEPT_CANONICAL_SHARED_BLOCK_UNVERIFIED',aliasesNotice:'Recipient/attacker aliases are owner-supplied; syntax only is checked, ownership is NOT validated. Use only addresses the owner controls.',gasCeilings:{deployment:Object.fromEntries(Object.entries(deployments).map(([m,d])=>[m,((BigInt(d.localEstimate)*125n+99n)/100n>4000000n?(BigInt(d.localEstimate)*125n+99n)/100n:4000000n).toString()])),setup:'300000',payment:'350000'},bindingRule:'Only rebuild frozen-spec calldata using each confirmed deployment receipt address and origin; no other substitution',minimumInvoiceSecondsAtPipelineStart:900,expiryOffsetSeconds:loadSpec().defaults.invoice.expires_offset_seconds,deployments};
 const jobs=selected.map(key=>{const entry=resolveFixture(base,key,placeholder(key),'0'),setup=ownerSetupPlan({entries:[entry]});return {key,suite:entry.suite,deploymentModel:entry.model,binding:{address:'confirmed_creation_receipt.contractAddress',origin:'confirmed_creation_receipt.block.timestamp'},setupTemplate:setup.actions,paymentTemplate:entry.requests.map((_,i)=>paymentIntent(entry,i)),waits:setup.waits};});
 return {...base,vaultCount:jobs.length,totalTransactions:jobs.reduce((n,j)=>n+1+j.setupTemplate.length+j.paymentTemplate.length,0),totalFundingUnits:(BigInt(jobs.length)*BigInt(loadSpec().defaults.seed_per_model_units)).toString(),jobs,localOnly:LOCAL_ONLY,scopeApproval:'PENDING_separate_owner_approval',results:null,...(rerun?{replacement}:{})};
}
export function buildTierPlan({tier='Tier1A',owner,agent,addresses,stateDirectory,replacement,revision=cleanRevision,build=buildLocally}){
 const commit=revision(),deployments={};for(const model of tier==='Tier2'||tier===S04C_RERUN_TIER?['C']:['A','B','C'])deployments[model]=deploymentPlan({owner,model,stateDirectory,revision:()=>commit,build});
 return assemble({tier,owner,agent,addresses,commit,deployments,replacement});
}
export function validateTierPlan(plan){
 const rebuilt=assemble(plan);if(JSON.stringify(rebuilt)!==JSON.stringify(plan)||BigInt(plan.totalFundingUnits)>=5000000n)throw codedError('PREFLIGHT_FAILED','Tier plan differs from frozen specification');return plan;
}
export function writeTierPlan(file,plan){validateTierPlan(plan);const path=externalStateDirectory(file);writeFileSync(path,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});return sha(readFileSync(path));}
// Read-only provenance gate. The original plan/checkpoint/fixture files are never rewritten.
export function readS04cRerunOrigin({originalPlanFile,originalRunDirectory,ledgerDirectory}){
 originalPlanFile=externalStateDirectory(originalPlanFile);originalRunDirectory=externalStateDirectory(originalRunDirectory);ledgerDirectory=externalStateDirectory(ledgerDirectory);
 const planBytes=readFileSync(originalPlanFile),original=validateTierPlan(JSON.parse(planBytes)),planHash=sha(planBytes);
 if(original.tier!=='Tier1A'||original.commit!==S04C_ORIGINAL_COMMIT||originalRunDirectory!==join(ledgerDirectory,`Tier1A-${planHash}`))throw codedError('PREFLIGHT_FAILED','Original Tier1A revision or run directory mismatch');
 const checkpointBytes=readFileSync(join(originalRunDirectory,'checkpoint.json')),checkpoint=JSON.parse(checkpointBytes);
 if(checkpoint.schema!==1||checkpoint.commit!==original.commit||checkpoint.planSHA256!==planHash||checkpoint.runDirectory!==originalRunDirectory||checkpoint.ledgerDirectory!==ledgerDirectory||checkpoint.failurePolicy!==original.failurePolicy||checkpoint.status!=='completed_with_unverified'||checkpoint.fixtures?.length!==original.jobs.length||checkpoint.fixtures.some((f,i)=>f.key!==original.jobs[i].key||!['completed','unverified'].includes(f.status)))throw codedError('PREFLIGHT_FAILED','Original Tier1A checkpoint identity or completion mismatch');
 const index=original.jobs.findIndex(j=>j.key==='S04/C'),fixture=checkpoint.fixtures[index],evidenceBytes=readFileSync(join(originalRunDirectory,`fixture-${index}-complete.json`)),evidence=JSON.parse(evidenceBytes),fund=evidence.unverifiedEvidence;
 if(fixture.status!=='unverified'||fixture.completeEvidenceSHA256!==sha(evidenceBytes)||evidence.commit!==original.commit||evidence.planSHA256!==planHash||evidence.key!=='S04/C'||evidence.status!=='unverified'||evidence.unverifiedStep!=='setup-0'||evidence.observations?.length!==0||fixture.steps?.deploy?.phase!=='completed'||fixture.steps?.['setup-0']?.phase!=='completed'||Object.keys(fixture.steps).some(k=>!['deploy','setup-0'].includes(k))||JSON.stringify(fixture.steps['setup-0'].output)!==JSON.stringify(fund)||JSON.stringify(fixture.steps.deploy.output)!==JSON.stringify(evidence.binding))throw codedError('PREFLIGHT_FAILED','S04/C is not an untouched unverified funding fixture');
 if(fund?.kind!=='public_setup_evidence'||fund.operation!=='fund'||fund.classification!=='terminal_unverified'||fund.reason!=='SHARED_BLOCK_UNVERIFIED'||fund.commit!==original.commit||fund.canonical!==true||fund.confirmations<2||fund.sharedTransactionBlock!==true||fund.exclusiveTransactionBlock!==false||fund.transactionMatchesIntent!==true||fund.receipt?.status!=='0x1'||!/^0x[a-f0-9]{64}$/.test(fund.transactionHash??'')||fund.receipt.transactionHash!==fund.transactionHash||fund.receipt.blockHash!==fund.blockHash)throw codedError('PREFLIGHT_FAILED','Original S04/C shared-block funding evidence required');
 const replacement=validateReplacement({kind:'separate_rerun_preserve_original',fixture:'S04/C',originalCommit:original.commit,originalPlanSHA256:planHash,originalCheckpointSHA256:sha(checkpointBytes),originalFixtureEvidenceSHA256:sha(evidenceBytes),originalPlanFile,originalRunDirectory,ledgerDirectory,priorReservedFloorWei:S04C_PRIOR_RESERVED_WEI,reason:'SHARED_BLOCK_UNVERIFIED_AT_FUND'});
 return {original,replacement};
}
export function tierConfirmation(plan,hash){return `TIER 44005 token=${TOKEN} tier=${plan.tier} vaults=${plan.vaultCount} transactions=${plan.totalTransactions} fundingUnits=${plan.totalFundingUnits} gasCap=${plan.gasCap} failurePolicy=${plan.failurePolicy} planSHA256=${hash}`;}
function checkApproval(permit){const state=approvals.get(permit);if(!state||sha(readFileSync(state.file))!==state.hash)throw codedError('PLAN_OR_HEAD_CHANGED','Tier plan changed or approval unavailable');return state;}
export function validateSigningTransaction(tx,{address,descriptor,gasCap=GAS_CAP}){
 if(Object.keys(tx).some(k=>!['chainId','type','from','to','data','value','nonce','gas','gasPrice'].includes(k)))throw codedError('SIGNER_REFUSED','Signer transaction policy refused');
 if(!descriptor||addr(tx.from)!==addr(address)||tx.chainId!==44005||tx.type!==0||String(tx.value)!=='0'||!/^\d+$/.test(String(tx.nonce))||BigInt(tx.gas)<=0n||BigInt(tx.gasPrice)<=0n||BigInt(tx.gas)*BigInt(tx.gasPrice)>BigInt(gasCap))throw codedError('SIGNER_REFUSED','Signer transaction policy refused');
 if(['from','to','data','value'].some(k=>String(tx[k]).toLowerCase()!==String(descriptor[k]).toLowerCase()))throw codedError('SIGNER_REFUSED','Signer transaction outside approved step');
 if(descriptor.nonce!==undefined&&String(tx.nonce)!==descriptor.nonce||descriptor.gasCeiling&&BigInt(tx.gas)>BigInt(descriptor.gasCeiling)||descriptor.priceCeiling&&BigInt(tx.gasPrice)>BigInt(descriptor.priceCeiling))throw codedError('PLAN_OR_HEAD_CHANGED','Signer exceeds bound nonce/gas ceiling');
 return true;
}
export function assertTierUnsigned(permit,tx){
 const state=checkApproval(permit);if(state.used)throw codedError('SIGNER_REFUSED','Approved signing step already used');validateSigningTransaction(tx,{address:tx.from,descriptor:state.armed,gasCap:state.plan.gasCap});
 if(![state.plan.owner,state.plan.agent].includes(addr(tx.from)))throw codedError('SIGNER_REFUSED','Signer outside tier accounts');state.used=true;return true;
}
export function pipelineTime(entry,header){
 const origin=BigInt(entry.origin),now=BigInt(header.timestamp),expiry=origin+BigInt(loadSpec().defaults.invoice.expires_offset_seconds);
 if(now<origin||expiry-now<900n)throw codedError('PIPELINE_TIME_EXPIRED','Less than 15 minutes left in invoice window');
 return {origin:origin.toString(),expiry:expiry.toString(),timestamp:now.toString(),elapsed:(now-origin).toString(),remaining:(expiry-now).toString()};
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function confirm(hash,rpc,{sleepImpl=sleep,timeout=150000}={}){
 const deadline=Date.now()+timeout;while(Date.now()<deadline){
  const r=await rpc('eth_getTransactionReceipt',[hash]);if(r){if(r.status!=='0x1')throw codedError('TRANSACTION_REVERTED','Tier step reverted; abort, no retry');const block=await rpc('eth_getBlockByNumber',[r.blockNumber,false]);if(block?.hash!==r.blockHash)throw codedError('REORG_DETECTED','Tier receipt reorg');if(BigInt(await rpc('eth_blockNumber'))-BigInt(r.blockNumber)+1n>=2n)return r;}
  await sleepImpl(1000);
 }throw codedError('CONFIRMATION_TIMEOUT','Tier receipt unknown; manual reconciliation, no retry');
}
async function writeEvidence(path,value){const f=await open(path,'wx');try{await f.writeFile(JSON.stringify(value,null,2)+'\n');await f.sync();}finally{await f.close();}}
export function defaultTierDriver(ctx){
 const {rpc,gasLedger,directory,commit,head,walletFor,recoverSender}=ctx;let setup,payments;
 return {
 async deploy(plan){
  const envelope=await reviewLiveEnvelope(plan,{rpc,publicRpcApproved:true,revision:head});
  const signer=await walletFor(plan.owner,ctx.permit);
  const result=await withDeploymentEvidence(join(directory,'deployments'),persist=>broadcastDeployment(envelope,{rpc,gasLedger,signer,recoverSender,persist,publicRpcApproved:true,broadcast:true,typedConfirmation:confirmationText(envelope),revision:head}),{retryProof:record=>proveUnbroadcast({record,step:recordStep(record),commit,rpc})});
  await confirm(result.hash,rpc);const binding=await contractAddressFromReceipt(result.hash,{rpc,publicRpcApproved:true});
  await verifyDeployment({plan,address:binding.address,rpc,publicRpcApproved:true,head});return binding;
 },
 bind(entry,index){
  const journal=join(directory,`fixture-${index}`),tierPermit=async a=>{const s=checkApproval(ctx.permit);if(!s.armed||['from','to','data','value'].some(k=>a[k]!==s.armed[k]))throw codedError('PREFLIGHT_FAILED','Setup step outside confirmed tier');};
  setup=setupSession(journal,{campaign:{entries:[entry]},rpc,gasLedger,walletFor:address=>walletFor(address,ctx.permit),recoverSender,publicRpcApproved:true,broadcastApproved:true,revision:()=>commit,head,tierPermit});
  payments=publicCoordinator(journal,{campaign:[entry],rpc,gasLedger,signer:{prepare:async tx=>(await walletFor(entry.agent,ctx.permit)).prepare(tx)},recoverSender,publicChainApproved:true,publicRpcApproved:true,broadcastApproved:true,waitingApproved:ctx.plan.tier==='Tier2',revision:()=>commit,head});
 },
 async setup(action){let r=await setup.execute(action.id);if(r.broadcastAttempted&&r.status==='pending'){await confirm(r.hash,rpc);r=await setup.execute(action.id);}if(r.status==='terminal_unverified'&&r.evidence?.payment?.classification==='terminal_unverified')return r.evidence.payment;if(r.status!=='confirmed'||r.evidence?.payment?.classification!=='setup_confirmed')throw codedError(r.failureCode??'EVIDENCE_UNKNOWN','Setup not confirmed; manual reconciliation');return r.evidence;},
 async verify(entry){return verifyCampaignState(entry,rpc);},
 async payment(intent){let r=await payments.execute(intent);if(r.broadcastAttempted&&r.status==='pending'){await confirm(r.hash,rpc);r=await payments.execute(intent);}if(r.status==='terminal_unverified'&&r.evidence?.payment?.classification==='terminal_unverified')return r.evidence.payment;if(!['confirmed','reverted'].includes(r.status)||!r.evidence?.payment||r.evidence.payment.classification==='unknown')throw codedError(r.failureCode??'EVIDENCE_UNKNOWN','Payment outcome unknown; stop');return r.evidence.payment;},
 async reconcile(kind,argument,step,index){
  if(kind==='verify'){if(!step.output)return verifyCampaignState(argument,rpc);if(step.output.specHash!==ctx.plan.specHash||(await rpc('eth_getBlockByNumber',[step.output.block,false]))?.hash!==step.output.blockHash)throw recoveryError('RECOVERY_SETUP_PIN_CHANGED');return step.output;}
  const options={directory,index,kind,argument,step,commit,rpc};if(kind==='deploy')return reconcileDeployment(options);
  const proof=await reconcileTransaction(options);if(proof.recovery==='proven_unbroadcast')return proof;const r=kind==='setup'?await setup.reconcile(argument.id):await payments.reconcile(argument);
  if(r.status==='terminal_unverified'&&r.evidence?.payment?.classification==='terminal_unverified')return r.evidence.payment;
  if(!['confirmed','reverted'].includes(r.status)||!r.evidence?.payment||r.evidence.payment.classification==='unknown'||kind==='setup'&&r.evidence.payment.classification!=='setup_confirmed')throw recoveryError('RECOVERY_PENDING_OR_UNKNOWN');return kind==='setup'?r.evidence:r.evidence.payment;
 }
 };
}
export async function executeTier({planFile,directory,typedConfirmation,rpc,walletFor,recoverSender,scopeApproved=false,publicRpcApproved=false,broadcastApproved=false,signingApproved=false,waitingApproved=false,resume=false,revision=cleanRevision,head=currentRevision,build=buildLocally,driverFactory=defaultTierDriver,sleepImpl=sleep}){
 const originalRpc=rpc;rpc=(method,params=[])=>guarded(method==='eth_sendRawTransaction'?'RPC_BROADCAST_FAILED':method==='eth_estimateGas'?'SIMULATION_FAILED':'RPC_READ_FAILED',()=>originalRpc(method,params));
 if(!scopeApproved||!publicRpcApproved||!broadcastApproved||!signingApproved)throw codedError('SIGNER_REFUSED','Separate owner scope/public/signing/broadcast approval required');
 const file=externalStateDirectory(planFile),bytes=readFileSync(file),hash=sha(bytes),plan=validateTierPlan(JSON.parse(bytes)),commit=revision();
 if(commit!==plan.commit||typedConfirmation!==tierConfirmation(plan,hash)||plan.tier==='Tier2'&&!waitingApproved)throw codedError('PLAN_OR_HEAD_CHANGED','Tier confirmation/revision/wait approval refused');
 directory=externalStateDirectory(directory);
 if(plan.tier===S04C_RERUN_TIER){
  if(directory!==plan.replacement.ledgerDirectory)throw codedError('PREFLIGHT_FAILED','S04/C rerun must use the original shared gas ledger root');
  const origin=readS04cRerunOrigin(plan.replacement);
  if(JSON.stringify(origin.replacement)!==JSON.stringify(plan.replacement)||plan.owner!==origin.original.owner||plan.agent!==origin.original.agent||JSON.stringify(plan.addresses)!==JSON.stringify(origin.original.addresses)||['creationHash','bytecodeHash','runtimeHash'].some(k=>plan.deployments.C[k]!==origin.original.deployments.C[k]))throw codedError('PREFLIGHT_FAILED','Original evidence or S04/C rerun authority changed');
  if(BigInt((await new GasLedger(directory).snapshot()).totalReserved)<BigInt(S04C_PRIOR_RESERVED_WEI))throw codedError('GAS_CAP_EXCEEDED','Existing 0.4095 tQDAY reservations must be retained');
 }
 for(const [model,template] of Object.entries(plan.deployments)){const rebuilt=deploymentPlan({owner:plan.owner,model,stateDirectory:directory,revision:()=>commit,build});if(JSON.stringify(rebuilt)!==JSON.stringify(template))throw codedError('PREFLIGHT_FAILED','Tier deployment differs from fresh build');}
 const runDirectory=join(directory,`${plan.tier}-${hash}`),store=await openTierState({root:directory,runDirectory,plan,hash,commit,resume});
 const rootLedger=new GasLedger(directory);let activePermit=null,activeSlot=null,preflight=null,currentIndex=0,currentStep='start';
 const checkPlan=()=>{if(sha(readFileSync(file))!==hash||head()!==commit)throw codedError('PLAN_OR_HEAD_CHANGED','Tier plan changed or HEAD changed');};
 const scopedLedger={directory,async reserve(transactionId,cost){if(!activeSlot)throw codedError('GAS_CEILING_EXCEEDED','No active ceiling');return rootLedger.bindCeiling(activeSlot,transactionId,cost);}};
 const context={rpc,gasLedger:scopedLedger,directory:runDirectory,commit,head,walletFor,recoverSender,plan};Object.defineProperty(context,'permit',{get:()=>activePermit});
 let driver;
 const executeStep=async(index,id,kind,argument,invoke)=>{
  checkPlan();currentIndex=index;currentStep=id;const fixture=store.state.fixtures[index];let step=fixture.steps[id];
  const descriptor=kind==='deploy'?{from:plan.owner,to:null,data:argument.data,value:'0'}:kind==='verify'?{readonly:true}:Object.fromEntries(['from','to','data','value'].map(k=>[k,argument[k]]));
  if(step&&!['checking','invoked','completed'].includes(step.phase))throw recoveryError('RESUME_INVALID_STEP_PHASE');
  if(step&&JSON.stringify(step.intent)!==JSON.stringify(descriptor))throw recoveryError('RESUME_STEP_CHANGED');
  let retry=false;
  if(step&&['invoked','completed'].includes(step.phase)){
   if(typeof driver.reconcile!=='function')throw recoveryError('RECOVERY_INTERFACE_REQUIRED');
   const output=await driver.reconcile(kind,argument,step,index);checkPlan();
   if(output?.recovery==='proven_unbroadcast'){
    if(step.phase!=='invoked'||kind==='verify'||output.nonce!==step.nonce||output.latestNonce!==step.latestNonce||JSON.stringify(output.descriptor)!==JSON.stringify(step.descriptor))throw recoveryError('RECOVERY_REARM_DESCRIPTOR_MISMATCH');
    const ledger=await rootLedger.snapshot(),slot=ceilingId(hash,fixture.key,id);if(!ledger.entries[slot]||BigInt(ledger.entries[slot])<BigInt(step.gasCeiling)*BigInt(step.priceCeiling))throw recoveryError('RECOVERY_CEILING_MISSING');
    step.unbroadcastProofs??=[];step.unbroadcastProofs.push(output);retry=true;
   }else{step.output=output;step.phase='completed';step.reconciledAt=new Date().toISOString();await store.save();if(output?.classification==='terminal_unverified')throw codedError('SHARED_BLOCK_UNVERIFIED');return output;}
  }
  fixture.status='in_progress';
  if(!retry){
   step=fixture.steps[id]={phase:'checking',kind,intent:descriptor,...(argument.id?{actionId:argument.id}:{})};await store.save();
   if(kind!=='verify'){
    preflight??=await tierGasPreflight(plan,hash,rootLedger,rpc);store.state.gasPreflight=preflight;await store.save();
    step.nonce=BigInt(await rpc('eth_getTransactionCount',[descriptor.from,'pending'])).toString();
    step.latestNonce=BigInt(await rpc('eth_getTransactionCount',[descriptor.from,'latest'])).toString();
    step.gasCeiling=kind==='deploy'?plan.gasCeilings.deployment[argument.model]:plan.gasCeilings[kind];step.priceCeiling=preflight.gasPriceCeiling;
   }
   step.descriptor={...descriptor,...(kind==='verify'?{}:{nonce:step.nonce,gasCeiling:step.gasCeiling,priceCeiling:step.priceCeiling})};
  }
  step.phase='invoked';await store.save(); // Retry retains EXACT prior descriptor, nonce and ceiling slot.
  activeSlot=kind==='verify'?null:ceilingId(hash,fixture.key,id);
  if(kind!=='verify'){activePermit=Object.freeze({});approvals.set(activePermit,{file,hash,plan,armed:Object.freeze(step.descriptor),used:false});}
  try{const output=await invoke();checkPlan();step.output=output;step.phase='completed';await store.save();if(output?.classification==='terminal_unverified')throw codedError('SHARED_BLOCK_UNVERIFIED');return output;}
  finally{if(activePermit)approvals.delete(activePermit);activePermit=null;activeSlot=null;}
 };
 try{
  driver=driverFactory(context);const outcomes=[];
  for(let i=0;i<plan.jobs.length;i++){
   currentIndex=i;currentStep='start';
   const job=plan.jobs[i],fixture=store.state.fixtures[i],deployment=plan.deployments[job.deploymentModel];
   if(fixture.status==='unverified'){
    const path=join(runDirectory,`fixture-${i}-complete.json`);let bytes;try{bytes=readFileSync(path);}catch(error){if(error.code!=='ENOENT'||!fixture.completedEvidence)throw error;const text=JSON.stringify(fixture.completedEvidence,null,2)+'\n';if(sha(Buffer.from(text))!==fixture.completeEvidenceSHA256)throw recoveryError('RECOVERY_COMPLETED_EVIDENCE_CHANGED');await writeEvidence(path,fixture.completedEvidence);bytes=readFileSync(path);}const outcome=JSON.parse(bytes);
    if(sha(bytes)!==fixture.completeEvidenceSHA256||outcome.status!=='unverified'||outcome.planSHA256!==hash||outcome.commit!==commit||outcome.key!==job.key||outcome.unverifiedEvidence?.reason!=='SHARED_BLOCK_UNVERIFIED')throw recoveryError('RECOVERY_COMPLETED_EVIDENCE_CHANGED');
    outcomes.push(outcome);continue; // Terminal observation: never re-sign, re-send or retry this fixture.
   }
   try{
   if(fixture.completeEvidenceSHA256){const expected=['deploy',...job.setupTemplate.map((_,n)=>`setup-${n}`),'verify',...job.paymentTemplate.map((_,n)=>`payment-${n}`)];if(expected.some(id=>fixture.steps[id]?.phase!=='completed')||Object.keys(fixture.steps).some(id=>!expected.includes(id)))throw recoveryError('RECOVERY_COMPLETED_STEPS_MISSING');try{if(sha(readFileSync(join(runDirectory,`fixture-${i}-complete.json`)))!==fixture.completeEvidenceSHA256)throw recoveryError('RECOVERY_COMPLETED_EVIDENCE_CHANGED');}catch(e){if(e.code!=='ENOENT')throw e;if(!fixture.completedEvidence||sha(Buffer.from(JSON.stringify(fixture.completedEvidence,null,2)+'\n'))!==fixture.completeEvidenceSHA256)throw recoveryError('RECOVERY_COMPLETED_EVIDENCE_MISSING');}}
   const binding=await executeStep(i,'deploy','deploy',deployment,()=>driver.deploy(deployment));
   const entry=resolveFixture(plan,job.key,binding.address,binding.timeOrigin);driver.bind(entry,i);
   if(!fixture.originRecord){const timing=pipelineTime(entry,await rpc('eth_getBlockByNumber',['latest',false]));fixture.originRecord={kind:'public_tier_fixture',planSHA256:hash,commit,key:job.key,suite:job.suite,binding,timing,results:null};await store.save();}
   else if(JSON.stringify(fixture.originRecord.binding)!==JSON.stringify(binding)||fixture.originRecord.planSHA256!==hash)throw recoveryError('RECOVERY_ORIGIN_MISMATCH');
   for(const [n,action] of ownerSetupPlan({entries:[entry]}).actions.entries())await executeStep(i,`setup-${n}`,'setup',action,async()=>{
    if(action.operation==='activateVendorAddress'){
     if(!waitingApproved)throw codedError('READINESS_FAILED','Real wait not approved');const deadline=Date.now()+120000;
     for(;;){checkPlan();const header=await rpc('eth_getBlockByNumber',['latest',false]),vendor=await rpc('eth_call',[{to:entry.vault,data:selector('vendorOf(bytes32)')+topic('VENDOR-001').slice(2)},'latest']);if(BigInt(header.timestamp)>=BigInt('0x'+vendor.slice(-64))+2n)break;if(Date.now()>=deadline)throw codedError('CONFIRMATION_TIMEOUT','Real vendor wait timed out');await sleepImpl(1000);}
    }
    pipelineTime(entry,await rpc('eth_getBlockByNumber',['latest',false]));return driver.setup(action);
   });
   await executeStep(i,'verify','verify',entry,()=>driver.verify(entry));
   const observations=[];
   for(let n=0;n<entry.requests.length;n++){const intent=paymentIntent(entry,n);observations.push(await executeStep(i,`payment-${n}`,'payment',intent,async()=>{pipelineTime(entry,await rpc('eth_getBlockByNumber',['latest',false]));return driver.payment(intent);}));}
   // The final file is immutable; resume validates it rather than silently replacing historical evidence.
   const path=join(runDirectory,`fixture-${i}-complete.json`);
   if(fixture.completeEvidenceSHA256){
    let existing;try{existing=readFileSync(path);}catch(e){if(e.code!=='ENOENT')throw e;await writeEvidence(path,fixture.completedEvidence);existing=readFileSync(path);}if(sha(existing)!==fixture.completeEvidenceSHA256)throw recoveryError('RECOVERY_COMPLETED_EVIDENCE_CHANGED');const outcome=JSON.parse(existing);if(outcome.planSHA256!==hash||outcome.key!==job.key)throw recoveryError('RECOVERY_COMPLETED_IDENTITY_MISMATCH');outcomes.push(outcome);
   }else{
    const outcome={...fixture.originRecord,timingFinished:pipelineTime(entry,await rpc('eth_getBlockByNumber',['latest',false])),observations,failures:fixture.failures};
    const text=JSON.stringify(outcome,null,2)+'\n';fixture.completedEvidence=outcome;fixture.completeEvidenceSHA256=sha(Buffer.from(text));await store.save();await writeEvidence(path,outcome);outcomes.push(outcome);
   }
   fixture.status='completed';await store.save();
   }catch(error){
    const failedStep=fixture.steps[currentStep],evidence=failedStep?.output;
    if(safeErrorCode(error)!=='SHARED_BLOCK_UNVERIFIED'||evidence?.classification!=='terminal_unverified'||evidence.reason!=='SHARED_BLOCK_UNVERIFIED'||evidence.canonical!==true||evidence.confirmations<2||evidence.sharedTransactionBlock!==true||evidence.transactionMatchesIntent!==true)throw error;
    const detail={...fixture.originRecord,status:'unverified',unverifiedStep:currentStep,unverifiedEvidence:evidence,observations:Object.entries(fixture.steps).filter(([id,st])=>/^payment-[0-9]+$/.test(id)&&st.phase==='completed').map(([,st])=>st.output),results:null};
    const bytes=JSON.stringify(detail,null,2)+'\n';fixture.status='unverified';fixture.completedEvidence=detail;fixture.completeEvidenceSHA256=sha(Buffer.from(bytes));await store.save();await writeEvidence(join(runDirectory,`fixture-${i}-complete.json`),detail);outcomes.push(detail);
   }
  }
  store.state.status=store.state.fixtures.some(f=>f.status==='unverified')?'completed_with_unverified':'completed';await store.save();return {kind:'public_tier_observations_pending_validation',planSHA256:hash,fixtures:outcomes,results:null};
 }catch(error){const detail=await store.fail(currentIndex,currentStep,error);throw failureError(error,detail);}
 finally{if(activePermit)approvals.delete(activePermit);activePermit=null;await store.close();}
}
