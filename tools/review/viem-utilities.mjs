import { createRequire, registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
export const forbiddenTransportPath=value=>/(?:^|[/\\])(?:ws|isows)(?:[/\\]|$)|[/\\](?:clients[/\\])?transports[/\\](?:http|webSocket)\./i.test(value);
export function loadReviewedViem(){
 const require=createRequire(new URL('../toolchain/package.json',import.meta.url));
 try{
  if(JSON.parse(readFileSync(require.resolve('viem/package.json'),'utf8')).version!=='2.58.6')throw Error('Wrong version');
  const hook=registerHooks({resolve(specifier,context,next){const result=next(specifier,context);if(forbiddenTransportPath(result.url))throw Error('Transport import refused');return result;}});
  let accounts,utils;try{accounts=require('viem/accounts');utils=require('viem/utils');}finally{hook.deregister();}
  const loaded=Object.keys(require.cache);if(loaded.some(forbiddenTransportPath))throw Error('Transport was loaded');
  if(['recoverAddress','parseTransaction','serializeTransaction','keccak256'].some(name=>typeof utils[name]!=='function')||typeof accounts.privateKeyToAccount!=='function')throw Error('Utility unavailable');
  // viem/utils does not export recoverTransactionAddress. Compose its documented
  // primitives using the same unsigned-payload procedure as viem's MIT-licensed helper:
  // https://github.com/wevm/viem/blob/viem%402.58.6/src/utils/signature/recoverTransactionAddress.ts
  const recoverTransactionAddress=async({serializedTransaction})=>{
   const parsed=utils.parseTransaction(serializedTransaction);
   if(parsed.type!=='legacy'||Number(parsed.chainId)!==44005||![88045n,88046n].includes(BigInt(parsed.v)))throw Error('Only protected legacy chain 44005 recovery allowed');
   const signature={r:parsed.r,s:parsed.s,v:parsed.v,yParity:parsed.yParity};
   const unsigned={...parsed,r:undefined,s:undefined,v:undefined,yParity:undefined,sidecars:undefined};
   return utils.recoverAddress({hash:utils.keccak256(utils.serializeTransaction(unsigned)),signature});
  };
  return {privateKeyToAccount:accounts.privateKeyToAccount,recoverTransactionAddress,parseTransaction:utils.parseTransaction,get loadedModules(){return Object.keys(require.cache);}};
 }catch{throw Error('Reviewed viem documented subpaths unavailable or forbidden transport dependency; review required');}
}
