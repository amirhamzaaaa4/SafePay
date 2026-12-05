import { codedError, safeErrorCode } from './safe-errors.mjs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(new URL('../toolchain/package.json', import.meta.url));
const { keccak256 } = require('js-sha3');
export const keccak = hex => '0x' + keccak256(Buffer.from(hex.replace(/^0x/, ''), 'hex'));
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const selector = text => '0x' + keccak256(text).slice(0, 8);
export const topic = text => '0x' + keccak256(text);
export const CHAIN = 44005;
export const TOKEN = '0x456569838f1d43009a91eba4263147afd7233483';
export const addr = s => { if (!/^0x[0-9a-fA-F]{40}$/.test(s) || /^0x0{40}$/.test(s)) throw codedError('PREFLIGHT_FAILED','Invalid address'); return s.toLowerCase(); };
export const hex = s => { if (!/^0x(?:[0-9a-fA-F]{2})*$/.test(s)) throw codedError('PREFLIGHT_FAILED','Invalid hex'); return s.toLowerCase(); };
export const word = n => BigInt(n).toString(16).padStart(64, '0');
export const addressWord = s => addr(s).slice(2).padStart(64, '0');
export const words = data => { hex(data); if ((data.length - 2) % 64) throw codedError('PREFLIGHT_FAILED','Invalid ABI words'); return data.slice(2).match(/.{64}/g) ?? []; };
export function currentRevision() {
  return execFileSync('git', ['rev-parse','HEAD'], {cwd:ROOT,encoding:'utf8'}).trim();
}
export function cleanRevision() {
  const commit=currentRevision();
  if(!/^[a-f0-9]{40}$/.test(commit)||execFileSync('git',['status','--porcelain','--untracked-files=normal'],{cwd:ROOT,encoding:'utf8'}).trim())throw codedError('PLAN_OR_HEAD_CHANGED','Clean recorded Git revision required at session start');
  return commit;
}
export function rejectPublicTestAccount(account) {
  // Addresses only: never embed the corresponding public test private keys.
  const known = ['0x90f79bf6eb2c4f870365e785982e1f101e93b906','0x15d34aaf54267db7d7c367839aaf71a00a2c6a65','0x9965507d1a55bcc2695c58ba16fb37d819b0a4dc','0x976ea74026e726554db657fa54763abd0c3a0aa9','0x14dc79964da2c08b23698b3d3cc7ca32193d9955','0x23618e81e3f5cdf7f54c3d65f7fbc0abf5b21e8f','0xa0ee7a142d267c1f36714e4a8f75612f20a79720','0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266','0x70997970c51812dc3a010c7d01b50e0d17dc79c8','0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc','0x90f8bf6a479f320ead074411a4b0e7944ea8c9c1','0xffcf8fdee72ac11b5c542428b35eef5769c409f0'];
  if (known.includes(addr(account))) throw codedError('SIGNER_REFUSED','Known public test signer refused');
}
const reads = new Set(['eth_chainId','eth_getCode','eth_getStorageAt','eth_call','eth_getBlockByNumber','eth_blockNumber','eth_estimateGas','eth_gasPrice','eth_getBalance','eth_getTransactionCount','eth_getTransactionByHash','eth_getTransactionReceipt']);
export function approvedRpc({ publicRpcApproved = false, broadcastApproved = false, fetchImpl = fetch, retryPolicy={} } = {}) {
  const {attempts=3,timeoutMs=30000,deadlineMs=65000,backoffMs=200}=retryPolicy;
  if(!Number.isInteger(attempts)||attempts<1||attempts>3||![timeoutMs,deadlineMs,backoffMs].every(Number.isFinite)||timeoutMs<1||timeoutMs>30000||deadlineMs<1||deadlineMs>65000||backoffMs<0||backoffMs>1000)throw codedError('RPC_READ_FAILED','Invalid bounded RPC policy');
  let id = 0;
  return async (method, params = []) => {
    if (!publicRpcApproved) throw codedError('RPC_READ_FAILED','Public RPC disabled: explicit owner approval required');
    if (!reads.has(method) && !(method === 'eth_sendRawTransaction' && broadcastApproved)) throw codedError('RPC_READ_FAILED','RPC method excluded');
    const stop=Date.now()+deadlineMs,limit=reads.has(method)?attempts:1;
    for(let attempt=0;attempt<limit;attempt++){
      const left=stop-Date.now();if(left<=0)break;
      const request={jsonrpc:'2.0',id:++id,method,params},controller=new AbortController();let timer,retryable=false;
      try{
        const work=(async()=>{let response;try{response=await fetchImpl('https://rpc-test.qday.info',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:controller.signal});}catch{retryable=true;throw codedError('RPC_READ_FAILED','RPC transport unavailable');}
          if(response.status===429||response.status>=500){retryable=true;throw codedError('RPC_READ_FAILED','Transient RPC response');}
          const data=await response.json();if(data.error)throw codedError(method==='eth_estimateGas'||method==='eth_call'&&params[0]?.from?'SIMULATION_FAILED':'RPC_READ_FAILED','RPC response rejected');if(!response.ok||data.jsonrpc!=='2.0'||data.id!==request.id||!('result' in data))throw codedError('RPC_READ_FAILED','RPC response rejected');return data.result;})();
        return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{retryable=true;controller.abort();reject(Error('RPC read/write deadline'));},Math.min(timeoutMs,left));})]);
      }catch(error){
        if(!retryable||attempt+1>=limit||Date.now()>=stop)throw codedError(method==='eth_sendRawTransaction'?'RPC_BROADCAST_FAILED':safeErrorCode(error)!=='UNCLASSIFIED'?safeErrorCode(error):method==='eth_estimateGas'?'SIMULATION_FAILED':'RPC_READ_FAILED','RPC request failed within bounded policy');
      }finally{clearTimeout(timer);controller.abort();}
      await new Promise(resolve=>setTimeout(resolve,Math.min(backoffMs*(attempt+1),Math.max(0,stop-Date.now()))));
    }
    throw codedError('RPC_READ_FAILED','RPC overall deadline exceeded'); // Writes always had exactly ONE attempt.
  };
}
export async function attestToken(rpc, block = 'latest') {
  if (await rpc('eth_chainId') !== '0xabe5') throw codedError('TOKEN_PIN_MISMATCH','Wrong chain');
  const pinned = JSON.parse(readFileSync(new URL('../../docs/evidence/token-probe.json', import.meta.url)));
  const head = await rpc('eth_getBlockByNumber', [block, false]);
  if (!head?.hash || !head.number) throw codedError('TOKEN_PIN_MISMATCH','Missing canonical pin');
  const slots = ['org.zeppelinos.proxy.implementation','org.zeppelinos.proxy.admin'].map(topic);
  const implWord = await rpc('eth_getStorageAt', [TOKEN, slots[0], head.number]);
  const adminWord = await rpc('eth_getStorageAt', [TOKEN, slots[1], head.number]);
  const decode = s => { if (!/^0x0{24}[a-fA-F0-9]{40}$/.test(s)) throw codedError('TOKEN_PIN_MISMATCH','Invalid proxy slot'); return addr('0x'+s.slice(-40)); };
  const implementation = decode(implWord), admin = decode(adminWord);
  if (implementation !== pinned.identified_implementation || admin !== pinned.identified_admin) throw codedError('TOKEN_PIN_MISMATCH','Token proxy identity changed');
  const proxyHash = keccak(await rpc('eth_getCode',[TOKEN,head.number]));
  const implementationHash = keccak(await rpc('eth_getCode',[implementation,head.number]));
  if (proxyHash !== pinned.proxy_code.keccak256 || implementationHash !== pinned.implementation_code.keccak256) throw codedError('TOKEN_PIN_MISMATCH','Token code hash changed');
  if ((await rpc('eth_getBlockByNumber',[head.number,false]))?.hash !== head.hash) throw codedError('REORG_DETECTED','Pin reorg');
  return { block:head.number, blockHash:head.hash, implementation, admin, proxyHash, implementationHash };
}
// Canonical RLP decoder binds every unsigned transaction field to raw signed bytes.
function decodeRlp(b, offset=0) {
  const p=b[offset]; if(p===undefined)throw codedError('PREFLIGHT_FAILED','Truncated RLP');
  if(p<128)return {value:b.subarray(offset,offset+1),end:offset+1};
  const list=p>=192, base=list?192:128, short=p-base;
  let start=offset+1,len=short;
  if(short>55){const n=short-55;if(n>4||b[start]===0)throw codedError('PREFLIGHT_FAILED','RLP length');len=Number(BigInt('0x'+b.subarray(start,start+n).toString('hex')));start+=n;if(len<=55)throw codedError('PREFLIGHT_FAILED','Noncanonical RLP');}
  const end=start+len;if(end>b.length)throw codedError('PREFLIGHT_FAILED','Truncated RLP');
  if(!list){if(len===1&&b[start]<128)throw codedError('PREFLIGHT_FAILED','Noncanonical RLP');return {value:b.subarray(start,end),end};}
  const value=[];for(let i=start;i<end;){const d=decodeRlp(b,i);if(d.end>end)throw codedError('PREFLIGHT_FAILED','RLP overrun');value.push(d.value);i=d.end;}return {value,end};
}
export async function inspectSignedLegacy(raw, expected, recoverSender) {
  hex(raw); const b=Buffer.from(raw.slice(2),'hex'); const decoded=decodeRlp(b);
  if(decoded.end!==b.length||!Array.isArray(decoded.value)||decoded.value.length!==9||decoded.value.some(Array.isArray))throw codedError('PREFLIGHT_FAILED','Legacy signed transaction required');
  const f=decoded.value, number=i=>{if(f[i][0]===0)throw codedError('PREFLIGHT_FAILED','Noncanonical integer');return f[i].length?BigInt('0x'+f[i].toString('hex')):0n;};
  const v=number(6); if(v!==88045n && v!==88046n)throw codedError('PREFLIGHT_FAILED','EIP-155 chain 44005 required');
  if(!number(7)||!number(8))throw codedError('PREFLIGHT_FAILED','Unsigned transaction');
  const tx={nonce:number(0).toString(),gasPrice:number(1).toString(),gas:number(2).toString(),to:f[3].length?'0x'+f[3].toString('hex'):null,value:number(4).toString(),data:'0x'+f[5].toString('hex'),chainId:CHAIN,type:0};
  for(const key of ['nonce','gasPrice','gas','to','value','data'])if(String(tx[key]).toLowerCase()!==String(expected[key]).toLowerCase())throw codedError('PREFLIGHT_FAILED','Signed transaction differs from reviewed intent');
  if(typeof recoverSender!=='function')throw codedError('SIGNER_REFUSED','Owner-supplied reviewed Ethereum signature recovery interface required');
  let recovered;try{recovered=await recoverSender(raw);}catch{throw codedError('SIGNER_REFUSED','External signature recovery failed');}
  const from=addr(recovered); rejectPublicTestAccount(from);
  if(from!==addr(expected.from))throw codedError('SIGNER_REFUSED','Unexpected signer');
  return {...tx,from,hash:keccak(raw)};
}
