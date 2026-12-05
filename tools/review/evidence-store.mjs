import { codedError } from './safe-errors.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { mkdir, open, rename, unlink, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
// Public transaction evidence only. Never accept raw signed transactions or wallet secrets.
export async function withDeploymentEvidence(directory, work, {retryProof}={}) {
 const root=externalStateDirectory(directory);await mkdir(root,{recursive:true});let lock;
 try{lock=await open(join(root,'deployment.lock'),'wx');}catch{throw codedError('EVIDENCE_UNKNOWN','Deployment evidence locked; investigate, never auto-break stale lock');}
 let record=null,path=null;
 const persist=async update=>{
  if(Object.keys(update).some(k=>!['status','commit','bytecodeHash','creationHash','unsigned','tokenEvidence','hash','latestNonceAtReservation','broadcastAttempted'].includes(k)))throw codedError('EVIDENCE_UNKNOWN','Evidence field excluded');
  if(!record){
   if(update.status!=='reserved_before_sign'||!update.unsigned||!/^[a-f0-9]{40}$/.test(update.commit))throw codedError('PREFLIGHT_FAILED','Reservation required');
   const tx=update.unsigned;
   if(Object.keys(tx).some(k=>!['chainId','type','from','to','value','nonce','gas','gasPrice','data'].includes(k))||!/^0x[a-f0-9]{40}$/.test(tx.from)||!/^[0-9]+$/.test(tx.nonce))throw codedError('EVIDENCE_UNKNOWN','Invalid public transaction');
   path=join(root,`${tx.chainId}-${tx.from}-${tx.nonce}.json`);let f;
   try{f=await open(path,'wx');}catch(e){
    if(e.code!=='EEXIST')throw e;const old=JSON.parse(await readFile(path,'utf8'));
    if(!['failed_not_broadcast','reserved_before_sign','ready_before_broadcast'].includes(old.status)||old.broadcastAttempted!==false||old.latestNonceAtReservation!==update.latestNonceAtReservation||['chainId','from','to','nonce','value','data'].some(k=>old.unsigned[k]!==tx[k]))throw codedError('PREFLIGHT_FAILED','Existing deployment nonce unresolved or changed');
    if(typeof retryProof!=='function')throw codedError('PREFLIGHT_FAILED','Deployment retry requires read-only unbroadcast proof');await retryProof(old);
    record={...update,broadcastAttempted:false,results:null};const temp=path+'.'+randomUUID()+'.tmp';const replacement=await open(temp,'wx');try{await replacement.writeFile(JSON.stringify(record,null,2)+'\n');await replacement.sync();}finally{await replacement.close();}await rename(temp,path);return;
   }
   record={...update,broadcastAttempted:false,results:null};try{await f.writeFile(JSON.stringify(record,null,2)+'\n');await f.sync();}finally{await f.close();}return;
  }
  const allowed={reserved_before_sign:['ready_before_broadcast','failed_not_broadcast'],ready_before_broadcast:['broadcast_attempted','failed_not_broadcast'],broadcast_attempted:['broadcast_once','unknown']};
  if(!allowed[record.status]?.includes(update.status))throw codedError('EVIDENCE_UNKNOWN','Evidence transition order');
  if(update.commit!==record.commit||update.bytecodeHash!==record.bytecodeHash)throw codedError('PLAN_OR_HEAD_CHANGED','Evidence revision changed');
  record={...record,...update};const temp=path+'.'+randomUUID()+'.tmp';const f=await open(temp,'wx');try{await f.writeFile(JSON.stringify(record,null,2)+'\n');await f.sync();}finally{await f.close();}await rename(temp,path);
 };
 try{return await work(persist);}finally{await lock.close();await unlink(join(root,'deployment.lock'));}
}
