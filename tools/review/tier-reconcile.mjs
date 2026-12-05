import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TOKEN, keccak, selector, words } from './core.mjs';
import { normaliseLegacyTransaction, contractAddressFromReceipt } from './receipts.mjs';
import { recoveryError } from './tier-state.mjs';
import { proveUnbroadcast, proveMissingRecordUnbroadcast } from './unbroadcast-proof.mjs';
import { intentDigest } from '../../runner/journal.mjs';
function validJournalRecord(record,from,commit){
 try{return record&&typeof record==='object'&&!Array.isArray(record)&&record.sourceCommit===commit&&record.intent?.chainId===44005&&record.intent.from===from&&record.digest===intentDigest(record.intent,{allowPublicChain:true})&&typeof record.nonce==='string'&&/^(0|[1-9][0-9]*)$/.test(record.nonce)&&typeof record.latestNonceAtReservation==='string'&&/^(0|[1-9][0-9]*)$/.test(record.latestNonceAtReservation)&&typeof record.broadcastAttempted==='boolean'&&['reserved','ready','failed_not_broadcast','pending','unknown','confirmed','reverted','conflict','unknown_manual_replacement','terminal_unverified'].includes(record.status);}catch{return false;}
}
export async function reconcileTransaction({directory,index,kind,argument,step,commit,rpc}){
 const descriptor=step.descriptor;let record,missing=false;
 try{
  if(kind==='deploy')record=JSON.parse(await readFile(join(directory,'deployments',`44005-${descriptor.from}-${step.nonce}.json`),'utf8'));
  else{
   const journal=JSON.parse(await readFile(join(directory,`fixture-${index}`,`44005-${descriptor.from}.json`),'utf8'));
   if(!journal||journal.version!==1||!Array.isArray(journal.intents)||journal.intents.some(r=>!validJournalRecord(r,descriptor.from,commit))||new Set(journal.intents.map(r=>r.intent.id)).size!==journal.intents.length)throw recoveryError('RECOVERY_CORRUPT_DURABLE_EVIDENCE');
   const matches=journal.intents.filter(r=>r.intent.id===argument.id);if(matches.length>1)throw recoveryError('RECOVERY_CORRUPT_DURABLE_EVIDENCE');
   record=matches[0];missing=matches.length===0;
  }
 }catch(e){if(e.code==='ENOENT')missing=true;else throw recoveryError('RECOVERY_UNREADABLE_DURABLE_EVIDENCE');}
 if(missing)return proveMissingRecordUnbroadcast({step,commit,rpc});
 if(!record||typeof record!=='object'||Array.isArray(record))throw recoveryError('RECOVERY_CORRUPT_DURABLE_EVIDENCE');
 if(record?.broadcastAttempted===false)return proveUnbroadcast({record,step,rpc,commit});
 if(!record||record.broadcastAttempted!==true||!/^0x[0-9a-f]{64}$/.test(record.hash??''))throw recoveryError('RECOVERY_REFUSED_RESEND');
 if((record.sourceCommit??record.commit)!==commit)throw recoveryError('RECOVERY_COMMIT_MISMATCH');
 const saved=record.unsigned??record.intent;
 if(['from','to','data','value'].some(k=>String(saved[k]).toLowerCase()!==String(descriptor[k]).toLowerCase())||String(record.nonce??saved.nonce)!==step.nonce||step.output&&(step.output.transactionHash??step.output.hash??step.output.payment?.transactionHash)!==record.hash)throw recoveryError('RECOVERY_INTENT_MISMATCH');
 const tx=await normaliseLegacyTransaction(await rpc('eth_getTransactionByHash',[record.hash]),rpc);
 if(!tx)throw recoveryError('RECOVERY_UNKNOWN_MANUAL');
 if(tx.hash!==record.hash||String(tx.nonce)!==step.nonce||['from','to','data','value'].some(k=>String(tx[k]).toLowerCase()!==String(descriptor[k]).toLowerCase())||BigInt(tx.gas)>BigInt(step.gasCeiling)||BigInt(tx.gasPrice)>BigInt(step.priceCeiling))throw recoveryError('RECOVERY_TRANSACTION_MISMATCH');
 const receipt=await rpc('eth_getTransactionReceipt',[record.hash]);if(!receipt)throw recoveryError('RECOVERY_PENDING');
 const header=await rpc('eth_getBlockByNumber',[receipt.blockNumber,false]);
 if(header?.hash!==receipt.blockHash||receipt.transactionHash!==record.hash)throw recoveryError('RECOVERY_REORG');
 if(BigInt(await rpc('eth_blockNumber'))-BigInt(receipt.blockNumber)+1n<2n)throw recoveryError('RECOVERY_PENDING');
 if(kind!=='payment'&&receipt.status!=='0x1')throw recoveryError('RECOVERY_REVERTED');
 return {hash:record.hash,receipt};
}
export async function reconcileDeployment(options){
 const result=await reconcileTransaction({...options,kind:'deploy'});if(result.recovery==='proven_unbroadcast')return result;
 const {hash}=result,binding=await contractAddressFromReceipt(hash,{rpc:options.rpc,publicRpcApproved:true});
 if(options.step.output&&JSON.stringify(binding)!==JSON.stringify(options.step.output))throw recoveryError('RECOVERY_BINDING_MISMATCH');
 const header=await options.rpc('eth_getBlockByNumber',['latest',false]);
 if(await options.rpc('eth_getCode',[binding.address,header.number])!==options.argument.runtime)throw recoveryError('RECOVERY_RUNTIME_MISMATCH');
 for(const [field,expected] of [['owner',options.argument.owner],['token',TOKEN]]){const result=words(await options.rpc('eth_call',[{to:binding.address,data:selector(field+'()')},header.number]));if('0x'+result[0]?.slice(-40)!==expected)throw recoveryError('RECOVERY_OWNER_TOKEN_MISMATCH');}
 if((await options.rpc('eth_getBlockByNumber',[header.number,false]))?.hash!==header.hash)throw recoveryError('RECOVERY_REORG');return binding;
}
