import { codedError } from './safe-errors.mjs';
import { addr } from './core.mjs';
export async function normaliseLegacyTransaction(tx,rpc){
 if(!tx)return null;
 const chain=await rpc('eth_chainId');if(chain!=='0xabe5')throw codedError('TOKEN_PIN_MISMATCH','Wrong transaction RPC chain');
 if(BigInt(tx.type??'0x0')!==0n)throw codedError('PREFLIGHT_FAILED','Only legacy response supported');
 let source='transaction';
 if(tx.chainId==null){source='rpc_context';if(tx.v!=null){const v=BigInt(tx.v);if(v<35n||(v-35n)/2n!==44005n)throw codedError('SIGNER_REFUSED','Legacy signature belongs to another chain');source='legacy_v';}}
 else if(BigInt(tx.chainId)!==44005n)throw codedError('TOKEN_PIN_MISMATCH','Wrong transaction chain');
 return {...tx,chainId:44005,chainIdSource:source,type:0,nonce:BigInt(tx.nonce).toString(),value:BigInt(tx.value).toString(),data:tx.input??tx.data};
}
export async function contractAddressFromReceipt(hash,{rpc,publicRpcApproved=false}){
 if(!publicRpcApproved)throw codedError('EVIDENCE_UNKNOWN','Read-only receipt lookup requires owner approval');
 if(!/^0x[0-9a-fA-F]{64}$/.test(hash)||await rpc('eth_chainId')!=='0xabe5')throw codedError('TOKEN_PIN_MISMATCH','Invalid hash/chain');
 const tx=await rpc('eth_getTransactionByHash',[hash]),receipt=await rpc('eth_getTransactionReceipt',[hash]);
 if(!tx||tx.to!==null||tx.hash?.toLowerCase()!==hash.toLowerCase()||receipt?.transactionHash?.toLowerCase()!==hash.toLowerCase()||receipt.status!=='0x1')throw codedError('EVIDENCE_UNKNOWN','Confirmed successful creation receipt required');
 const address=addr(receipt.contractAddress),block=await rpc('eth_getBlockByNumber',[receipt.blockNumber,false]);
 if(block?.hash!==receipt.blockHash||BigInt(await rpc('eth_blockNumber'))-BigInt(receipt.blockNumber)+1n<2n)throw codedError('REORG_DETECTED','Creation reorg/pending');
 const code=await rpc('eth_getCode',[address,receipt.blockNumber]);if(!code||code==='0x')throw codedError('PREFLIGHT_FAILED','No deployed code at creation block');
 if((await rpc('eth_getBlockByNumber',[receipt.blockNumber,false]))?.hash!==block.hash)throw codedError('PREFLIGHT_FAILED','Creation pin changed');
 return {address,creationBlock:receipt.blockNumber,creationBlockHash:block.hash,timeOrigin:BigInt(block.timestamp).toString(),transactionHash:hash,kind:'read_only_creation_receipt'};
}
