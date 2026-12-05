import { codedError } from './safe-errors.mjs';
// BUILD ONLY. No dependency installation, key generation or signing on import.
import { addr, rejectPublicTestAccount } from './core.mjs';
import { readKeystore, keyAddress } from './keystore.mjs';
import { ttySecret } from './tty-secret.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { assertTierUnsigned } from './tier.mjs';
import { loadReviewedViem, forbiddenTransportPath } from './viem-utilities.mjs';
export async function createKeystoreWallets({owner,agent,ownerKeystore,agentKeystore,packageApproved=false,lockfileApproved=false,installApproved=false,signingApproved=false}={}){
 if(!packageApproved||!lockfileApproved||!installApproved||!signingApproved)throw codedError('SIGNER_REFUSED','Separate package, lockfile, install and signing approvals required');
 owner=addr(owner);agent=addr(agent);if(owner===agent)throw codedError('PREFLIGHT_FAILED','Separate owner/agent required');rejectPublicTestAccount(owner);rejectPublicTestAccount(agent);
 const paths=new Map([[owner,externalStateDirectory(ownerKeystore)],[agent,externalStateDirectory(agentKeystore)]]);
 const utilities=loadReviewedViem(),{privateKeyToAccount,recoverTransactionAddress}=utilities;
 const unlocked=new Map();let closed=false;
 const close=()=>{for(const v of unlocked.values())v.key.fill(0);unlocked.clear();closed=true;};
 return {close,async walletFor(requested,permit){
  requested=addr(requested);if(closed||!paths.has(requested))throw codedError('PREFLIGHT_FAILED','Wallet address refused');
  if(!unlocked.has(requested)){
   let password,key;try{
    password=await ttySecret(`Unlock TESTNET ${requested===owner?'owner':'agent'} keystore: `);key=await readKeystore(paths.get(requested),password,requested);
    const account=privateKeyToAccount('0x'+key.toString('hex'));if(addr(account.address)!==requested)throw codedError('PREFLIGHT_FAILED','Address mismatch');unlocked.set(requested,{key,account});key=null;
   }catch{throw codedError('WALLET_UNLOCK_REFUSED','Wallet unlock refused');}finally{password?.fill(0);key?.fill(0);}
  }
  return {async prepare(unsigned){
   try{
    if(closed||keyAddress(unlocked.get(requested).key)!==requested||addr(unsigned.from)!==requested)throw codedError('PREFLIGHT_FAILED','Address mismatch');rejectPublicTestAccount(requested);
    assertTierUnsigned(permit,unsigned);
    const {account}=unlocked.get(requested),nonce=Number(unsigned.nonce);if(!Number.isSafeInteger(nonce)||nonce<0)throw codedError('PREFLIGHT_FAILED','Nonce range');
    const raw=await account.signTransaction({chainId:44005,type:'legacy',to:unsigned.to??undefined,data:unsigned.data,value:0n,gas:BigInt(unsigned.gas),gasPrice:BigInt(unsigned.gasPrice),nonce});
    if(utilities.loadedModules.some(forbiddenTransportPath))throw codedError('PREFLIGHT_FAILED','Transport module was loaded');return raw;
   }catch{throw codedError('SIGNER_REFUSED','Wallet signing refused');}
  }};
 },async recoverSender(raw){try{return addr(await recoverTransactionAddress({serializedTransaction:raw}));}catch{throw codedError('PREFLIGHT_FAILED','Transaction recovery refused');}}};
}
