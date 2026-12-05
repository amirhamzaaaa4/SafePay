import { tmpdir } from 'node:os';
import { generateCampaign } from '../../runner/public/campaign.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, currentRevision, TOKEN, CHAIN, keccak, word, addressWord, selector, attestToken, approvedRpc, rejectPublicTestAccount, inspectSignedLegacy } from '../review/core.mjs';
import { deploymentPlan, reviewLiveEnvelope, broadcastDeployment, confirmationText } from '../review/deploy.mjs';
import { buildLocally } from '../review/local-build.mjs';
import { verifyDeployment } from '../review/verify-deployment.mjs';
import { classifyPayment, deduplicateLogs, events } from '../../runner/public/evidence.mjs';
import { publicCoordinator, validateCampaign } from '../../runner/public/adapter.mjs';
import { LocalCoordinator, normaliseIntent } from '../../runner/journal.mjs';
const TESTROOT=mkdtempSync(join(tmpdir(),'safepay-tools-'));const ledger={async reserve(){return {totalReserved:'1'};}};
const owner='0x'+'11'.repeat(20),vault='0x'+'22'.repeat(20),recipient='0x'+'33'.repeat(20),hash='0x'+'44'.repeat(32),bh='0x'+'55'.repeat(32),iid='0x'+'66'.repeat(32),vid='0x'+'77'.repeat(32),commit=currentRevision();
const probe=JSON.parse(readFileSync(join(ROOT,'docs/evidence/token-probe.json')));
const code=address=>probe.reads.find(r=>r.method==='eth_getCode'&&r.params[0].toLowerCase()===address.toLowerCase()).result;
function rpcFixture(overrides={}) { const calls=[];const rpc=async(method,params=[])=>{calls.push({method,params});if(overrides[method])return overrides[method](params);
 if(method==='eth_chainId')return '0xabe5';if(method==='eth_getBlockByNumber')return {number:'0x10',hash:bh};
 if(method==='eth_getStorageAt')return '0x'+addressWord(params[1]===probe.storage_probes.find(p=>p.family==='zeppelinos_implementation').slot?probe.identified_implementation:probe.identified_admin);
 if(method==='eth_getCode')return code(params[0]);if(method==='eth_estimateGas')return '0x100000';if(method==='eth_gasPrice')return '0x1';if(method==='eth_getBalance')return '0x10000000000000000';if(method==='eth_getTransactionCount')return '0x1';if(method==='eth_sendRawTransaction')return keccak(params[0]);throw Error('Unexpected mock method '+method);
 };return {rpc,calls}; }
const build=()=>({creationBytecode:'0x6000',runtime:'0x6001',executionGas:'200000',runtimeHash:keccak('0x6001'),compilerSha256:'fixture'});
const plan=()=>deploymentPlan({owner,build,revision:()=>commit});
// Test-only signed-wire fixture; sender recovery is mocked, never a real signature.
function rlp(fields){const b=fields.map(s=>{const x=Buffer.from(s,'hex');return x.length===1&&x[0]<128?x:Buffer.concat([x.length<=55?Buffer.from([128+x.length]):Buffer.from([184,x.length]),x]);});const body=Buffer.concat(b);return '0x'+Buffer.concat([Buffer.from([248,body.length]),body]).toString('hex');}
const num=n=>{let s=BigInt(n).toString(16);return s==='0'?'':s.length%2?'0'+s:s;};
const wire=e=>rlp([num(e.nonce),num(e.gasPrice),num(e.gas),e.to?e.to.slice(2):'',num(e.value),e.data.slice(2),num(88045),num(1),num(1)]);

