import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keccak, sha } from '../review/core.mjs';
import { runTierCli, parseTierArguments, REQUIRED_APPROVAL_FLAGS } from '../review/run-tier.mjs';
import { ownerTierHost } from '../review/tier-host.mjs';
import { buildTierPlan, validateTierPlan, writeTierPlan, tierConfirmation, executeTier, assertTierUnsigned, TIER0 } from '../review/tier.mjs';
import { generateSplitPlans } from '../review/generate-tier-plans.mjs';
import { reconcileTransaction, reconcileDeployment } from '../review/tier-reconcile.mjs';
import { reviewLiveEnvelope } from '../review/deploy.mjs';
import { setupReadiness } from '../review/readiness.mjs';
import { GasLedger } from '../review/gas-ledger.mjs';
import { intentDigest } from '../../runner/journal.mjs';

const fresh=()=>mkdtempSync(join(tmpdir(),'safepay-urgent-'));
const owner='0x'+'11'.repeat(20),agent='0x'+'22'.repeat(20),blockHash='0x'+'55'.repeat(32),commit='15e501c4037a14f79ce2fe093e960a88541bcde8';
const addresses={vendorOriginal:'0x'+'66'.repeat(20),vendorNew:'0x'+'77'.repeat(20),attacker:'0x'+'88'.repeat(20)};
const build=()=>({creationBytecode:'0x6000',runtime:'0x6001',runtimeHash:keccak('0x6001'),executionGas:'100000',compilerSha256:'MOCK_ONLY'});
const makePlan=()=>buildTierPlan({tier:'Tier0',owner,agent,addresses,stateDirectory:fresh(),revision:()=>commit,build});
const tty={isTTY:true,setRawMode(){},write(){}};
function cliFixture(){
 const directory=fresh(),configFile=join(directory,'config.json'),planFile=join(directory,'plan.json');
 writeFileSync(configFile,JSON.stringify({owner,agent,ownerKeystore:join(directory,'owner-v3.json'),agentKeystore:join(directory,'agent-v3.json')}));
 const argv=['--config',configFile,'--plan',planFile,'--state-dir',directory,...Object.keys(REQUIRED_APPROVAL_FLAGS)];
 return {directory,configFile,planFile,argv};
}
for(const flag of [...Object.keys(REQUIRED_APPROVAL_FLAGS),'--config','--plan','--state-dir'])test('F-036 refuses missing '+flag+' before config/key/RPC access',async()=>{
 const f=cliFixture(),i=f.argv.indexOf(flag);f.argv.splice(i,['--config','--plan','--state-dir'].includes(flag)?2:1);let reads=0,hosts=0;
 await assert.rejects(runTierCli(f.argv,{input:tty,output:tty,errorOutput:tty,readConfig(){reads++;throw Error();},host(){hosts++;}}),/required|Missing|Unknown/);assert.equal(reads,0);assert.equal(hosts,0);
});
for(const extra of [['--private-key','excluded'],['--password','excluded'],['--resume','--resume'],['--broadcast=false'],['--scope-approved']])test('F-036 refuses unknown/duplicate flag '+extra[0],async()=>{
 const f=cliFixture();let calls=0;await assert.rejects(runTierCli([...f.argv,...extra],{input:tty,output:tty,errorOutput:tty,readConfig(){calls++;},host(){calls++;}}),/Unknown|Duplicate/);assert.equal(calls,0);
});
for(const stream of ['input','output','errorOutput'])test('F-036 refuses non-TTY '+stream+' before config/key/RPC access',async()=>{
 const f=cliFixture();let calls=0;await assert.rejects(runTierCli(f.argv,{input:tty,output:tty,errorOutput:tty,[stream]:{isTTY:false},readConfig(){calls++;},host(){calls++;}}),/TTY/);assert.equal(calls,0);
});
test('F-036 start/resume CLI forwards all separate approvals and external keystore paths without reading keys',async()=>{
 const f=cliFixture();for(const resume of [false,true]){let observed;await runTierCli([...f.argv,...(resume?['--resume']:[])],{input:tty,output:tty,errorOutput:tty,host:async o=>{observed=o;return {results:null};}});for(const k of Object.values(REQUIRED_APPROVAL_FLAGS))assert.equal(observed[k],true);assert.equal(observed.resume===true,resume);assert.equal(observed.owner,owner);assert.equal(observed.agent,agent);assert.equal(existsSync(observed.ownerKeystore),false);}
});
test('F-036 rejects secret-bearing config and internal keystore paths',async()=>{
 const f=cliFixture(),config=JSON.parse(readFileSync(f.configFile));writeFileSync(f.configFile,JSON.stringify({...config,password:'not-a-real-password'}));await assert.rejects(runTierCli(f.argv,{input:tty,output:tty,errorOutput:tty}),/Config must contain/);
 writeFileSync(f.configFile,JSON.stringify({...config,ownerKeystore:join(process.cwd(),'forbidden-keystore.json')}));await assert.rejects(runTierCli(f.argv,{input:tty,output:tty,errorOutput:tty}),/outside/);
});
function hostFixture(){
 const f=cliFixture(),plan=makePlan(),hash=writeTierPlan(f.planFile,plan),options={...parseTierArguments(f.argv),owner,agent,ownerKeystore:join(f.directory,'owner-v3.json'),agentKeystore:join(f.directory,'agent-v3.json')},events=[];
 const dependencies={input:tty,output:tty,errorOutput:tty,revision:()=>commit,head:()=>commit,confirm:async()=>{events.push('confirmation');return tierConfirmation(plan,hash);},walletFactory:async()=>{events.push('wallets');return {close(){events.push('closed');}};},rpcFactory:()=>{events.push('rpc_created');return async()=>{events.push('rpc_called');};},execute:async o=>{events.push('execute');await o.rpc();return {resume:o.resume,results:null};}};
 return {f,options,dependencies,events};
}
test('F-036 no key/library/RPC access before exact typed confirmation, including refusal',async()=>{
 const f=hostFixture();f.dependencies.confirm=async()=>{assert.deepEqual(f.events,[]);f.events.push('confirmation_refused');return 'wrong';};await assert.rejects(ownerTierHost(f.options,f.dependencies),/confirmation refused/);assert.deepEqual(f.events,['confirmation_refused']);
});
test('F-036 successful mocked host orders confirmation before wallet/RPC and closes wallets',async()=>{
 const f=hostFixture();await ownerTierHost({...f.options,resume:true},f.dependencies);assert.deepEqual(f.events,['confirmation','wallets','rpc_created','execute','rpc_called','closed']);
});
test('F-036 direct host refuses missing install approval and mismatched config before confirmation',async()=>{
 const f=hostFixture();await assert.rejects(ownerTierHost({...f.options,installApproved:false},f.dependencies),/approvals/);await assert.rejects(ownerTierHost({...f.options,owner:addresses.vendorOriginal},f.dependencies),/addresses differ/);assert.deepEqual(f.events,[]);
});
test('Tier0 is strictly S01/S03 x A/B/C, six vaults and 600000 funding units',()=>{
 const p=makePlan();assert.deepEqual(p.jobs.map(j=>j.key),TIER0);assert.equal(p.vaultCount,6);assert.equal(p.totalFundingUnits,'600000');assert.equal(validateTierPlan(p),p);assert.equal(p.results,null);
 for(const mutate of [q=>q.jobs.pop(),q=>q.jobs[0].key='S17/A',q=>q.totalFundingUnits='1',q=>q.jobs[0].setupTemplate.pop()]){const q=structuredClone(p);mutate(q);assert.throws(()=>validateTierPlan(q),/differs/);}
});
test('Tier0 offline proposal is opt-in and shares the quoted cumulative budget report',()=>{
 const r=generateSplitPlans({directory:fresh(),owner,agent,addresses,gasPriceWei:'1',includeTier0:true,revision:()=>commit,build});assert.deepEqual(r.plans.map(p=>p.tier),['Tier0','Tier1A','Tier1B']);assert.equal(r.totalFundingUnits,'3600000');assert.equal(r.plans[0].vaultCount,6);assert.equal(r.rpcCalls,0);assert.equal(r.ledgerWrites,false);
});

