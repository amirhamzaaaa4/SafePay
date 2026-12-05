import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GasLedger } from './gas-ledger.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { approvedRpc } from './core.mjs';
const readJSON=async path=>JSON.parse(await readFile(path,'utf8'));
export async function spendReport({runDirectory,ledgerDirectory,rpc,publicRpcApproved=false}){
 if(!publicRpcApproved)throw Error('Spend report needs separate read-only RPC approval');
 runDirectory=externalStateDirectory(runDirectory);ledgerDirectory=externalStateDirectory(ledgerDirectory);
 const checkpoint=await readJSON(join(runDirectory,'checkpoint.json'));if(checkpoint.runDirectory!==runDirectory||checkpoint.ledgerDirectory!==ledgerDirectory)throw Error('Run/ledger identity mismatch');
 if(BigInt(await rpc('eth_chainId'))!==44005n)throw Error('Wrong spend-report chain');
 const records=[];
 try{for(const file of await readdir(join(runDirectory,'deployments')))if(/^44005-0x[a-f0-9]{40}-[0-9]+\.json$/.test(file))records.push(await readJSON(join(runDirectory,'deployments',file)));}catch(e){if(e.code!=='ENOENT')throw e;}
 for(let i=0;i<checkpoint.fixtures.length;i++){
  let files=[];try{files=await readdir(join(runDirectory,`fixture-${i}`));}catch(e){if(e.code!=='ENOENT')throw e;}
  for(const file of files)if(/^44005-0x[a-f0-9]{40}\.json$/.test(file)){const journal=await readJSON(join(runDirectory,`fixture-${i}`,file));records.push(...journal.intents);}
 }
 const hashes=new Set(records.filter(r=>/^0x[a-f0-9]{64}$/.test(r.hash??'')).map(r=>r.hash)),rows=[];let actual=0n,complete=true;
 for(const hash of hashes){
  try{
   const receipt=await rpc('eth_getTransactionReceipt',[hash]);if(!receipt){rows.push({hash,status:'pending_or_unknown',actualSpendWei:null});complete=false;continue;}
   if(receipt.transactionHash!==hash||!['0x0','0x1'].includes(receipt.status)||receipt.gasUsed==null)throw Error('Receipt incomplete');
   const header=await rpc('eth_getBlockByNumber',[receipt.blockNumber,false]);if(header?.hash!==receipt.blockHash||BigInt(await rpc('eth_blockNumber'))-BigInt(receipt.blockNumber)+1n<2n)throw Error('Receipt not final/canonical');
   let price=receipt.effectiveGasPrice,priceSource='receipt.effectiveGasPrice';
   if(price==null){const tx=await rpc('eth_getTransactionByHash',[hash]);if(tx?.hash!==hash||BigInt(tx.type??0)!==0n||tx.gasPrice==null)throw Error('Missing legacy gas price');price=tx.gasPrice;priceSource='legacy_transaction.gasPrice';}
   const cost=BigInt(receipt.gasUsed)*BigInt(price);if(cost<0n||(await rpc('eth_getBlockByNumber',[receipt.blockNumber,false]))?.hash!==header.hash)throw Error('Invalid/reorged gas evidence');actual+=cost;
   rows.push({hash,status:'mined',receiptStatus:receipt.status,block:receipt.blockNumber,blockHash:receipt.blockHash,gasUsed:BigInt(receipt.gasUsed).toString(),effectiveGasPrice:BigInt(price).toString(),priceSource,actualSpendWei:cost.toString()});
  }catch{rows.push({hash,status:'unverified',actualSpendWei:null});complete=false;}
 }
 const ledger=await new GasLedger(ledgerDirectory).snapshot(),prefix=`ceiling/${checkpoint.planSHA256}/`,reserved=Object.entries(ledger.entries).filter(([id])=>id.startsWith(prefix)).reduce((n,[,v])=>n+BigInt(v),0n);
 const unhashed=records.filter(r=>r.broadcastAttempted===true&&!r.hash);if(unhashed.length)complete=false;
 return {kind:'read_only_spend_report',chainId:44005,planSHA256:checkpoint.planSHA256,transactionCount:hashes.size,unidentifiedBroadcasts:unhashed.length,complete,actualSpendWei:complete?actual.toString():null,knownActualSpendWei:actual.toString(),runReservedCeilingWei:reserved.toString(),campaignReservedCeilingWei:ledger.totalReserved,rows,ledgerWrites:false,releasableReservationWei:null,note:'Actual receipt spend includes reverted transactions. Unused ceilings are not released. No outcome validation implied.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const a=process.argv.slice(2);if(a.length!==5||a[0]!=='--run-dir'||a[2]!=='--ledger-dir'||a[4]!=='--public-chain-approved')throw Error('Usage: --run-dir EXTERNAL_RUN --ledger-dir EXTERNAL_ROOT --public-chain-approved (read-only approval required)');
 console.log(JSON.stringify(await spendReport({runDirectory:a[1],ledgerDirectory:a[3],rpc:approvedRpc({publicRpcApproved:true}),publicRpcApproved:true}),null,2));
}
