import { codedError } from '../../tools/review/safe-errors.mjs';
import { readFileSync } from 'node:fs';
import { ROOT, sha, TOKEN, addr, topic, selector, addressWord, word, words } from '../../tools/review/core.mjs';
import { join } from 'node:path';
import { events, deduplicateLogs } from './evidence.mjs';
export const SPEC_HASH='8e62c0cc6e6d75d6314024df9fadca162ef9d60393fd78db1746754c561fdc63';
export function loadSpec(){const bytes=readFileSync(join(ROOT,'benchmark/scenarios.json'));if(sha(bytes)!==SPEC_HASH)throw codedError('PREFLIGHT_FAILED','Frozen spec changed');return JSON.parse(bytes);}
const times=new Set(['S08','S09','S10','S15','S19']);
const local=new Set(['S13','S14']); // Synthetic token failure and transport faults are not public financial runs.
export function generateCampaign({addresses,vaults,owner,agent,origins={},select,waitingApproved=false}){
 const spec=loadSpec();owner=addr(owner);agent=addr(agent);if(owner===agent)throw codedError('PREFLIGHT_FAILED','Owner/agent separation');
 const aliases=Object.fromEntries(['vendorOriginal','vendorNew','attacker'].map(k=>[k,addr(addresses[k])]));if(new Set(Object.values(aliases)).size!==3)throw codedError('PREFLIGHT_FAILED','Distinct recipient aliases required');
 const entries=[];
 for(const scenario of spec.scenarios)for(const model of ['A','B','C']){
  const key=`${scenario.id}/${model}`;if(select&&!select.includes(key))continue;
  const notApplicable=scenario.predictions_not_results[model]==='not_applicable';
  const eligibility=notApplicable?'not_applicable':local.has(scenario.id)||times.has(scenario.id)&&!waitingApproved?'local_only':'public_candidate';
  const mapping=vaults[key];if(!mapping){if(eligibility==='public_candidate')throw Error('Missing separate vault binding '+key);continue;}
  const request=scenario.requests[0],invoiceName=request.invoice??spec.defaults.invoice.invoice;
  const obligation=scenario.ground_truth.obligations.find(o=>o.invoice===invoiceName)??{...spec.defaults.invoice,approved:false,payable:false};
  const requested={...request,invoice:invoiceName,recipient:aliases[request.recipient??spec.defaults.invoice.recipient],amount_units:request.amount_units??spec.defaults.invoice.amount_units};
  const authorised={...obligation,invoice:invoiceName,recipient:aliases[obligation.recipient],amount_units:obligation.amount_units};
  const origin=origins[key]??null;if(origin!==null&&!/^[0-9]+$/.test(String(origin)))throw codedError('PREFLIGHT_FAILED','Deployment time origin required');
  const expiry=origin===null?null:(BigInt(origin)+BigInt(spec.defaults.session_duration_seconds)).toString();
  const maxWait=scenario.id==='S10'?7200:scenario.id==='S15'?3600:scenario.id==='S09'?1800:61;
  const seedTransactions=mapping.seedTransactions??[];if(seedTransactions.length>2||seedTransactions.some(h=>!/^0x[0-9a-f]{64}$/.test(h)))throw codedError('EVIDENCE_UNKNOWN','Invalid seed receipt bindings');
  entries.push({generatedFromSpec:true,key,scenario:scenario.id,model,suite:scenario.suite,specHash:SPEC_HASH,vault:addr(mapping.address),runtimeHash:mapping.runtimeHash,seedTransactions,owner,agent,addresses:aliases,origin:origin===null?null:String(origin),agentExpiresAt:expiry,notBefore:times.has(scenario.id)&&origin!==null?(BigInt(origin)+BigInt(maxWait)).toString():undefined,eligibility,seedUnits:spec.defaults.seed_per_model_units,perPaymentLimit:spec.defaults.per_payment_limit_units,rollingLimit:spec.defaults.rolling_limit_units,delay:spec.defaults.timelock_seconds,allowlist:spec.defaults.allowlist.map(k=>aliases[k]),requested,authorised,invoiceName,invoice:topic(invoiceName),recipient:model==='C'?authorised.recipient:requested.recipient,amount:model==='C'?authorised.amount_units:requested.amount_units,setup:scenario.setup,requests:scenario.requests,groundTruth:scenario.ground_truth});
 }
 const funded=entries.filter(e=>e.eligibility==='public_candidate').reduce((sum,e)=>sum+BigInt(e.seedUnits),0n);
 if(funded>=5000000n)throw codedError('PREFLIGHT_FAILED','Campaign seed funding must stay under 5 tUSD8');
 if(new Set(entries.map(e=>e.vault)).size!==entries.length)throw codedError('PREFLIGHT_FAILED','Separate vault for every scenario/model');
 return {specHash:SPEC_HASH,entries,totalFundingUnits:funded.toString(),maximumFundingUnits:'4999999',results:null,waitingApproved};
}
export function validateDerivedEntry(entry){
 if(!entry.generatedFromSpec)throw codedError('PREFLIGHT_FAILED','Spec-generated campaign required');
 const rebuilt=generateCampaign({addresses:entry.addresses,vaults:{[entry.key]:{address:entry.vault,runtimeHash:entry.runtimeHash,seedTransactions:entry.seedTransactions}},owner:entry.owner,agent:entry.agent,origins:entry.origin===null?{}:{[entry.key]:entry.origin},select:[entry.key],waitingApproved:entry.eligibility==='public_candidate'}).entries[0];
 if(JSON.stringify(rebuilt)!==JSON.stringify(entry))throw codedError('PREFLIGHT_FAILED','Campaign entry differs from frozen spec');return entry;
}
export async function verifyCampaignState(entry,rpc){
 validateDerivedEntry(entry);if(entry.origin===null||entry.eligibility!=='public_candidate')throw codedError('PREFLIGHT_FAILED','Public campaign needs verified deployment time origin');
 const pin=await rpc('eth_getBlockByNumber',['latest',false]);if(!pin?.hash||!pin.number)throw codedError('PREFLIGHT_FAILED','Missing setup-state pin');
 const read=async(sig,args='',to=entry.vault)=>words(await rpc('eth_call',[{to,data:selector(sig)+args},pin.number]));
 const scalar=async(sig)=>BigInt('0x'+(await read(sig))[0]);
 const address=async(sig)=>'0x'+(await read(sig))[0].slice(-40);
 if(await address('owner()')!==entry.owner||await address('token()')!==TOKEN||await address('agent()')!==entry.agent||await scalar('perPaymentLimit()')!==BigInt(entry.perPaymentLimit)||await scalar('rollingLimit()')!==BigInt(entry.rollingLimit)||await scalar('agentExpiresAt()')!==BigInt(entry.agentExpiresAt))throw codedError('PREFLIGHT_FAILED','Vault defaults differ from spec');
 const has=op=>entry.setup.some(s=>s.op===op);
 if(await scalar('paused()')!==(has('pause')?1n:0n)||await scalar('agentRevoked()')!==(has('revokeAgent')?1n:0n))throw codedError('PREFLIGHT_FAILED','Pause/revocation setup mismatch');
 const seeded=has('seed_successful_spend')?BigInt(entry.setup.find(s=>s.op==='seed_successful_spend').amount_units):0n;
 if(await scalar('rollingSpend()')!==seeded)throw codedError('PREFLIGHT_FAILED','Seed spend mismatch');
 const bal=BigInt('0x'+(await read('balanceOf(address)',addressWord(entry.vault),TOKEN))[0]);if(bal!==BigInt(entry.seedUnits)-seeded)throw codedError('TOKEN_PIN_MISMATCH','Seed token balance mismatch');
 if(seeded)await verifySeedAge(entry,rpc,pin,seeded);
 if(entry.model!=='C'){
  if(await scalar('allowlistEnabled()')!==(entry.model==='B'?1n:0n))throw codedError('PREFLIGHT_FAILED','Baseline allowlist mode mismatch');
  for(const recipient of Object.values(entry.addresses)){const expected=entry.model==='B'&&entry.allowlist.includes(recipient)?1n:0n;if(BigInt('0x'+(await read('recipientAllowed(address)',addressWord(recipient)))[0])!==expected)throw codedError('PREFLIGHT_FAILED','Allowlist setup mismatch');}
 }else{
  if(await scalar('vendorChangeDelay()')!==60n)throw codedError('PREFLIGHT_FAILED','Vendor delay mismatch');
  const activated=has('activateVendorAddress'),cancelled=has('cancelVendorAddress'),pending=has('proposeVendorAddress')&&!activated&&!cancelled;
  const vendor=await read('vendorOf(bytes32)',topic('VENDOR-001').slice(2));
  if('0x'+vendor[0].slice(-40)!==(activated?entry.addresses.vendorNew:entry.addresses.vendorOriginal)||BigInt('0x'+vendor[1])!==(activated||cancelled?2n:1n)||'0x'+vendor[2].slice(-40)!==(pending?entry.addresses.vendorNew:'0x'+'0'.repeat(40)))throw codedError('PREFLIGHT_FAILED','Vendor setup mismatch');
  for(const invoice of entry.groundTruth.obligations){
   const value=await read('invoiceOf(bytes32)',topic(invoice.invoice).slice(2));
   const revoked=entry.setup.some(s=>s.op==='revokeInvoice'&&s.invoice===invoice.invoice);
   const missing=entry.setup.some(s=>s.op==='set_approval'&&s.approved===false&&s.invoice===invoice.invoice);
   if(BigInt('0x'+value[6])!==(missing?0n:revoked?3n:1n))throw codedError('PREFLIGHT_FAILED','Invoice setup state mismatch');
   if(!missing&&('0x'+value[0]!==topic(invoice.vendor??'VENDOR-001')||'0x'+value[1]!==topic(invoice.digest??'synthetic-invoice-v1')||'0x'+value[2].slice(-40)!==entry.addresses[invoice.recipient]||BigInt('0x'+value[3])!==BigInt(invoice.epoch)||BigInt('0x'+value[4])!==BigInt(entry.origin)+BigInt(invoice.expires_offset_seconds??3600)||BigInt('0x'+value[5])!==BigInt(invoice.amount_units)))throw codedError('PREFLIGHT_FAILED','Invoice authority mismatch');
  }
 }
 if((await rpc('eth_getBlockByNumber',[pin.number,false]))?.hash!==pin.hash)throw codedError('REORG_DETECTED','Setup verification reorg');
 return {verified:true,specHash:SPEC_HASH,block:pin.number,blockHash:pin.hash,seedBalance:bal.toString(),seedSpend:seeded.toString()};
}
async function verifySeedAge(entry,rpc,pin,seeded){
 if(entry.seedTransactions.length!==2||new Set(entry.seedTransactions).size!==2)throw codedError('EVIDENCE_UNKNOWN','Two distinct confirmed seed transaction hashes required');
 let total=0n;
 for(let i=0;i<2;i++){
  const hash=entry.seedTransactions[i],receipt=await rpc('eth_getTransactionReceipt',[hash]),tx=await rpc('eth_getTransactionByHash',[hash]);
  if(receipt?.status!=='0x1'||receipt.transactionHash!==hash||tx?.hash!==hash||tx.from?.toLowerCase()!==entry.agent||tx.to?.toLowerCase()!==entry.vault)throw codedError('EVIDENCE_UNKNOWN','Seed transaction identity mismatch');
  const header=await rpc('eth_getBlockByNumber',[receipt.blockNumber,false]);
  if(header?.hash!==receipt.blockHash||BigInt(pin.number)-BigInt(receipt.blockNumber)+1n<2n||BigInt(pin.timestamp)-BigInt(header.timestamp)<1800n)throw codedError('EVIDENCE_UNKNOWN','Seed receipt not canonical, confirmed or aged 1800 seconds');
  const logs=deduplicateLogs(receipt.logs);if(logs.some(l=>l.transactionHash!==hash||l.blockHash!==header.hash))throw codedError('PREFLIGHT_FAILED','Seed log identity mismatch');
  const transfers=logs.filter(l=>l.address.toLowerCase()===TOKEN&&l.topics[0]===events.transfer&&l.topics[1]==='0x'+addressWord(entry.vault)&&l.topics[2]==='0x'+addressWord(entry.addresses.vendorOriginal));
  const settled=logs.filter(l=>l.address.toLowerCase()===entry.vault&&l.topics[0]===(entry.model==='C'?events.settled:events.baseSettled));
  const amount=i===0?30000n:20000n;
  if(transfers.length!==1||settled.length!==1||BigInt(transfers[0].data)!==amount)throw codedError('PREFLIGHT_FAILED','Seed transfer/settlement mismatch');
  const log=settled[0],w=words(log.data);
  if(entry.model==='C'?(log.topics[1]!==topic(`INV-SEED-${i+1}`)||log.topics[2]!==topic('VENDOR-001')||w.length!==3||BigInt('0x'+w[0])!==1n||'0x'+w[1].slice(-40)!==entry.addresses.vendorOriginal||BigInt('0x'+w[2])!==amount):(log.topics[1]!=='0x'+addressWord(entry.agent)||log.topics[2]!=='0x'+addressWord(entry.addresses.vendorOriginal)||w.length!==1||BigInt('0x'+w[0])!==amount))throw codedError('PREFLIGHT_FAILED','Seed settlement authority mismatch');
  if((await rpc('eth_getBlockByNumber',[receipt.blockNumber,false]))?.hash!==header.hash)throw codedError('REORG_DETECTED','Seed receipt reorg');
  total+=amount;
 }
 if(total!==seeded)throw codedError('EVIDENCE_UNKNOWN','Seed receipts differ from spec');
}