test('public RPC default is closed before fetch',async()=>{let calls=0;const rpc=approvedRpc({fetchImpl:()=>{calls++;}});await assert.rejects(rpc('eth_chainId'),/disabled/);assert.equal(calls,0);});
test('write RPC requires distinct broadcast approval',async()=>{let calls=0;const rpc=approvedRpc({publicRpcApproved:true,fetchImpl:()=>{calls++;}});await assert.rejects(rpc('eth_sendRawTransaction',['0x']),/excluded/);assert.equal(calls,0);});
test('local allowlist default stays local',()=>{assert.throws(()=>normaliseIntent({id:'a',chainId:44005,from:owner,to:vault,data:'0x',value:'0'}),/not authorised/);});
test('public adapter requires explicit approval',()=>{assert.throws(()=>publicCoordinator('outputs/test',{rpc:()=>{throw Error('network');}}),/approval/);});
test('known public test accounts refused',()=>{assert.throws(()=>rejectPublicTestAccount('0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266'),/public test/);});
test('offline deployment plan binds constructor and bytecode',()=>{const p=plan();assert.equal(p.type,0);assert.equal(p.vendorChangeDelay,60);assert.ok(p.data.endsWith(addressWord(TOKEN)+addressWord(owner)+word(60)));assert.equal(p.creationHash,keccak(p.data));});
test('live envelope default never calls RPC',async()=>{const f=rpcFixture();await assert.rejects(reviewLiveEnvelope(plan(),{rpc:f.rpc,revision:()=>commit}),/approval/);assert.equal(f.calls.length,0);});
test('wrong chain rejected before gas or signing',async()=>{const f=rpcFixture({eth_chainId:()=> '0x1'});await assert.rejects(reviewLiveEnvelope(plan(),{rpc:f.rpc,publicRpcApproved:true,revision:()=>commit}),/Wrong chain/);assert.equal(f.calls.length,1);});
test('proxy identity drift fails closed',async()=>{const f=rpcFixture({eth_getStorageAt:()=> '0x'+addressWord(owner)});await assert.rejects(attestToken(f.rpc),/identity changed/);});
test('proxy code drift fails closed',async()=>{const f=rpcFixture({eth_getCode:()=> '0x6000'});await assert.rejects(attestToken(f.rpc),/code hash/);});
test('gas envelope and cap checked',async()=>{const f=rpcFixture();const e=await reviewLiveEnvelope(plan(),{rpc:f.rpc,publicRpcApproved:true,revision:()=>commit});assert.ok(BigInt(e.gasEnvelope.maximumCostWei)<=500000000000000000n);const high=rpcFixture({eth_gasPrice:()=> '0xffffffffffffffffffffffff'});await assert.rejects(reviewLiveEnvelope(plan(),{rpc:high.rpc,publicRpcApproved:true,revision:()=>commit}),/0.5/);});
test('typed confirmation is mandatory before RPC/signing',async()=>{let signed=0;await assert.rejects(broadcastDeployment(plan(),{publicRpcApproved:true,broadcast:true,typedConfirmation:'yes',signer:{prepare(){signed++;}}}),/typed/);assert.equal(signed,0);});
test('deployment persists reservation then hash before a single broadcast',async()=>{const f=rpcFixture(),e=await reviewLiveEnvelope(plan(),{rpc:f.rpc,publicRpcApproved:true,revision:()=>commit});const states=[];const signer={async prepare(tx){assert.equal(states.at(-1),'reserved_before_sign');return wire(tx);}};const result=await broadcastDeployment(e,{rpc:async(m,p)=>{if(m==='eth_sendRawTransaction')assert.equal(states.at(-1),'broadcast_attempted');return f.rpc(m,p);},publicRpcApproved:true,broadcast:true,typedConfirmation:confirmationText(e),signer,gasLedger:ledger,recoverSender:async()=>owner,revision:()=>commit,persist:async e=>states.push(e.status)});assert.equal(result.hash,f.calls.find(c=>c.method==='eth_sendRawTransaction')&&result.hash);assert.equal(f.calls.filter(c=>c.method==='eth_sendRawTransaction').length,1);});
test('wrong raw chain/type and absent recovery rejected',async()=>{await assert.rejects(inspectSignedLegacy('0x02',{},async()=>owner),/RLP|Legacy|Truncated/);const p={...plan(),from:owner,nonce:'1',gas:'1000',gasPrice:'1'};await assert.rejects(inspectSignedLegacy(wire(p),p),/recovery/);});
test('signed raw data bound to reserved intent',async()=>{const p={...plan(),from:owner,nonce:'1',gas:'1000',gasPrice:'1'};await assert.rejects(inspectSignedLegacy(wire(p),{...p,data:'0x00'},async()=>owner),/differs/);});
test('read-only verifier default is closed',async()=>{const f=rpcFixture();await assert.rejects(verifyDeployment({plan:plan(),address:vault,rpc:f.rpc}),/approval/);assert.equal(f.calls.length,0);});
test('read-only verifier checks exact runtime and all constructor/config values',async()=>{const p=plan(),map={owner:addressWord(owner),token:addressWord(TOKEN),agent:word(0),paused:word(0),perPaymentLimit:word(0),rollingLimit:word(0),vendorChangeDelay:word(60)};const f=rpcFixture({eth_getCode:params=>params[0]===vault?p.runtime:code(params[0]),eth_call:params=>{const n=Object.keys(map).find(n=>selector(n+'()')===params[0].data);return '0x'+map[n];}});const v=await verifyDeployment({plan:p,address:vault,rpc:f.rpc,publicRpcApproved:true});assert.equal(v.bytecodeExactMatch,true);assert.equal(f.calls.some(x=>x.method==='eth_sendRawTransaction'),false);});
const campaign=generateCampaign({addresses:{vendorOriginal:recipient,vendorNew:'0x'+'ab'.repeat(20),attacker:'0x'+'cd'.repeat(20)},vaults:{'S01/C':{address:vault,runtimeHash:hash}},owner,agent:owner==='0x'?'': '0x'+'aa'.repeat(20),origins:{'S01/C':'100'},select:['S01/C']}).entries;

