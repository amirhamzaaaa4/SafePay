import { recoveryError } from './tier-state.mjs';
// Read-only proof, never a send/replacement lookup. Latest account nonce excludes
// any mined transaction at that nonce; full pending/head blocks check visible txs.
export async function proveUnbroadcast({record,step,rpc,commit}){
 if(!record||record.broadcastAttempted!==false)throw recoveryError('UNBROADCAST_FLAG_NOT_FALSE');
 const saved=record.unsigned??record.intent,nonce=String(record.nonce??saved?.nonce),latest=String(record.latestNonceAtReservation);
 if(!saved||nonce!==step.nonce||latest!==step.latestNonce||nonce!==latest||(record.sourceCommit??record.commit)!==commit)throw recoveryError('UNBROADCAST_RECORD_MISMATCH');
 if(['from','to','data','value'].some(k=>String(saved[k]).toLowerCase()!==String(step.descriptor[k]).toLowerCase()))throw recoveryError('UNBROADCAST_DESCRIPTOR_MISMATCH');
 if(step.gasCeiling!==undefined&&(step.descriptor.nonce!==step.nonce||step.descriptor.gasCeiling!==step.gasCeiling||step.descriptor.priceCeiling!==step.priceCeiling))throw recoveryError('UNBROADCAST_CEILINGS_CHANGED');
 return proveNonceAbsent({saved,nonce,latest,knownHash:record.hash,step,rpc,basis:'durable_broadcast_flag_false'});
}
// Absence is NOT a fabricated durable false flag. Only an invoked checkpoint may
// supply this distinct proof basis; an unreadable/corrupt record never reaches it.
export async function proveMissingRecordUnbroadcast({step,rpc,commit}){
 const saved=step?.descriptor,nonce=step?.nonce,latest=step?.latestNonce;
 if(!/^[a-f0-9]{40}$/.test(commit)||step?.phase!=='invoked'||!['deploy','setup','payment'].includes(step.kind)||!saved||!step.intent)throw recoveryError('UNBROADCAST_CHECKPOINT_INVALID');
 if(![nonce,latest].every(v=>typeof v==='string'&&/^(0|[1-9][0-9]*)$/.test(v))||nonce!==latest||saved.nonce!==nonce||saved.gasCeiling!==step.gasCeiling||saved.priceCeiling!==step.priceCeiling||![step.gasCeiling,step.priceCeiling].every(v=>typeof v==='string'&&/^[1-9][0-9]*$/.test(v)))throw recoveryError('UNBROADCAST_CHECKPOINT_CEILINGS_INVALID');
 if(!/^0x[a-f0-9]{40}$/.test(saved.from)||!(saved.to===null||/^0x[a-f0-9]{40}$/.test(saved.to))||!/^0x(?:[a-f0-9]{2})*$/.test(saved.data)||saved.value!=='0'||(step.kind==='deploy')!==(saved.to===null)||['from','to','data','value'].some(k=>saved[k]!==step.intent[k]))throw recoveryError('UNBROADCAST_CHECKPOINT_DESCRIPTOR_INVALID');
 return proveNonceAbsent({saved,nonce,latest,step,rpc,basis:'checkpoint_without_durable_record'});
}
async function proveNonceAbsent({saved,nonce,latest,knownHash,step,rpc,basis}){
 if(BigInt(await rpc('eth_chainId'))!==44005n)throw recoveryError('UNBROADCAST_WRONG_CHAIN');
 const head=await rpc('eth_getBlockByNumber',['latest',true]);
 if(!head?.number||!head.hash||!Array.isArray(head.transactions))throw recoveryError('UNBROADCAST_HEAD_UNREADABLE');
 for(const tag of ['latest','pending',head.number])if(BigInt(await rpc('eth_getTransactionCount',[saved.from,tag]))!==BigInt(nonce))throw recoveryError('UNBROADCAST_NONCE_MOVED');
 const pending=await rpc('eth_getBlockByNumber',['pending',true]);
 if(!pending||!Array.isArray(pending.transactions))throw recoveryError('UNBROADCAST_PENDING_UNREADABLE');
 for(const txs of [head.transactions,pending.transactions]){
  if(txs.length>10000||txs.some(tx=>!tx||typeof tx!=='object'||typeof tx.from!=='string'||tx.nonce==null))throw recoveryError('UNBROADCAST_TRANSACTIONS_UNREADABLE');
  if(txs.some(tx=>tx.from.toLowerCase()===saved.from.toLowerCase()&&BigInt(tx.nonce)===BigInt(nonce)))throw recoveryError('UNBROADCAST_TRANSACTION_FOUND');
 }
 if(knownHash&&await rpc('eth_getTransactionByHash',[knownHash]))throw recoveryError('UNBROADCAST_TRANSACTION_FOUND');
 if((await rpc('eth_getBlockByNumber',[head.number,false]))?.hash!==head.hash)throw recoveryError('UNBROADCAST_REORG');
 for(const tag of ['latest','pending'])if(BigInt(await rpc('eth_getTransactionCount',[saved.from,tag]))!==BigInt(nonce))throw recoveryError('UNBROADCAST_NONCE_MOVED');
 return {recovery:'proven_unbroadcast',basis,nonce,latestNonce:latest,descriptor:step.descriptor,block:head.number,blockHash:head.hash};
}
export function recordStep(record){const saved=record.unsigned??record.intent;return {nonce:String(record.nonce??saved.nonce),latestNonce:String(record.latestNonceAtReservation),descriptor:{from:saved.from,to:saved.to,data:saved.data,value:saved.value}};}
