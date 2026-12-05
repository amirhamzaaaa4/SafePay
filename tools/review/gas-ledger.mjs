import { codedError } from './safe-errors.mjs';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { externalStateDirectory } from './state-path.mjs';
export const GAS_CAP=500000000000000000n;
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_:/-]{1,180}$/.test(id);
function validate(ledger){
 if(ledger.chainId!==44005||ledger.cap!==GAS_CAP.toString()||!ledger.entries||typeof ledger.entries!=='object'||Array.isArray(ledger.entries))throw codedError('PREFLIGHT_FAILED','Invalid cumulative ledger');
 let total=0n;for(const [id,value] of Object.entries(ledger.entries)){if(!validId(id)||!/^[1-9][0-9]*$/.test(value))throw codedError('PREFLIGHT_FAILED','Invalid ledger entry');total+=BigInt(value);}
 if(total>GAS_CAP)throw codedError('GAS_CAP_EXCEEDED','Cumulative reserved cost exceeds 0.5 tQDAY');
 ledger.bindings??={};if(typeof ledger.bindings!=='object'||Array.isArray(ledger.bindings))throw codedError('GAS_CEILING_EXCEEDED','Invalid ceiling bindings');
 const bound=new Set();for(const [id,ceiling] of Object.entries(ledger.bindings)){if(!validId(id)||!validId(ceiling)||!Object.hasOwn(ledger.entries,ceiling)||bound.has(ceiling))throw codedError('GAS_CEILING_EXCEEDED','Invalid ceiling binding');bound.add(ceiling);}
 ledger.totalReserved=total.toString();return ledger;
}
export class GasLedger {
 constructor(directory){this.directory=externalStateDirectory(directory);}
 async snapshot(){try{return validate(JSON.parse(await readFile(join(this.directory,'gas-ledger-44005.json'),'utf8')));}catch(e){if(e.code!=='ENOENT')throw e;return validate({chainId:44005,cap:GAS_CAP.toString(),entries:{},bindings:{}});}}
 async update(work){
  await mkdir(this.directory,{recursive:true});const lockPath=join(this.directory,'gas-ledger.lock');let lock;
  try{lock=await open(lockPath,'wx');}catch{throw codedError('GAS_CAP_EXCEEDED','Gas ledger locked; manual investigation required');}
  try{
   const ledger=await this.snapshot();work(ledger);validate(ledger);
   const path=join(this.directory,'gas-ledger-44005.json'),tmp=path+'.'+randomUUID()+'.tmp',file=await open(tmp,'wx');
   try{await file.writeFile(JSON.stringify(ledger,null,2)+'\n');await file.sync();}finally{await file.close();}await rename(tmp,path);return ledger;
  }finally{await lock.close();await unlink(lockPath);}
 }
 async reserveMany(reservations){
  return this.update(ledger=>{for(const [id,cost] of Object.entries(reservations)){if(!validId(id)||BigInt(cost)<=0n)throw codedError('GAS_CAP_EXCEEDED','Invalid gas reservation');const previous=BigInt(ledger.entries[id]??0);ledger.entries[id]=(previous>BigInt(cost)?previous:BigInt(cost)).toString();}});
 }
 async reserve(id,cost){const ledger=await this.reserveMany({[id]:cost});return {id,reserved:ledger.entries[id],totalReserved:ledger.totalReserved,cap:ledger.cap};}
 async bindCeiling(ceilingId,transactionId,cost){
  const ledger=await this.update(l=>{
   if(!validId(ceilingId)||!validId(transactionId)||BigInt(cost)<=0n||!Object.hasOwn(l.entries,ceilingId)||BigInt(cost)>BigInt(l.entries[ceilingId]))throw codedError('GAS_CEILING_EXCEEDED','Transaction exceeds preflight ceiling');
   if(l.bindings[transactionId]&&l.bindings[transactionId]!==ceilingId||Object.entries(l.bindings).some(([tx,c])=>c===ceilingId&&tx!==transactionId))throw codedError('GAS_CEILING_EXCEEDED','Ceiling already bound to another transaction');l.bindings[transactionId]=ceilingId;
  });return {id:transactionId,reserved:ledger.entries[ceilingId],totalReserved:ledger.totalReserved,cap:ledger.cap};
 }
}
