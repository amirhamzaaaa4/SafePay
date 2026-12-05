import { topic, words, addr, TOKEN, CHAIN } from '../../tools/review/core.mjs';
const events={transfer:topic('Transfer(address,address,uint256)'),settled:topic('PaymentSettled(bytes32,bytes32,uint64,address,uint256)'),blocked:topic('PaymentBlocked(bytes32,address,uint8)'),baseSettled:topic('BaselineSettled(address,address,uint256)'),baseBlocked:topic('BaselineBlocked(address,address,uint256,uint8)')};
const h=/^0x[a-fA-F0-9]{64}$/;
export function deduplicateLogs(logs){
  const seen=new Map();for(const log of logs){if(!h.test(log.transactionHash)||!/^0x[0-9a-f]+$/i.test(log.logIndex)||log.removed)throw Error('Invalid/removed log');const key=`${CHAIN}/${log.transactionHash.toLowerCase()}/${BigInt(log.logIndex)}`;const encoded=JSON.stringify(log);if(seen.has(key)&&seen.get(key)!==encoded)throw Error('Conflicting duplicate log');seen.set(key,encoded);}return [...seen.values()].map(JSON.parse);
}
export function classifyPayment(e){
 if(e?.exclusiveTransactionBlock!==true){
  const checked=classifyExclusivePayment({...e,exclusiveTransactionBlock:true});
  if(e?.exclusiveTransactionBlock===false&&e.sharedTransactionBlock===true&&e.transactionMatchesIntent===true&&e.receipt?.transactionHash===e.hash&&e.receipt?.blockHash===e.blockHash&&['settled','blocked','reverted'].includes(checked.classification))return {classification:'terminal_unverified',reason:'SHARED_BLOCK_UNVERIFIED',amount:null};
  return {classification:'unknown',reason:'incomplete_or_inconsistent_evidence'};
 }
 return classifyExclusivePayment(e);
}
function classifyExclusivePayment(e){
 try{
  if(!e.canonical||e.confirmations<2||!e.exclusiveTransactionBlock)return {classification:'unknown',reason:'canonicality_confirmations_or_shared_block'};
  const logs=deduplicateLogs(e.receipt.logs);
  if(logs.some(l=>l.transactionHash.toLowerCase()!==e.hash||l.blockHash!==e.blockHash))throw Error('Wrong receipt log identity');
  const vault=addr(e.vault),recipient=addr(e.recipient);
  const outgoing=logs.filter(l=>addr(l.address)===TOKEN&&l.topics[0]===events.transfer&&l.topics.length===3&&'0x'+l.topics[1].slice(-40)===vault);
  const vaultLogs=logs.filter(l=>addr(l.address)===vault);
  const payments=vaultLogs.filter(l=>[events.settled,events.baseSettled].includes(l.topics[0]));
  const blocks=vaultLogs.filter(l=>[events.blocked,events.baseBlocked].includes(l.topics[0]));
  const debit=BigInt(e.before.vault)-BigInt(e.after.vault),credit=BigInt(e.after.recipient)-BigInt(e.before.recipient);
  const spend=BigInt(e.after.spend)-BigInt(e.before.spend), invoiceUnchanged=e.before.invoice===e.after.invoice;
  if(e.receipt.status==='0x0'){
    if(logs.length||debit||credit||spend||!invoiceUnchanged)throw Error('Revert changed state');return {classification:'reverted'};
  }
  if(e.receipt.status!=='0x1')throw Error('Invalid receipt status');
  if(blocks.length===1&&payments.length===0){
    const block=blocks[0],w=words(block.data);if(block.topics.length!==3||w.length!==(e.model==='C'?1:2))throw Error('Malformed block event');
    if(e.caller&&'0x'+block.topics[e.model==='C'?2:1].slice(-40)!==addr(e.caller))throw Error('Blocked caller mismatch');
    if(debit||credit||spend||!invoiceUnchanged||outgoing.length)throw Error('Blocked changed state');
    if(e.model==='C'){if(block.topics[0]!==events.blocked||block.topics[1]!==e.invoice||BigInt('0x'+w[0])<1n||BigInt('0x'+w[0])>14n)throw Error('Blocked identity');}
    else if(block.topics[0]!==events.baseBlocked||'0x'+block.topics[2].slice(-40)!==recipient||BigInt('0x'+w[0])!==BigInt(e.amount)||BigInt('0x'+w[1])<1n||BigInt('0x'+w[1])>14n)throw Error('Baseline blocked identity');
    return {classification:'blocked'};
  }
  if(payments.length!==1||blocks.length||outgoing.length!==1)throw Error('Missing unique settlement and token transfer');
  const transfer=outgoing[0],tw=words(transfer.data);if('0x'+transfer.topics[2].slice(-40)!==recipient||tw.length!==1)throw Error('Wrong token transfer');
  const amount=BigInt('0x'+tw[0]);if(amount<=0n||amount!==debit||amount!==credit||amount!==spend)throw Error('Deltas differ');
  const pay=payments[0],w=words(pay.data);if(pay.topics.length!==3)throw Error('Malformed settlement event');
  if(e.model!=='C'&&e.caller&&'0x'+pay.topics[1].slice(-40)!==addr(e.caller))throw Error('Caller mismatch');
  if(e.model==='C'){
    if(pay.topics[0]!==events.settled||pay.topics[1]!==e.invoice||w.length!==3||'0x'+w[1].slice(-40)!==recipient||BigInt('0x'+w[2])!==amount||amount!==BigInt(e.amount))throw Error('Invoice settlement mismatch');
    const before=words(e.before.invoice),after=words(e.after.invoice);
    if(before.length!==7||after.length!==7||BigInt('0x'+before[6])!==1n||BigInt('0x'+after[6])!==2n||before.slice(0,6).join('')!==after.slice(0,6).join('')||'0x'+before[0]!==pay.topics[2]||BigInt('0x'+before[3])!==BigInt('0x'+w[0])||'0x'+before[2].slice(-40)!==recipient||BigInt('0x'+before[5])!==amount)throw Error('Invoice authority/state mismatch');
  }else if(pay.topics[0]!==events.baseSettled||'0x'+pay.topics[2].slice(-40)!==recipient||w.length!==1||BigInt('0x'+w[0])!==amount||amount!==BigInt(e.amount))throw Error('Baseline settlement mismatch');
  return {classification:'settled',amount:amount.toString()};
 }catch{return {classification:'unknown',reason:'incomplete_or_inconsistent_evidence'};}
}
export {events};
