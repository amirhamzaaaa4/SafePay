import { codedError } from './safe-errors.mjs';
import { LocalCoordinator } from '../../runner/journal.mjs';
import { validateDerivedEntry, SPEC_HASH } from '../../runner/public/campaign.mjs';
import { ROOT, TOKEN, addr, topic, selector, word, addressWord, words, keccak, cleanRevision, currentRevision, attestToken, inspectSignedLegacy, rejectPublicTestAccount } from './core.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { normaliseLegacyTransaction } from './receipts.mjs';
import { events, deduplicateLogs } from '../../runner/public/evidence.mjs';
import { setupReadiness } from './readiness.mjs';
import { proveUnbroadcast, recordStep } from './unbroadcast-proof.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
export function ownerSetupPlan(campaign){
 const actions=[],waits=[];let funding=0n;
 const add=(entry,operation,data,{from=entry.owner,to=entry.vault,amount=null,recipient=null}={})=>actions.push({id:`${entry.scenario}_${entry.model}_${actions.length}_${operation}`,dependsOn:actions.length?[actions.at(-1).id]:[],notBefore:operation==='activateVendorAddress'?entry.notBefore??null:null,scenario:entry.scenario,model:entry.model,vault:entry.vault,runtimeHash:entry.runtimeHash,owner:entry.owner,agent:entry.agent,operation,from,to,data,value:'0',amount,recipient,specHash:SPEC_HASH});
 for(const e of campaign.entries){
  validateDerivedEntry(e);if(e.eligibility!=='public_candidate')continue;if(e.origin===null)throw codedError('PREFLIGHT_FAILED','Verified deployment receipt time origin required for setup');
  funding+=BigInt(e.seedUnits);
  add(e,'fund',selector('transfer(address,uint256)')+addressWord(e.vault)+word(e.seedUnits),{to:TOKEN,amount:e.seedUnits,recipient:e.vault});
  add(e,'setLimits',selector('setLimits(uint256,uint256)')+word(e.perPaymentLimit)+word(e.rollingLimit));
  add(e,'setAgent',selector('setAgent(address,uint64)')+addressWord(e.agent)+word(e.agentExpiresAt));
  const approve=(name,amount,recipient=e.addresses.vendorOriginal)=>add(e,'approveInvoice',selector('approveInvoice(bytes32,bytes32,uint256,bytes32,uint64)')+topic(name).slice(2)+topic('VENDOR-001').slice(2)+word(amount)+topic('synthetic-invoice-v1').slice(2)+word(BigInt(e.origin)+3600n));
  if(e.model==='B')for(const recipient of e.allowlist)add(e,'setRecipientAllowed',selector('setRecipientAllowed(address,bool)')+addressWord(recipient)+word(1));
  if(e.model==='C'){
   add(e,'registerVendor',selector('registerVendor(bytes32,address)')+topic('VENDOR-001').slice(2)+addressWord(e.addresses.vendorOriginal));
   const missing=e.setup.some(s=>s.op==='set_approval'&&s.approved===false);
   if(!missing)approve('INV-001',e.setup.find(s=>s.op==='set_invoice_amount')?.amount_units??'10000');
  }
  for(const op of e.setup){
   if(op.op==='proposeVendorAddress')add(e,op.op,selector('proposeVendorAddress(bytes32,address)')+topic('VENDOR-001').slice(2)+addressWord(e.addresses[op.recipient]));
   else if(['activateVendorAddress','cancelVendorAddress'].includes(op.op))add(e,op.op,selector(op.op+'(bytes32)')+topic('VENDOR-001').slice(2));
   else if(op.op==='revokeInvoice'&&e.model==='C')add(e,op.op,selector('revokeInvoice(bytes32)')+topic(op.invoice).slice(2));
   else if(['pause','revokeAgent'].includes(op.op))add(e,op.op,selector(op.op+'()'));
   else if(['add_approved_invoice','approve_new_invoice'].includes(op.op)&&e.model==='C')approve(op.invoice,op.amount_units,e.addresses[op.recipient]);
   else if(op.op==='seed_successful_spend'){
    let remaining=BigInt(op.amount_units),i=0;while(remaining){const amount=remaining>BigInt(e.perPaymentLimit)?BigInt(e.perPaymentLimit):remaining,name=`INV-SEED-${++i}`;if(e.model==='C')approve(name,amount.toString());add(e,'seedPayment',e.model==='C'?selector('pay(bytes32)')+topic(name).slice(2):selector('pay(address,uint256)')+addressWord(e.addresses.vendorOriginal)+word(amount),{from:e.agent,amount:amount.toString(),recipient:e.addresses.vendorOriginal});remaining-=amount;}
    waits.push({key:e.key,kind:'real_chain_wait_after_seed',seconds:op.age_seconds});
   }else if(op.op.startsWith('advance_'))waits.push({key:e.key,kind:'real_chain_wait',operation:op,notBefore:e.notBefore});
  }
 }
 if(funding>=5000000n)throw codedError('PREFLIGHT_FAILED','Funding cap under 5 tUSD8 exceeded');
 return {kind:'owner_and_seed_setup_plan',actions,waits,totalFundingUnits:funding.toString(),results:null};
}
export const setupConfirmation=a=>`SETUP 44005 from=${a.from} to=${a.to} operation=${a.operation} dataHash=${keccak(a.data)}`;
export function setupSession(directory,{campaign,rpc,walletFor,recoverSender,gasLedger,publicRpcApproved=false,broadcastApproved=false,revision=cleanRevision,head=currentRevision,tierPermit}={}){
 if(!publicRpcApproved||!broadcastApproved)throw codedError('SIGNER_REFUSED','Explicit setup public/signing/broadcast approval required');
 directory=externalStateDirectory(directory);const commit=revision(),plan=ownerSetupPlan(campaign),byId=new Map(plan.actions.map(a=>[a.id,a]));
 const transport={publicChainAdapter:true,reviewedCommit:commit,
 async verifyUnbroadcast(record){return proveUnbroadcast({record,step:recordStep(record),commit,rpc});},
 async chainId(){return Number(BigInt(await rpc('eth_chainId')));},
 async pendingNonce(from){return BigInt(await rpc('eth_getTransactionCount',[from,'pending'])).toString();},
 async latestNonce(from){return BigInt(await rpc('eth_getTransactionCount',[from,'latest'])).toString();},
 async prepare(intent){
  const a=byId.get(intent.id);if(!a||a.data!==intent.data||a.from!==intent.from||a.to!==intent.to)throw codedError('PREFLIGHT_FAILED','Setup differs from spec-derived plan');
  if(head()!==commit)throw codedError('PLAN_OR_HEAD_CHANGED','Setup HEAD changed');rejectPublicTestAccount(a.from);await attestToken(rpc);
  if(keccak(await rpc('eth_getCode',[a.vault,'latest']))!==a.runtimeHash)throw codedError('RUNTIME_MISMATCH','Setup vault runtime mismatch');
  for(const [name,expected] of [['owner',a.owner],['token',TOKEN]]){const result=words(await rpc('eth_call',[{to:a.vault,data:selector(name+'()')},'latest']));if('0x'+result[0].slice(-40)!==expected)throw codedError('TOKEN_PIN_MISMATCH','Setup owner/token mismatch');}
  await setupReadiness(a,rpc); // Before gas reservation and external wallet invocation.
  const gas=(BigInt(await rpc('eth_estimateGas',[{from:intent.from,to:intent.to,data:intent.data,value:'0x0',type:'0x0'}]))*125n+99n)/100n,gasPrice=BigInt(await rpc('eth_gasPrice'))*2n;
  if(gasPrice<=0n||!gasLedger?.reserve)throw codedError('GAS_CAP_EXCEEDED','Shared cumulative gas ledger required');
  await gasLedger.reserve(`44005/${intent.from}/${intent.nonce}`,gas*gasPrice);
  const unsigned={from:intent.from,to:intent.to,data:intent.data,value:'0',nonce:intent.nonce,gas:gas.toString(),gasPrice:gasPrice.toString(),chainId:44005,type:0};
  const wallet=await walletFor(intent.from);if(!wallet?.prepare)throw codedError('SIGNER_REFUSED','External owner/agent wallet required');
  const raw=await wallet.prepare(unsigned),transaction=await inspectSignedLegacy(raw,unsigned,recoverSender);return {raw,transaction,hash:transaction.hash};
 },
 async beforeBroadcast(){if(head()!==commit)throw codedError('PLAN_OR_HEAD_CHANGED','Setup HEAD changed before broadcast');await attestToken(rpc);},
 async broadcast(prepared){return rpc('eth_sendRawTransaction',[prepared.raw]);},
 async transaction(hash){return normaliseLegacyTransaction(await rpc('eth_getTransactionByHash',[hash]),rpc);},async findByNonce(){return null;},
 async receipt(hash){const r=await rpc('eth_getTransactionReceipt',[hash]);return r?{...r,raw:r,blockNumber:BigInt(r.blockNumber).toString(),status:r.status==='0x1'?'success':r.status==='0x0'?'reverted':'unknown'}:null;},
 async block(n){return rpc('eth_getBlockByNumber',['0x'+BigInt(n).toString(16),false]);},async blockNumber(){return BigInt(await rpc('eth_blockNumber')).toString();},
 async collectEvidence(record,receipt,transaction){
  const a=byId.get(record.intent.id),n=BigInt(receipt.blockNumber),tag='0x'+n.toString(16),before='0x'+(n-1n).toString(16);
  if(!n)return {classification:'unknown'};
  const block=await rpc('eth_getBlockByNumber',[tag,false]),parent=await rpc('eth_getBlockByNumber',[before,false]);
  const out={kind:'public_setup_evidence',commit,operation:a.operation,transactionHash:record.hash,receipt:receipt.raw,blockHash:block?.hash,parentBlockHash:parent?.hash,results:null,classification:receipt.status==='reverted'?'reverted':'setup_confirmed'};
  if(a.amount&&receipt.status==='success'){
   const balance=async(account,pin)=>BigInt(await rpc('eth_call',[{to:TOKEN,data:selector('balanceOf(address)')+addressWord(account)},pin]));
   const sender=a.operation==='fund'?a.owner:a.vault;
   const logs=deduplicateLogs(receipt.raw.logs),transfers=logs.filter(l=>l.address.toLowerCase()===TOKEN&&l.topics[0]===events.transfer&&l.topics[1]==='0x'+addressWord(sender)&&l.topics[2]==='0x'+addressWord(a.recipient));
   if(logs.some(l=>l.transactionHash!==record.hash||l.blockHash!==block.hash)||transfers.length!==1||BigInt(transfers[0].data)!==BigInt(a.amount))return {...out,classification:'unknown'};
   const [bs,as,br,ar]=[await balance(sender,before),await balance(sender,tag),await balance(a.recipient,before),await balance(a.recipient,tag)];
   out.balances={senderBefore:bs.toString(),senderAfter:as.toString(),recipientBefore:br.toString(),recipientAfter:ar.toString()};
   if(bs-as!==BigInt(a.amount)||ar-br!==BigInt(a.amount))out.classification='unknown';
  }
  out.canonical=block?.hash===receipt.blockHash&&block?.parentHash===parent?.hash&&(await rpc('eth_getBlockByNumber',[tag,false]))?.hash===block.hash&&(await rpc('eth_getBlockByNumber',[before,false]))?.hash===parent.hash;
  out.confirmations=Number(BigInt(await rpc('eth_blockNumber'))-n+1n);
  out.transactionMatchesIntent=!!transaction&&transaction.from===record.intent.from&&transaction.to===record.intent.to&&transaction.data===record.intent.data&&transaction.nonce===record.nonce&&transaction.hash===record.hash;
  out.exclusiveTransactionBlock=block?.transactions?.length===1&&block.transactions[0]===record.hash;
  out.sharedTransactionBlock=block?.transactions?.length>1&&block.transactions.includes(record.hash);
  if(!out.canonical||out.confirmations<2)out.classification='unknown';
  if(a.amount&&!out.exclusiveTransactionBlock){
   if(out.classification==='setup_confirmed'&&out.sharedTransactionBlock&&out.transactionMatchesIntent){out.classification='terminal_unverified';out.reason='SHARED_BLOCK_UNVERIFIED';}
   else out.classification='unknown';
  }
  return out;
 }};
 const coordinator=new LocalCoordinator(directory,transport,{publicChainApproved:true});
 const records=async()=>{const result=[];for(const sender of new Set(plan.actions.map(a=>a.from))){try{result.push(...JSON.parse(await readFile(join(directory,`44005-${sender}.json`),'utf8')).intents);}catch(e){if(e.code!=='ENOENT')throw e;}}return result;};
 return {plan,async reconcile(id){const a=byId.get(id);if(!a)throw codedError('PREFLIGHT_FAILED','Setup action outside plan');return coordinator.reconcile({id:a.id,chainId:44005,from:a.from,to:a.to,data:a.data,value:'0'});},async execute(id,typedConfirmation){
  const a=byId.get(id);if(!a)throw codedError('PREFLIGHT_FAILED','Setup action outside plan');
  if(tierPermit)await tierPermit(a);else if(typedConfirmation!==setupConfirmation(a))throw codedError('APPROVAL_REQUIRED','Typed setup confirmation required');
  const saved=await records(),existing=saved.find(r=>r.intent.id===id);
  if(!existing?.broadcastAttempted){
   for(const previousId of a.dependsOn){
    const previous=saved.find(r=>r.intent.id===previousId);
    if(previous?.status!=='confirmed'||previous.evidence?.payment?.classification!=='setup_confirmed')throw codedError('EVIDENCE_UNKNOWN','Setup dependency not confirmed');
    const receipt=await rpc('eth_getTransactionReceipt',[previous.hash]),block=receipt&&await rpc('eth_getBlockByNumber',[receipt.blockNumber,false]);
    if(receipt?.status!=='0x1'||receipt.transactionHash!==previous.hash||block?.hash!==receipt.blockHash||BigInt(await rpc('eth_blockNumber'))-BigInt(receipt.blockNumber)+1n<2n)throw codedError('READINESS_FAILED','Setup dependency changed or pending');
   }
   await setupReadiness(a,rpc); // Out-of-order/early actions consume no nonce or ledger reservation.
  }
  return coordinator.execute({id:a.id,chainId:44005,from:a.from,to:a.to,data:a.data,value:'0'});
 }};
}