test('campaign forbids shared vaults',()=>assert.throws(()=>validateCampaign([...campaign,{...campaign[0],scenario:'S02'}]),/Separate|differs/));
for(const id of ['S08','S10','S15','S19'])test(id+' requires explicit real-wait approval',()=>{const entry=generateCampaign({addresses:campaign[0].addresses,vaults:{[id+'/C']:{address:vault,runtimeHash:hash}},owner,agent:campaign[0].agent,origins:{[id+'/C']:'100'},select:[id+'/C']}).entries;assert.throws(()=>validateCampaign(entry),/local-only/);});
function evidence(){const before='0x'+vid.slice(2)+word(123)+addressWord(recipient)+word(1)+word(999999)+word(10)+word(1),after=before.slice(0,-64)+word(2);return {canonical:true,confirmations:2,exclusiveTransactionBlock:true,hash,blockHash:bh,vault,recipient,caller:owner,amount:'10',invoice:iid,model:'C',before:{vault:'20',recipient:'0',spend:'0',invoice:before},after:{vault:'10',recipient:'10',spend:'10',invoice:after},receipt:{status:'0x1',logs:[{address:TOKEN,topics:[events.transfer,'0x'+addressWord(vault),'0x'+addressWord(recipient)],data:'0x'+word(10),transactionHash:hash,blockHash:bh,logIndex:'0x0'},{address:vault,topics:[events.settled,iid,vid],data:'0x'+word(1)+addressWord(recipient)+word(10),transactionHash:hash,blockHash:bh,logIndex:'0x1'}]}};}
test('settlement requires event/token/deltas/invoice evidence',()=>assert.equal(classifyPayment(evidence()).classification,'settled'));
for(const [name,mutate] of [['missing vault event',e=>e.receipt.logs.pop()],['missing Transfer',e=>e.receipt.logs.shift()],['wrong credit',e=>e.after.recipient='9'],['wrong invoice',e=>e.after.invoice=e.before.invoice],['one confirmation',e=>e.confirmations=1],['reorg',e=>e.canonical=false],['shared block',e=>e.exclusiveTransactionBlock=false]])test('unknown on '+name,()=>{const e=evidence();mutate(e);assert.equal(classifyPayment(e).classification,'unknown');});
test('log deduplication rejects conflicts and removed logs',()=>{const l=evidence().receipt.logs[0];assert.equal(deduplicateLogs([l,l]).length,1);assert.throws(()=>deduplicateLogs([l,{...l,data:'0x00'}]),/Conflicting/);assert.throws(()=>deduplicateLogs([{...l,removed:true}]),/removed/);});
test('receipt success alone is never payment',()=>{const e=evidence();e.receipt.logs=[];assert.equal(classifyPayment(e).classification,'unknown');});
test('local build patches immutables and measures simulated creation gas',()=>{const b=buildLocally(owner,60,'C',{stateDirectory:TESTROOT});assert.ok(BigInt(b.executionGas)>0n);assert.ok(b.runtime.toLowerCase().includes(TOKEN.slice(2)));assert.equal(b.runtimeHash,keccak(b.runtime));});

