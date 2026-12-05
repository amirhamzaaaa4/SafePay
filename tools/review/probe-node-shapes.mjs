// Read-only script. BUILD ONLY until owner explicitly authorises this RPC probe.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { approvedRpc } from './core.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { normaliseLegacyTransaction } from './receipts.mjs';
export async function probeNodeShapes({rpc,publicRpcApproved=false,transactionHash,stateDirectory,maxBlocks=20}){
 if(!publicRpcApproved)throw Error('Real response-shape probe requires explicit owner approval');
 const dir=externalStateDirectory(stateDirectory);if(!Number.isInteger(maxBlocks)||maxBlocks<1||maxBlocks>20)throw Error('Bounded scan required');
 if(await rpc('eth_chainId')!=='0xabe5')throw Error('Wrong chain');
 let selected=transactionHash;
 if(!selected){let height=BigInt(await rpc('eth_blockNumber'));for(let i=0;i<maxBlocks&&height>=0n;i++,height--){const block=await rpc('eth_getBlockByNumber',['0x'+height.toString(16),true]);const tx=block?.transactions?.find(t=>typeof t==='object'&&BigInt(t.type??'0x0')===0n);if(tx){selected=tx.hash;break;}}}
 if(!/^0x[0-9a-fA-F]{64}$/.test(selected??''))throw Error('No legacy transaction found; supply a public hash or retry later');
 const rawTransaction=await rpc('eth_getTransactionByHash',[selected]),rawReceipt=await rpc('eth_getTransactionReceipt',[selected]);
 if(rawTransaction?.hash?.toLowerCase()!==selected.toLowerCase()||rawReceipt?.transactionHash?.toLowerCase()!==selected.toLowerCase())throw Error('Missing/mismatched transaction or receipt');
 const normalised=await normaliseLegacyTransaction(rawTransaction,rpc),block=await rpc('eth_getBlockByNumber',[rawReceipt.blockNumber,false]);if(block?.hash!==rawReceipt.blockHash)throw Error('Noncanonical receipt');
 const report={recorded_at:new Date().toISOString(),kind:'read_only_real_node_response_shapes',chainId:44005,transactionHash:selected,rawTransaction,rawReceipt,chainIdWasMissing:rawTransaction.chainId==null,chainIdSource:normalised.chainIdSource,transactionFields:Object.keys(rawTransaction),receiptFields:Object.keys(rawReceipt),results:null,signing:false,broadcast:false};
 mkdirSync(dir,{recursive:true});const path=join(dir,`node-shapes-${selected.slice(2)}.json`);writeFileSync(path,JSON.stringify(report,null,2)+'\n',{flag:'wx'});return {path,transactionHash:selected,chainIdWasMissing:report.chainIdWasMissing};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2);if(!args.includes('--public-chain-approved'))throw Error('Probe not authorised; explicit chat approval and flag required');
 const value=name=>args[args.indexOf(name)+1];if(!args.includes('--state-dir'))throw Error('External --state-dir required');
 const allowed=new Set(['--public-chain-approved','--state-dir','--tx-hash']);for(let i=0;i<args.length;i++){if(!allowed.has(args[i]))throw Error('Unknown probe flag');if(args[i]!=='--public-chain-approved')i++;}
 let calls=0;const deadline=Date.now()+180000;const rpc=async(m,p)=>{const remaining=deadline-Date.now();if(remaining<=0)throw Error('Probe budget exhausted');const base=approvedRpc({publicRpcApproved:true,retryPolicy:{attempts:1,timeoutMs:Math.min(30000,remaining),deadlineMs:Math.min(65000,remaining),backoffMs:0},fetchImpl:async(url,args)=>{if(++calls>25||Date.now()>=deadline)throw Error('Probe budget exhausted');return fetch(url,{...args,signal:AbortSignal.any([args.signal,AbortSignal.timeout(Math.max(1,deadline-Date.now()))])});}});return base(m,p);};
 console.log(JSON.stringify(await probeNodeShapes({rpc,publicRpcApproved:true,stateDirectory:value('--state-dir'),transactionHash:args.includes('--tx-hash')?value('--tx-hash'):undefined}),null,2));
}
