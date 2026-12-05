import { codedError } from './safe-errors.mjs';
import { TOKEN, selector, words, addressWord } from './core.mjs';
// Reads/simulation only. Call before nonce reservation AND immediately before signing.
export async function setupReadiness(action,rpc){
 const header=await rpc('eth_getBlockByNumber',['latest',false]);
 if(!header?.hash||!header.number||!header.timestamp)throw codedError('READINESS_FAILED','Readiness pin unavailable');
 const now=BigInt(header.timestamp),read=async(signature,args='',to=action.vault)=>words(await rpc('eth_call',[{to,data:selector(signature)+args},header.number]));
 const parameters=words('0x'+action.data.slice(10));
 const integer=w=>BigInt('0x'+w);
 if(action.notBefore!==null&&action.notBefore!==undefined&&now<BigInt(action.notBefore))throw codedError('READINESS_FAILED','Setup action notBefore not reached');
 if(['activateVendorAddress','cancelVendorAddress','proposeVendorAddress','approveInvoice'].includes(action.operation)){
  const vendorId=action.operation==='approveInvoice'?parameters[1]:parameters[0];
  const vendor=await read('vendorOf(bytes32)',vendorId);
  if(vendor.length!==4)throw codedError('READINESS_FAILED','Malformed vendor readiness');
  const pending=integer(vendor[2])!==0n;
  if(['activateVendorAddress','cancelVendorAddress'].includes(action.operation)&&!pending)throw codedError('READINESS_FAILED','No pending vendor change');
  if(action.operation==='proposeVendorAddress'&&pending)throw codedError('READINESS_FAILED','Vendor change already pending');
  if(action.operation==='activateVendorAddress'&&now<integer(vendor[3])+2n)throw codedError('READINESS_FAILED','Vendor readyAt plus safety margin not reached');
  if(action.operation==='approveInvoice'&&(pending||integer(parameters[4])<=now+120n))throw codedError('READINESS_FAILED','Vendor frozen or approval expiry too close');
 }
 if(action.operation==='setAgent'&&integer(parameters[1])<=now+120n)throw codedError('READINESS_FAILED','Agent expiry too close');
 if(action.operation==='fund'){
  const balance=await read('balanceOf(address)',addressWord(action.owner),TOKEN);
  if(balance.length!==1||integer(balance[0])<BigInt(action.amount))throw codedError('READINESS_FAILED','Insufficient owner token funding');
 }
 if(action.operation==='seedPayment'){
  const agent=await read('agent()'),expiry=await read('agentExpiresAt()'),revoked=await read('agentRevoked()');
  if('0x'+agent[0]?.slice(-40)!==action.agent||integer(expiry[0])<=now||integer(revoked[0])!==0n)throw codedError('READINESS_FAILED','Seed agent session invalid');
  if(action.model==='C'){
   const invoice=await read('invoiceOf(bytes32)',parameters[0]);
   if(invoice.length!==7||integer(invoice[6])!==1n||integer(invoice[4])<=now)throw codedError('READINESS_FAILED','Seed invoice not approved or expired');
  }
 }
 // Exact sender/to/data/value, at latest. A simulation revert is never replaced by a gas guess.
 try{await rpc('eth_call',[{from:action.from,to:action.to,data:action.data,value:'0x0',type:'0x0'},'latest']);}
 catch{throw codedError('SIMULATION_FAILED','Setup transaction simulation refused');}
 if((await rpc('eth_getBlockByNumber',[header.number,false]))?.hash!==header.hash)throw codedError('REORG_DETECTED','Readiness pin reorg');
 return {block:header.number,blockHash:header.hash,timestamp:now.toString(),simulated:true};
}