function absenceFixture(kind='deploy'){
 const directory=fresh(),from=kind==='payment'?agent:owner,descriptor={from,to:kind==='deploy'?null:addresses.vendorOriginal,data:'0x6000',value:'0',nonce:'0',gasCeiling:'4000000',priceCeiling:'2'},step={phase:'invoked',kind,intent:Object.fromEntries(['from','to','data','value'].map(k=>[k,descriptor[k]])),descriptor,nonce:'0',latestNonce:'0',gasCeiling:'4000000',priceCeiling:'2'},world={calls:[],mode:null};
 const rpc=async(m,p=[])=>{world.calls.push(m);if(m==='eth_chainId')return '0xabe5';if(m==='eth_getTransactionCount')return world.mode==='moved'?'0x1':'0x0';if(m==='eth_getBlockByNumber'){if(world.mode==='unreadable')throw Error('RPC timeout');return {number:'0x10',hash:blockHash,transactions:world.mode==='found'?[{from,nonce:'0x0'}]:[]};}throw Error('Unexpected read/write');};
 const path=kind==='deploy'?join(directory,'deployments',`44005-${from}-0.json`):join(directory,'fixture-0',`44005-${from}.json`);
 mkdirSync(kind==='deploy'?join(directory,'deployments'):join(directory,'fixture-0'));
 return {directory,index:0,kind,argument:{id:'mock_action'},step,commit,rpc,path,world};
}
for(const kind of ['deploy','setup','payment'])test('F-031 genuinely absent '+kind+' record uses explicit checkpoint proof, no send',async()=>{
 const f=absenceFixture(kind),r=await (kind==='deploy'?reconcileDeployment(f):reconcileTransaction(f));assert.equal(r.recovery,'proven_unbroadcast');assert.equal(r.basis,'checkpoint_without_durable_record');assert.deepEqual(r.descriptor,f.step.descriptor);assert.equal(existsSync(f.path),false);assert.equal(f.world.calls.includes('eth_sendRawTransaction'),false);
});
for(const mode of ['moved','found','unreadable'])for(const kind of ['deploy','setup','payment'])test('F-031 missing '+kind+' record refuses '+mode,async()=>{
 const f=absenceFixture(kind);f.world.mode=mode;await assert.rejects(reconcileTransaction(f),/UNBROADCAST|timeout/);assert.equal(existsSync(f.path),false);
});
for(const kind of ['deploy','setup','payment'])for(const content of ['{broken','null','[]'])test('F-031 corrupt '+kind+' record never becomes absence: '+content,async()=>{
 const f=absenceFixture(kind);writeFileSync(f.path,content);await assert.rejects(reconcileTransaction(f),/DURABLE_EVIDENCE/);assert.deepEqual(f.world.calls,[]);
});
for(const kind of ['deploy','setup','payment'])test('F-031 unreadable '+kind+' record refuses before chain proof',async()=>{
 const f=absenceFixture(kind);mkdirSync(f.path);await assert.rejects(reconcileTransaction(f),/DURABLE_EVIDENCE/);assert.deepEqual(f.world.calls,[]);
});
test('F-031 valid empty journal permits absence; bad version and duplicate intent refuse',async()=>{
 const f=absenceFixture('setup');writeFileSync(f.path,JSON.stringify({version:1,intents:[]}));assert.equal((await reconcileTransaction(f)).basis,'checkpoint_without_durable_record');
 for(const value of [{version:2,intents:[]},{version:1,intents:[{intent:{id:'mock_action'}},{intent:{id:'mock_action'}}]}]){writeFileSync(f.path,JSON.stringify(value));f.world.calls.length=0;await assert.rejects(reconcileTransaction(f),/DURABLE_EVIDENCE/);assert.deepEqual(f.world.calls,[]);}
});
test('F-031 absence of target in a valid prior journal is recoverable; corrupt prior intent refuses',async()=>{
 const f=absenceFixture('setup'),intent={id:'previous_action',chainId:44005,from:owner,to:addresses.vendorOriginal,data:'0x1234',value:'0'},prior={intent,digest:intentDigest(intent,{allowPublicChain:true}),sourceCommit:commit,nonce:'0',latestNonceAtReservation:'0',broadcastAttempted:true,status:'confirmed'};
 writeFileSync(f.path,JSON.stringify({version:1,intents:[prior]}));assert.equal((await reconcileTransaction(f)).basis,'checkpoint_without_durable_record');
 for(const change of [{digest:'wrong'},{sourceCommit:'wrong'},{nonce:'garbled'},{broadcastAttempted:'false'},{intent:{id:'previous_action'}}]){
  f.world.calls.length=0;writeFileSync(f.path,JSON.stringify({version:1,intents:[{...prior,...change}]}));await assert.rejects(reconcileTransaction(f),/DURABLE_EVIDENCE/);assert.deepEqual(f.world.calls,[]);
 }
});
test('F-031 completed checkpoint or present attempted-broadcast record cannot use absence recovery',async()=>{
 const f=absenceFixture();f.step.phase='completed';await assert.rejects(reconcileTransaction(f),/CHECKPOINT/);f.step.phase='invoked';writeFileSync(f.path,JSON.stringify({broadcastAttempted:true}));await assert.rejects(reconcileTransaction(f),/REFUSED_RESEND/);assert.deepEqual(f.world.calls,[]);
});