test('public factory with no broadcast approval cannot request signature',async()=>{let signed=0;const c=publicCoordinator(TESTROOT,{publicChainApproved:true,publicRpcApproved:true,campaign,revision:()=>commit,rpc:()=>{throw Error('network');},signer:{prepare(){signed++;}}});await assert.rejects(c.execute({}),/Execution disabled/);assert.equal(signed,0);});

test('policy BLOCKED success is classified separately from settlement',()=>{const e=evidence();e.after={...e.before};e.receipt.logs=[{address:vault,topics:[events.blocked,iid,'0x'+addressWord(owner)],data:'0x'+word(4),transactionHash:hash,blockHash:bh,logIndex:'0x0'}];assert.equal(classifyPayment(e).classification,'blocked');});
test('reverted receipt requires unchanged financial state',()=>{const e=evidence();e.after={...e.before};e.receipt={status:'0x0',logs:[]};assert.equal(classifyPayment(e).classification,'reverted');e.after={...e.after,vault:'19'};assert.equal(classifyPayment(e).classification,'unknown');});
test('waiting approval alone cannot omit an actual chain-time deadline',()=>assert.throws(()=>validateCampaign([{...campaign[0],scenario:'S10'}],{waitingApproved:true}),/deadline|differs/));

test('durable deployment evidence refuses a second reservation and excludes secrets',async()=>{
 const {withDeploymentEvidence}=await import('../review/evidence-store.mjs');const {mkdirSync}=await import('node:fs');mkdirSync(join(TESTROOT,'deployment-evidence-tests'),{recursive:true});const dir=mkdtempSync(join(TESTROOT,'deployment-evidence-tests/run-'));
 const update={status:'reserved_before_sign',commit,bytecodeHash:hash,unsigned:{chainId:44005,type:0,from:owner,to:null,value:'0',nonce:'7',gas:'1000000',gasPrice:'1',data:'0x6000'}};
 await withDeploymentEvidence(dir,async persist=>{await assert.rejects(persist({...update,raw:'secret'}),/excluded/);await persist(update);});
 await assert.rejects(withDeploymentEvidence(dir,persist=>persist(update)),/EEXIST|unresolved|unbroadcast proof/);
});

for(const model of ['A','B'])test('baseline '+model+' requires its own matching settlement event',()=>{const e=evidence();e.model=model;e.before.invoice=null;e.after.invoice=null;e.receipt.logs[1]={...e.receipt.logs[1],topics:[events.baseSettled,'0x'+addressWord(owner),'0x'+addressWord(recipient)],data:'0x'+word(10)};assert.equal(classifyPayment(e).classification,'settled');e.receipt.logs[1].data='0x'+word(11);assert.equal(classifyPayment(e).classification,'unknown');});
