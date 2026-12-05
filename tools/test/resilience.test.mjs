import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { approvedRpc, keccak, addressWord, word } from '../review/core.mjs';
import { GasLedger, GAS_CAP } from '../review/gas-ledger.mjs';
import { tierGasPreflight } from '../review/tier-gas.mjs';
import { buildTierPlan, writeTierPlan, tierConfirmation, executeTier, assertTierUnsigned } from '../review/tier.mjs';
import { reconcileTransaction, reconcileDeployment } from '../review/tier-reconcile.mjs';
import { recoveryError } from '../review/tier-state.mjs';
import { LocalCoordinator } from '../../runner/journal.mjs';
import { forbiddenTransportPath } from '../review/viem-utilities.mjs';
const fresh=()=>mkdtempSync(join(tmpdir(),'safepay-resilience-'));
const owner='0x'+'11'.repeat(20),agent='0x'+'22'.repeat(20),vault='0x'+'33'.repeat(20),hash='0x'+'44'.repeat(32),blockHash='0x'+'55'.repeat(32),commit='15e501c4037a14f79ce2fe093e960a88541bcde8';
const addresses={vendorOriginal:'0x'+'66'.repeat(20),vendorNew:'0x'+'77'.repeat(20),attacker:'0x'+'88'.repeat(20)};
const build=()=>({creationBytecode:'0x6000',runtime:'0x6001',runtimeHash:keccak('0x6001'),executionGas:'100000',compilerSha256:'MOCK_ONLY'});
const response=(request,value='0xabe5')=>({ok:true,status:200,json:async()=>({jsonrpc:'2.0',id:JSON.parse(request.body).id,result:value})});
test('F-027 read RPC retries transient failure at most three times',async()=>{let calls=0;const rpc=approvedRpc({publicRpcApproved:true,retryPolicy:{timeoutMs:50,deadlineMs:200,backoffMs:1},fetchImpl:async(u,r)=>{if(++calls<3)throw Error('timeout');return response(r);}});assert.equal(await rpc('eth_chainId'),'0xabe5');assert.equal(calls,3);});
test('F-027 hung read has per-attempt and overall deadline',async()=>{let calls=0;const rpc=approvedRpc({publicRpcApproved:true,retryPolicy:{timeoutMs:5,deadlineMs:16,backoffMs:1},fetchImpl:()=>{calls++;return new Promise(()=>{});}});await assert.rejects(rpc('eth_chainId'),/bounded|deadline/);assert.ok(calls<=3&&calls>=1);});
test('F-027 broadcast never retries even on timeout',async()=>{let calls=0;const rpc=approvedRpc({publicRpcApproved:true,broadcastApproved:true,retryPolicy:{timeoutMs:5,deadlineMs:30,backoffMs:0},fetchImpl:()=>{calls++;return new Promise(()=>{});}});await assert.rejects(rpc('eth_sendRawTransaction',['0x']),/bounded/);assert.equal(calls,1);});
test('F-027 simulation revert is not a transient retry',async()=>{let calls=0;const rpc=approvedRpc({publicRpcApproved:true,fetchImpl:async(u,r)=>{calls++;return {ok:true,status:200,json:async()=>({jsonrpc:'2.0',id:JSON.parse(r.body).id,error:{code:-32000,message:'execution reverted'}})};}});await assert.rejects(rpc('eth_estimateGas'),/bounded/);assert.equal(calls,1);});
test('F-027 ledger binds costs within reserved ceilings without double count',async()=>{const ledger=new GasLedger(fresh());await ledger.reserveMany({'ceiling/a':'1000','ceiling/b':'2000'});await ledger.bindCeiling('ceiling/a','44005/from/1',500n);assert.equal((await ledger.snapshot()).totalReserved,'3000');await assert.rejects(ledger.bindCeiling('ceiling/a','44005/from/2',500n),/another/);await assert.rejects(ledger.bindCeiling('ceiling/b','44005/from/3',2001n),/exceeds/);});
function fixture(){
 const root=fresh(),file=join(fresh(),'plan.json'),plan=buildTierPlan({owner,agent,addresses,stateDirectory:root,build,revision:()=>commit}),planHash=writeTierPlan(file,plan);
 const world={records:new Map(),counts:new Map(),permits:new Set(),nonces:new Map(),fault:null,pending:false,verified:false,deployments:0,reconciles:0};
 const rpc=async(method,params=[])=>{
  if(method==='eth_gasPrice')return '0x1';
  if(method==='eth_getTransactionCount'){
   if(world.fault==='after_deploy'&&world.deployments===1||world.fault==='before_payment'&&world.verified){world.fault=null;throw Error('RPC timeout mid-tier');}
   return '0x'+(world.nonces.get(params[0])??0).toString(16);
  }
  return {number:'0x10',timestamp:'0x65',hash:blockHash};
 };
 const factory=ctx=>{
  let index;
  const invoke=async(id,argument,output)=>{
   world.counts.set(id,(world.counts.get(id)??0)+1);
   if(world.fault==='no_broadcast'){world.fault=null;throw Error('Before durable broadcast');}
   const tx={chainId:44005,type:0,from:argument.from,to:argument.to,data:argument.data,value:'0',nonce:String(world.nonces.get(argument.from)??0),gas:'100000',gasPrice:'1'};
   assert.equal(world.permits.has(ctx.permit),false);world.permits.add(ctx.permit);assert.equal(assertTierUnsigned(ctx.permit,tx),true);
   await ctx.gasLedger.reserve(`44005/${tx.from}/${tx.nonce}`,100000n);world.nonces.set(tx.from,Number(tx.nonce)+1);
   world.records.set(id,output);
   if(world.fault==='during_setup'&&id.includes('/setup/')){world.fault=null;throw Error('RPC timeout after broadcast');}
   if(world.pending&&id.endsWith('/deploy'))throw Error('Pending broadcast');return output;
  };
  return {
   async deploy(p){index=ctx.plan.jobs.findIndex(j=>!world.records.has(j.key+'/deploy'));const key=ctx.plan.jobs[index].key;world.deployments++;return invoke(key+'/deploy',{from:owner,to:null,data:p.data},{address:'0x'+(1000+index).toString(16).padStart(40,'0'),timeOrigin:'100',transactionHash:hash});},
   bind(entry,i){index=i;},
   async setup(a){return invoke(ctx.plan.jobs[index].key+'/setup/'+a.id,a,{kind:'mock_setup',transactionHash:hash});},
   async verify(e){world.verified=true;const result={verified:true,block:'0x10',blockHash,specHash:ctx.plan.specHash};world.records.set(e.key+'/verify',result);return result;},
   async payment(intent){return invoke(ctx.plan.jobs[index].key+'/payment/'+intent.id,intent,{kind:'mock_payment',hash,results:null});},
   async reconcile(kind,a,step,i){world.reconciles++;index=i;const key=ctx.plan.jobs[i].key,lookup=kind==='deploy'?key+'/deploy':kind==='verify'?key+'/verify':key+'/'+kind+'/'+a.id;if(world.pending&&kind==='deploy')throw recoveryError('RECOVERY_PENDING');if(!world.records.has(lookup))throw recoveryError('RECOVERY_REFUSED_RESEND');return world.records.get(lookup);}
  };
 };
 const options={planFile:file,directory:root,typedConfirmation:tierConfirmation(plan,planHash),scopeApproved:true,publicRpcApproved:true,broadcastApproved:true,signingApproved:true,rpc,build,revision:()=>commit,head:()=>commit,driverFactory:factory};
 return {root,file,plan,planHash,world,options,run:join(root,`Tier1A-${planHash}`),checkpoint(){return JSON.parse(readFileSync(join(this.run,'checkpoint.json')));}};
}
for(const fault of ['after_deploy','before_payment','during_setup'])test('F-027 resume reconciles without resend: '+fault,async()=>{const f=fixture();f.world.fault=fault;await assert.rejects(executeTier(f.options),/stopped/);const first=f.checkpoint();assert.equal(first.status,'failed');assert.equal(first.fixtures[0].failures.length,1);const out=await executeTier({...f.options,resume:true});assert.equal(out.fixtures.length,18);assert.equal(f.world.deployments,18);assert.ok(f.world.reconciles>0);assert.equal([...f.world.counts.values()].every(n=>n===1),true);assert.ok(out.fixtures[0].failures.length>=1);});
test('F-027 pending broadcast stays pending/manual, then resumes once confirmed without another deploy',async()=>{const f=fixture();f.world.pending=true;await assert.rejects(executeTier(f.options),/stopped/);await assert.rejects(executeTier({...f.options,resume:true}),/stopped/);assert.equal(f.world.deployments,1);assert.equal(f.checkpoint().fixtures[0].failures.length,2);f.world.pending=false;await executeTier({...f.options,resume:true});assert.equal(f.world.deployments,18);assert.equal([...f.world.counts.values()].every(n=>n===1),true);});
test('F-027 uncertain unbroadcast step refuses automatic resend',async()=>{const f=fixture();f.world.fault='no_broadcast';await assert.rejects(executeTier(f.options),/stopped/);await assert.rejects(executeTier({...f.options,resume:true}),/stopped/);assert.equal(f.world.deployments,1);assert.equal(f.world.counts.get('S01/A/deploy'),1);});
test('F-027 resume loads and rechecks completed fixtures and immutable evidence',async()=>{const f=fixture();await executeTier(f.options);const count=f.world.deployments;await executeTier({...f.options,resume:true});assert.equal(f.world.deployments,count);writeFileSync(join(f.run,'fixture-0-complete.json'),'{}');await assert.rejects(executeTier({...f.options,resume:true}),/stopped/);assert.equal(f.world.deployments,count);});
test('F-027 resume refuses changed commit, plan hash or run identity',async()=>{const f=fixture();f.world.fault='after_deploy';await assert.rejects(executeTier(f.options));await assert.rejects(executeTier({...f.options,resume:true,revision:()=> '0'.repeat(40)}),/revision/);const checkpoint=f.checkpoint();checkpoint.runDirectory=fresh();writeFileSync(join(f.run,'checkpoint.json'),JSON.stringify(checkpoint));await assert.rejects(executeTier({...f.options,resume:true}),/IDENTITY/);writeFileSync(f.file,readFileSync(f.file,'utf8')+'\n');await assert.rejects(executeTier({...f.options,resume:true}),/confirmation/);assert.equal(f.world.deployments,1);});
test('F-027 worst-case tier ceiling refusal occurs before first deployment',async()=>{const f=fixture();f.options.rpc=async m=>m==='eth_gasPrice'?'0xffffffffffff':({timestamp:'101'});await assert.rejects(executeTier(f.options),/stopped/);assert.equal(f.world.deployments,0);assert.equal(f.checkpoint().fixtures[0].status,'failed');assert.equal(f.checkpoint().fixtures.slice(1).every(x=>x.status==='not_started'),true);});
test('F-027 preflight includes existing reservations and survives restart without double count',async()=>{const f=fixture(),ledger=new GasLedger(f.root),first=await tierGasPreflight(f.plan,f.planHash,ledger,f.options.rpc),next=await tierGasPreflight(f.plan,f.planHash,new GasLedger(f.root),f.options.rpc);assert.equal(first.cumulativeReserved,next.cumulativeReserved);await ledger.reserve('prior',GAS_CAP-BigInt(first.cumulativeReserved));await assert.rejects(tierGasPreflight(f.plan,f.planHash,new GasLedger(f.root),async()=> '0x2'),/exceeds/);});
test('F-027 journal read-only reconciliation never prepares or retries an unbroadcast intent',async()=>{let prepare=0,sends=0;const t={async chainId(){return 31337;},async pendingNonce(){return '0';},async latestNonce(){return '0';},async prepare(){prepare++;throw Error('failed preparation');},async broadcast(){sends++;}};const c=new LocalCoordinator(fresh(),t),intent={id:'demo',chainId:31337,from:owner,to:vault,data:'0x',value:'0'};await c.execute(intent);await assert.rejects(c.reconcile(intent),/no resend/);assert.equal(prepare,1);assert.equal(sends,0);});
function recoveryFixture({broadcast=true,pending=false}={}){
 const directory=fresh();mkdirSync(join(directory,'deployments'));const argument={owner,runtime:'0x6001'},descriptor={from:owner,to:null,data:'0x6000',value:'0'},step={nonce:'3',gasCeiling:'4000000',priceCeiling:'2',descriptor};
 writeFileSync(join(directory,'deployments',`44005-${owner}-3.json`),JSON.stringify({commit,broadcastAttempted:broadcast,hash,unsigned:{...descriptor,nonce:'3'}}));
 const calls=[],rpc=async(m,p=[])=>{calls.push(m);if(m==='eth_chainId')return '0xabe5';if(m==='eth_getTransactionByHash')return {hash,from:owner,to:null,input:'0x6000',value:'0x0',nonce:'0x3',type:'0x0',v:'0x157ed',gas:'0x186a0',gasPrice:'0x1'};if(m==='eth_getTransactionReceipt')return pending?null:{transactionHash:hash,status:'0x1',blockNumber:'0x10',blockHash,contractAddress:vault};if(m==='eth_getBlockByNumber')return {number:'0x10',hash:blockHash,timestamp:'0x64'};if(m==='eth_blockNumber')return '0x11';if(m==='eth_getCode')return '0x6001';if(m==='eth_call')return '0x'+addressWord(p[0].data.startsWith('0x8da5cb5b')?owner:'0x456569838f1d43009a91eba4263147afd7233483');throw Error('RPC write forbidden in recovery');};return {directory,index:0,kind:'deploy',argument,step,commit,rpc,calls};
}
test('F-027 production recovery helper is read-only and verifies a mined deployment',async()=>{const f=recoveryFixture();assert.equal((await reconcileDeployment(f)).address,vault);assert.equal(f.calls.includes('eth_sendRawTransaction'),false);});
test('F-027 production recovery refuses pending and unbroadcast records without writes',async()=>{const pending=recoveryFixture({pending:true});await assert.rejects(reconcileTransaction(pending),/PENDING/);const absent=recoveryFixture({broadcast:false});await assert.rejects(reconcileTransaction(absent),/UNBROADCAST|REFUSED_RESEND/);assert.equal(absent.calls.length,0);});
test('F-029 plan declares alias ownership unverified',()=>{const f=fixture();assert.match(f.plan.aliasesNotice,/owner-supplied/);assert.match(f.plan.aliasesNotice,/NOT validated/);});
test('F-028 forbidden module detector covers ws/isows and HTTP/WebSocket transports',()=>{for(const p of ['/node_modules/ws/index.js','/node_modules/isows/index.js','/viem/_cjs/clients/transports/http.js','/viem/_cjs/clients/transports/webSocket.js'])assert.equal(forbiddenTransportPath(p),true);assert.equal(forbiddenTransportPath('/viem/_cjs/accounts/index.js'),false);});
test('F-027 malformed persisted ceiling bindings fail closed',async()=>{const directory=fresh(),path=join(directory,'gas-ledger-44005.json');writeFileSync(path,JSON.stringify({chainId:44005,cap:GAS_CAP.toString(),entries:{ceiling:'1000'},bindings:[]}));await assert.rejects(new GasLedger(directory).snapshot(),/bindings/);writeFileSync(path,JSON.stringify({chainId:44005,cap:GAS_CAP.toString(),entries:{ceiling:'1000'},bindings:{first:'ceiling',second:'ceiling'}}));await assert.rejects(new GasLedger(directory).snapshot(),/binding/);});
