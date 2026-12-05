import { randomBytes, randomUUID, createECDH, scryptSync, createCipheriv, createDecipheriv, timingSafeEqual } from 'node:crypto';
import { readFile, open } from 'node:fs/promises';
import { externalStateDirectory } from './state-path.mjs';
import { keccak, addr, rejectPublicTestAccount } from './core.mjs';
const invalid=()=>Error('Keystore operation refused');
export function keyAddress(key){
 try{if(!Buffer.isBuffer(key)||key.length!==32)throw invalid();const e=createECDH('secp256k1');e.setPrivateKey(key);return addr('0x'+keccak('0x'+e.getPublicKey(null,'uncompressed').subarray(1).toString('hex')).slice(-40));}catch{throw invalid();}
}
export function freshTestnetKey(){
 for(;;){const key=randomBytes(32);try{rejectPublicTestAccount(keyAddress(key));return key;}catch{key.fill(0);}}
}
function params(kdf){
 if(!kdf||!Number.isSafeInteger(kdf.n)||kdf.n<16384||kdf.n>262144||(kdf.n&(kdf.n-1))||!Number.isSafeInteger(kdf.r)||kdf.r<1||kdf.r>8||!Number.isSafeInteger(kdf.p)||kdf.p<1||kdf.p>4||kdf.dklen!==32||128*kdf.n*kdf.r>96*1024*1024||!/^[a-f0-9]{64}$/i.test(kdf.salt))throw invalid();
 return {N:kdf.n,r:kdf.r,p:kdf.p,maxmem:128*1024*1024};
}
export function encryptKey(key,password,{n=32768}={}){
 let derived;try{
  if(!Buffer.isBuffer(password)||password.length<12||password.length>256)throw invalid();
  const address=keyAddress(key),kdfparams={dklen:32,n,r:8,p:1,salt:randomBytes(32).toString('hex')},iv=randomBytes(16);
  derived=scryptSync(password,Buffer.from(kdfparams.salt,'hex'),32,params(kdfparams));
  const cipher=createCipheriv('aes-128-ctr',derived.subarray(0,16),iv),ciphertext=Buffer.concat([cipher.update(key),cipher.final()]);
  const mac=keccak('0x'+Buffer.concat([derived.subarray(16,32),ciphertext]).toString('hex')).slice(2);
  return {version:3,id:randomUUID(),address:address.slice(2),crypto:{cipher:'aes-128-ctr',cipherparams:{iv:iv.toString('hex')},ciphertext:ciphertext.toString('hex'),kdf:'scrypt',kdfparams,mac}};
 }catch{throw invalid();}finally{derived?.fill(0);}
}
export function decryptKey(store,password,expectedAddress){
 let derived,key;try{
  const c=store?.crypto??store?.Crypto;
  if(store?.version!==3||c?.cipher!=='aes-128-ctr'||c.kdf!=='scrypt'||!/^[a-f0-9]{32}$/i.test(c.cipherparams?.iv??'')||!/^[a-f0-9]{64}$/i.test(c.ciphertext??'')||!/^[a-f0-9]{64}$/i.test(c.mac??'')||!Buffer.isBuffer(password)||password.length>256)throw invalid();
  derived=scryptSync(password,Buffer.from(c.kdfparams.salt,'hex'),32,params(c.kdfparams));
  const ciphertext=Buffer.from(c.ciphertext,'hex'),mac=Buffer.from(keccak('0x'+Buffer.concat([derived.subarray(16,32),ciphertext]).toString('hex')).slice(2),'hex');
  if(!timingSafeEqual(mac,Buffer.from(c.mac,'hex')))throw invalid();
  const decipher=createDecipheriv('aes-128-ctr',derived.subarray(0,16),Buffer.from(c.cipherparams.iv,'hex'));key=Buffer.concat([decipher.update(ciphertext),decipher.final()]);
  const address=keyAddress(key);if(address!==addr('0x'+store.address)||expectedAddress&&address!==addr(expectedAddress))throw invalid();rejectPublicTestAccount(address);
  return key;
 }catch{key?.fill(0);throw Error('Keystore unlock failed');}finally{derived?.fill(0);}
}
export async function readKeystore(path,password,expectedAddress){
 try{const canonical=externalStateDirectory(path),bytes=await readFile(canonical);if(bytes.length>32768)throw invalid();return decryptKey(JSON.parse(bytes),password,expectedAddress);}catch{throw Error('Keystore unlock failed');}
}
export async function createKeystore(path,password,{accountGenerationApproved=false}={}){
 if(!accountGenerationApproved)throw Error('Explicit owner account-generation approval required');
 let key;try{const canonical=externalStateDirectory(path);key=freshTestnetKey();const store=encryptKey(key,password),file=await open(canonical,'wx',0o600);try{await file.writeFile(JSON.stringify(store)+'\n');await file.sync();}finally{await file.close();}return '0x'+store.address;}catch{throw invalid();}finally{key?.fill(0);}
}