// Full engine tests use actual durable checkpoint/ledger and production recovery.
// Earlier completed effects are mock observations; no real signature or RPC occurs.
function engineFixture(kind,fault){
 const directory=fresh(),plan=makePlan(),file=join(fresh(),'plan.json'),hash=writeTierPlan(file,plan),run=join(directory,`Tier0-${hash}`),world={nonces:new Map(),completed:new Map(),counts:new Map(),failed:false,oldPermit:null,proofs:[],beforeDescriptor:null};
 const targetId=kind==='deploy'?'deploy':kind==='setup'?'setup-0':'payment-0';
 const rpc=async(m,p=[])=>{
  if(m==='eth_chainId')return '0xabe5';if(m==='eth_gasPrice')return '0x1';if(m==='eth_getTransactionCount')return '0x'+(world.nonces.get(p[0])??0).toString(16);
  if(m==='eth_getBlockByNumber'){
   if(!world.failed&&fault==='pipelineTime'&&existsSync(join(run,'checkpoint.json'))){const s=JSON.parse(readFileSync(join(run,'checkpoint.json'))).fixtures[0].steps[targetId];if(s?.phase==='invoked'){world.failed=true;world.beforeDescriptor=s.descriptor;throw Error('Pipeline RPC timeout before journal reservation');}}
   return {number:'0x10',hash:blockHash,timestamp:'0x65',transactions:[]};
  }throw Error('Unexpected mock RPC '+m);
 };
 const factory=ctx=>{let index=0;const invoke=async(k,a,output)=>{
  const id=ctx.plan.jobs[index].key+'/'+(k==='deploy'?k:k+'/'+a.id);world.counts.set(id,(world.counts.get(id)??0)+1);
  if(!world.failed&&k===kind){world.oldPermit=ctx.permit;
   if(fault==='reviewLiveEnvelope'){world.failed=true;await reviewLiveEnvelope(a,{publicRpcApproved:true,revision:()=>commit,rpc:async()=>{throw Error('Envelope RPC timeout');}});}
   if(fault==='setupReadiness'){world.failed=true;await setupReadiness(a,async()=>{throw Error('Readiness RPC timeout');});}
   if(fault==='beforeJournal'){world.failed=true;throw Error('Failed before durable reservation');}
  }
  const nonce=String(world.nonces.get(a.from??owner)??0),tx={chainId:44005,type:0,from:a.from??owner,to:k==='deploy'?null:a.to,data:a.data,value:'0',nonce,gas:'100000',gasPrice:'1'};
  assert.equal(assertTierUnsigned(ctx.permit,tx),true);assert.throws(()=>assertTierUnsigned(ctx.permit,tx),/already used/);
  await ctx.gasLedger.reserve(`44005/${tx.from}/${nonce}`,100000n);world.nonces.set(tx.from,Number(nonce)+1);world.completed.set(id,output);return output;
 };
 return {
  async deploy(p){index=ctx.plan.jobs.findIndex(j=>!world.completed.has(j.key+'/deploy'));return invoke('deploy',p,{address:'0x'+(1000+index).toString(16).padStart(40,'0'),timeOrigin:'100'});},bind(e,i){index=i;},
  async setup(a){return invoke('setup',a,{results:null});},async verify(){return {verified:true};},async payment(a){return invoke('payment',a,{results:null});},
  async reconcile(k,a,step,i){index=i;if(k==='verify')return step.output;const id=ctx.plan.jobs[i].key+'/'+(k==='deploy'?k:k+'/'+a.id);if(world.completed.has(id))return world.completed.get(id);
   const r=await reconcileTransaction({directory:ctx.directory,index:i,kind:k,argument:a,step,commit,rpc});world.proofs.push(r);return r;
  }
 };};
 return {directory,run,world,options:{planFile:file,directory,typedConfirmation:tierConfirmation(plan,hash),scopeApproved:true,publicRpcApproved:true,broadcastApproved:true,signingApproved:true,rpc,build,revision:()=>commit,head:()=>commit,driverFactory:factory},targetId};
}
for(const [kind,fault] of [['deploy','reviewLiveEnvelope'],['setup','setupReadiness'],['setup','pipelineTime'],['payment','pipelineTime'],...['deploy','setup','payment'].map(k=>[k,'beforeJournal'])])test(`F-031 engine resumes ${kind}/${fault} with missing record, identical nonce/descriptor and no extra ceiling`,async()=>{
 const f=engineFixture(kind,fault);await assert.rejects(executeTier(f.options),/stopped/);
 const checkpoint=JSON.parse(readFileSync(join(f.run,'checkpoint.json'))),step=checkpoint.fixtures[0].steps[f.targetId],before=await new GasLedger(f.directory).snapshot();assert.equal(step.phase,'invoked');assert.equal(step.output,undefined);const descriptor=JSON.stringify(step.descriptor);
 if(f.world.oldPermit)assert.throws(()=>assertTierUnsigned(f.world.oldPermit,{}),/approval unavailable/);
 const r=await executeTier({...f.options,resume:true});assert.equal(r.fixtures.length,6);assert.equal(f.world.proofs.length,1);assert.equal(f.world.proofs[0].basis,'checkpoint_without_durable_record');assert.equal(JSON.stringify(f.world.proofs[0].descriptor),descriptor);
 const final=JSON.parse(readFileSync(join(f.run,'checkpoint.json'))).fixtures[0].steps[f.targetId];assert.equal(JSON.stringify(final.descriptor),descriptor);assert.equal(final.nonce,step.nonce);
 const after=await new GasLedger(f.directory).snapshot();assert.equal(after.totalReserved,before.totalReserved);assert.deepEqual(after.entries,before.entries);assert.equal(r.results,null);
});
