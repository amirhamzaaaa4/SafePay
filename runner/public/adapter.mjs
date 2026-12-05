import { codedError } from '../../tools/review/safe-errors.mjs';
import { normaliseLegacyTransaction } from '../../tools/review/receipts.mjs';
import { validateDerivedEntry, verifyCampaignState } from './campaign.mjs';
import { externalStateDirectory } from '../../tools/review/state-path.mjs';
import { LocalCoordinator, normaliseIntent } from '../journal.mjs';
import { CHAIN, TOKEN, addr, selector, addressWord, words, attestToken, cleanRevision, currentRevision, rejectPublicTestAccount, inspectSignedLegacy, keccak, topic } from '../../tools/review/core.mjs';
import { classifyPayment } from './evidence.mjs';
import { proveUnbroadcast, recordStep } from '../../tools/review/unbroadcast-proof.mjs';
const waits=new Set(['S08','S09','S10','S15','S19']);
export function validateCampaign(campaign,{waitingApproved=false}={}) {
 if(!Array.isArray(campaign)||!campaign.length)throw codedError('PREFLIGHT_FAILED','Explicit campaign required');
 const vaults=new Set();for(const entry of campaign){if(!/^S(?:0[1-9]|1[0-9]|20)$/.test(entry.scenario)||!['A','B','C'].includes(entry.model))throw codedError('PREFLIGHT_FAILED','Scenario/model');addr(entry.recipient);if(entry.specHash!=='8e62c0cc6e6d75d6314024df9fadca162ef9d60393fd78db1746754c561fdc63'||!/^0x[0-9a-f]{64}$/.test(entry.runtimeHash)||!/^[1-9][0-9]*$/.test(entry.amount)||(entry.model==='C'&&!/^0x[0-9a-f]{64}$/.test(entry.invoice)))throw codedError('RUNTIME_MISMATCH','Pinned specification, runtime and payment required');validateDerivedEntry(entry);if(entry.eligibility!=='public_candidate')throw codedError('PREFLIGHT_FAILED','Scenario is local-only or not applicable');const v=addr(entry.vault);if(vaults.has(v))throw codedError('PREFLIGHT_FAILED','Separate vault per scenario/model required');vaults.add(v);if(waits.has(entry.scenario)&&(!waitingApproved||!/^[0-9]+$/.test(entry.notBefore??'')))throw codedError('TOKEN_PIN_MISMATCH','Time scenario local-only until owner approves real waiting and records a chain-time deadline');}
 return campaign;
}
export function publicCoordinator(directory,{publicChainApproved=false,publicRpcApproved=false,broadcastApproved=false,waitingApproved=false,campaign,rpc,signer,recoverSender,revision=cleanRevision,head=currentRevision,gasLedger}={}){
 if(!publicChainApproved||!publicRpcApproved)throw codedError('PREFLIGHT_FAILED','Public adapter requires explicit separate owner approval');
 directory=externalStateDirectory(directory);const commit=revision();validateCampaign(campaign,{waitingApproved});
 const transport={publicChainAdapter:true,reviewedCommit:commit,
 async verifyUnbroadcast(record){return proveUnbroadcast({record,step:recordStep(record),commit,rpc});},
 async chainId(){return Number(BigInt(await rpc('eth_chainId')));},
 async latestNonce(from){return BigInt(await rpc('eth_getTransactionCount',[addr(from),'latest'])).toString();},
 async pendingNonce(from){rejectPublicTestAccount(from);return BigInt(await rpc('eth_getTransactionCount',[addr(from),'pending'])).toString();},
 async prepare(intent){
   if(head()!==commit)throw codedError('PLAN_OR_HEAD_CHANGED','Dirty/changed revision');await attestToken(rpc);
   const config=campaign.find(c=>addr(c.vault)===intent.to);if(!config)throw codedError('PREFLIGHT_FAILED','Vault outside approved campaign');
   if(keccak(await rpc('eth_getCode',[intent.to,'latest']))!==config.runtimeHash)throw codedError('RUNTIME_MISMATCH','Vault runtime changed or unverified');
   // Owner must perform real time waits separately, no time travel or automatic sleep.
   if(waits.has(config.scenario)){const head=await rpc('eth_getBlockByNumber',['latest',false]);if(!head?.timestamp||BigInt(head.timestamp)<BigInt(config.notBefore))throw codedError('TOKEN_PIN_MISMATCH','Real chain wait not elapsed');}
   if(intent.firstForVault)await verifyCampaignState(config,rpc);
   const nonce=intent.nonce;
   const gasEstimate=BigInt(await rpc('eth_estimateGas',[{from:intent.from,to:intent.to,data:intent.data,value:'0x0',type:'0x0'}]));
   const gas=(gasEstimate*125n+99n)/100n,gasPrice=BigInt(await rpc('eth_gasPrice'))*2n;
   if(gasPrice<=0n||gas*gasPrice>500000000000000000n)throw codedError('GAS_CAP_EXCEEDED','Public transaction gas cap');
   const unsigned={from:intent.from,to:intent.to,data:intent.data,value:'0',nonce,chainId:CHAIN,type:0,gas:gas.toString(),gasPrice:gasPrice.toString()};
   if(!signer?.prepare)throw codedError('SIGNER_REFUSED','External agent wallet interface required');
   if(!gasLedger?.reserve)throw codedError('GAS_CAP_EXCEEDED','Shared cumulative gas ledger required');
   await gasLedger.reserve(`44005/${unsigned.from}/${unsigned.nonce}`,gas*gasPrice);
   const raw=await signer.prepare(unsigned);const transaction=await inspectSignedLegacy(raw,unsigned,recoverSender);
   return {raw,transaction,hash:transaction.hash};
 },
 async beforeBroadcast(prepared){
   if(!broadcastApproved)throw codedError('PREFLIGHT_FAILED','Explicit one-time broadcast approval required');
   if(head()!==commit)throw codedError('PLAN_OR_HEAD_CHANGED','Dirty/changed revision');await attestToken(rpc);
 },
 async broadcast(prepared){return rpc('eth_sendRawTransaction',[prepared.raw]); // Exactly one call; no retry.
 },
 async transaction(hash){return normaliseLegacyTransaction(await rpc('eth_getTransactionByHash',[hash]),rpc);},
 async findByNonce(){return null;}, // Unknown/replacement is MANUAL, never guessed or rebroadcast.
 async receipt(hash){const receipt=await rpc('eth_getTransactionReceipt',[hash]);return receipt?{...receipt,blockNumber:BigInt(receipt.blockNumber).toString(),status:receipt.status==='0x1'?'success':receipt.status==='0x0'?'reverted':'unknown',raw:receipt}:null;},
 async block(number){return rpc('eth_getBlockByNumber',['0x'+BigInt(number).toString(16),false]);},
 async blockNumber(){return BigInt(await rpc('eth_blockNumber')).toString();},
 async collectEvidence(record,receipt,transaction){
   const config=campaign.find(c=>addr(c.vault)===record.intent.to);if(!config)return {classification:'unknown'};
   const number=BigInt(receipt.blockNumber);if(number===0n)return {classification:'unknown'};
   const blockTag='0x'+number.toString(16),beforeTag='0x'+(number-1n).toString(16);
   const block=await rpc('eth_getBlockByNumber',[blockTag,false]),parent=await rpc('eth_getBlockByNumber',[beforeTag,false]);
   const call=async(to,data,tag)=>rpc('eth_call',[{to,data},tag]);
   const snapshot=async tag=>({vault:BigInt(await call(TOKEN,selector('balanceOf(address)')+addressWord(config.vault),tag)).toString(),recipient:BigInt(await call(TOKEN,selector('balanceOf(address)')+addressWord(config.recipient),tag)).toString(),spend:BigInt(await call(config.vault,selector('rollingSpend()'),tag)).toString(),invoice:config.model==='C'?await call(config.vault,selector('invoiceOf(bytes32)')+config.invoice.slice(2),tag):null});
   const before=await snapshot(beforeTag),after=await snapshot(blockTag);
   const confirms=Number(BigInt(await rpc('eth_blockNumber'))-number+1n);
   const canonical=block?.hash===receipt.blockHash&&block?.parentHash===parent?.hash&&(await rpc('eth_getBlockByNumber',[blockTag,false]))?.hash===block.hash&&(await rpc('eth_getBlockByNumber',[beforeTag,false]))?.hash===parent.hash;
   const evidence={requested:config.requested,authorised:config.authorised,requestIndex:record.intent.id.match(/_r([0-9]+)$/)?.[1]??'0',kind:'public_testnet_observation',chainId:CHAIN,commit,specHash:config.specHash,scenario:config.scenario,model:config.model,vault:addr(config.vault),recipient:addr(config.recipient),amount:config.amount,invoice:config.invoice,caller:record.intent.from,hash:record.hash,blockHash:block?.hash,canonical,confirmations:confirms,exclusiveTransactionBlock:block?.transactions?.length===1&&block.transactions[0]===record.hash,beforeBlockHash:parent?.hash,beforeBlock:beforeTag,afterBlock:blockTag,before,after,receipt:receipt.raw,results:null};
   evidence.transactionMatchesIntent=!!transaction&&transaction.from===record.intent.from&&transaction.to===record.intent.to&&transaction.data===record.intent.data&&transaction.nonce===record.nonce&&transaction.hash===record.hash;
   evidence.sharedTransactionBlock=block?.transactions?.length>1&&block.transactions.includes(record.hash);
   return {...evidence,...classifyPayment(evidence)};
 }};
 const coordinator=new LocalCoordinator(directory,transport,{publicChainApproved:true});
 return {async reconcile(input){return this.execute(input,{reconcileOnly:true});},async execute(input,{reconcileOnly=false}={}){
   if(!reconcileOnly&&!broadcastApproved)throw codedError('PREFLIGHT_FAILED','Execution disabled without explicit broadcast approval');
   const intent=normaliseIntent(input,{allowPublicChain:true});if(intent.chainId!==CHAIN)throw codedError('TOKEN_PIN_MISMATCH','Public adapter chain only');
   const c=campaign.find(c=>addr(c.vault)===intent.to);if(!c)throw codedError('PREFLIGHT_FAILED','Campaign vault missing');
   if(intent.from!==c.agent)throw codedError('PREFLIGHT_FAILED','Campaign agent mismatch');
   const requestIndex=Number(intent.id.match(/_r([0-9]+)$/)?.[1]??0);if(!Number.isSafeInteger(requestIndex)||requestIndex>=c.requests.length)throw codedError('PREFLIGHT_FAILED','Unknown request index');const request=c.requests[requestIndex];
   if(intent.id!==`${c.scenario}_${c.model}_r${requestIndex}`)throw codedError('PREFLIGHT_FAILED','Canonical campaign request ID required');
   const expected=c.model==='C'&&request.op==='proposeVendorAddress'?selector('proposeVendorAddress(bytes32,address)')+topic(request.vendor??'VENDOR-001').slice(2)+addressWord(c.addresses[request.recipient]):c.model==='C'?selector('pay(bytes32)')+c.invoice.slice(2):selector('pay(address,uint256)')+addressWord(c.recipient)+BigInt(c.amount).toString(16).padStart(64,'0');
   if(intent.data!==expected.toLowerCase())throw codedError('PREFLIGHT_FAILED','Calldata differs from approved invoice/request');
   if(!reconcileOnly&&waits.has(c.scenario)){const head=await rpc('eth_getBlockByNumber',['latest',false]);if(!head?.timestamp||BigInt(head.timestamp)<BigInt(c.notBefore))throw codedError('TOKEN_PIN_MISMATCH','Real chain wait not elapsed before nonce reservation');}
   return reconcileOnly?coordinator.reconcile(intent):coordinator.execute(intent);
 }};
}
