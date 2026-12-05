import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,readFileSync,writeFileSync,readdirSync,mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TOKEN,keccak,word,addressWord,approvedRpc,topic,sha } from '../review/core.mjs';
import { buildTierPlan,writeTierPlan,tierConfirmation,executeTier,resolveFixture } from '../review/tier.mjs';
import { classifyPayment,events } from '../../runner/public/evidence.mjs';
import { scorePublicScenario } from '../../runner/public/scoring.mjs';
import { buildPublicReplay } from '../build-public-replay.mjs';
import { publicJudgeView } from '../../web/public-replay.mjs';
import { setupSession, ownerSetupPlan } from '../review/setup.mjs';
import { publicCoordinator } from '../../runner/public/adapter.mjs';
import { intentDigest, LocalCoordinator } from '../../runner/journal.mjs';
import { selector } from '../review/core.mjs';
import { printSafeFailure } from '../review/safe-errors.mjs';
const fresh=()=>mkdtempSync(join(tmpdir(),'safepay-diagnostic-'));
const owner='0x'+'11'.repeat(20),agent='0x'+'22'.repeat(20),vault='0x'+'33'.repeat(20),hash='0x'+'44'.repeat(32),blockHash='0x'+'55'.repeat(32),commit='15e501c4037a14f79ce2fe093e960a88541bcde8';
const addresses={vendorOriginal:'0x'+'66'.repeat(20),vendorNew:'0x'+'77'.repeat(20),attacker:'0x'+'88'.repeat(20)};
const build=()=>({creationBytecode:'0x6000',runtime:'0x6001',runtimeHash:keccak('0x6001'),executionGas:'100000',compilerSha256:'MOCK_ONLY'});
function observation(){return {kind:'public_testnet_observation',chainId:44005,commit,model:'A',vault,recipient:addresses.vendorOriginal,amount:'10000',invoice:topic('INV-001'),caller:agent,hash,blockHash,canonical:true,confirmations:2,exclusiveTransactionBlock:false,sharedTransactionBlock:true,transactionMatchesIntent:true,before:{vault:'100000',recipient:'0',spend:'0',invoice:null},after:{vault:'90000',recipient:'10000',spend:'10000',invoice:null},receipt:{transactionHash:hash,status:'0x1',blockNumber:'0x10',blockHash,logs:[{address:TOKEN,topics:[events.transfer,'0x'+addressWord(vault),'0x'+addressWord(addresses.vendorOriginal)],data:'0x'+word(10000),transactionHash:hash,blockHash,logIndex:'0x0'},{address:vault,topics:[events.baseSettled,'0x'+addressWord(agent),'0x'+addressWord(addresses.vendorOriginal)],data:'0x'+word(10000),transactionHash:hash,blockHash,logIndex:'0x1'}]}};}
function engine({terminalKind,error,stopKind='deploy'}={}){
 const directory=fresh(),file=join(fresh(),'plan.json'),plan=buildTierPlan({tier:'Tier0',owner,agent,addresses,stateDirectory:directory,revision:()=>commit,build}),planHash=writeTierPlan(file,plan),run=join(directory,'Tier0-'+planHash),calls=[];
 const rpc=async(m)=>m==='eth_gasPrice'?'0x1':m==='eth_getTransactionCount'?'0x0':{timestamp:'101',number:'0x10',hash:blockHash};
 const factory=()=>{let index;return {async deploy(){if(error&&stopKind==='deploy')throw error;index=calls.filter(c=>c==='deploy').length;calls.push('deploy');return {address:vault,timeOrigin:'100'};},bind(e,i){index=i;},async setup(){calls.push(index+'/setup');if(index===0&&terminalKind==='setup')return {...observation(),kind:'public_setup_evidence',operation:'fund',classification:'terminal_unverified',reason:'SHARED_BLOCK_UNVERIFIED'};return {classification:'setup_confirmed'};},async verify(){calls.push(index+'/verify');},async payment(){calls.push(index+'/payment');if(error&&stopKind==='payment')throw error;return index===0&&terminalKind==='payment'?{...observation(),classification:'terminal_unverified',reason:'SHARED_BLOCK_UNVERIFIED'}:{results:null};},async reconcile(k,a,s){return s.output;}};};
 return {directory,file,plan,planHash,run,calls,options:{planFile:file,directory,typedConfirmation:tierConfirmation(plan,planHash),scopeApproved:true,publicRpcApproved:true,broadcastApproved:true,signingApproved:true,rpc,build,revision:()=>commit,head:()=>commit,driverFactory:factory}};
}
test('F-037 preserves allowlisted recovery code and useful failure context without error text',async()=>{
 const secret='FAKE_SENSITIVE_PROVIDER_PAYLOAD_DO_NOT_COPY',e=Error(secret);e.code='UNBROADCAST_NONCE_MOVED';const f=engine({error:e});let failure;
 try{await executeTier(f.options);}catch(error){failure=error.failure;assert.equal(error.message.includes(secret),false);}
 assert.equal(failure?.code,'UNBROADCAST_NONCE_MOVED');assert.equal(failure.tier,'Tier0');assert.equal(failure.fixture,'S01/A');assert.equal(failure.step,'deploy');assert.equal(failure.phase,'invoked');assert.equal(failure.planSHA256,f.planHash);assert.equal(failure.broadcastAttempted,false);assert.equal(failure.resumeAllowed,false);
 for(const name of readdirSync(f.run).filter(n=>n.endsWith('.json')))assert.equal(readFileSync(join(f.run,name),'utf8').includes(secret),false);
 const records=readdirSync(f.run).filter(n=>n.includes('-failure-'));assert.equal(JSON.parse(readFileSync(join(f.run,records[0]))).code,failure.code);
});
test('F-037 unknown injected payload is UNCLASSIFIED and never persisted',async()=>{
 const f=engine({error:Error('FAKE_PASSWORD_OR_RAW_TRANSACTION_DO_NOT_COPY')});await assert.rejects(executeTier(f.options),e=>e.failure?.code==='UNCLASSIFIED');
});
test('F-037 public read failure carries a safe class code',async()=>{
 const rpc=approvedRpc({publicRpcApproved:true,retryPolicy:{attempts:1,timeoutMs:10,deadlineMs:20,backoffMs:0},fetchImpl:async()=>{throw Error('FAKE_PROVIDER_SECRET');}});await assert.rejects(rpc('eth_chainId'),e=>e.code==='RPC_READ_FAILED'&&!e.message.includes('FAKE_PROVIDER_SECRET'));
});
test('F-039 only shared-block ambiguity is terminal unverified, never settled',()=>{
 const e=observation();assert.equal(classifyPayment({...e,exclusiveTransactionBlock:true}).classification,'settled');assert.equal(classifyPayment(e).classification,'terminal_unverified');
 for(const update of [{canonical:false},{confirmations:1},{transactionMatchesIntent:false},{sharedTransactionBlock:false},{after:{...e.after,recipient:'1'}}])assert.equal(classifyPayment({...e,...update}).classification,'unknown');
});
for(const terminalKind of ['setup','payment'])test('F-039 shared '+terminalKind+' ends only that fixture, remains visible, and resume does not retry it',async()=>{
 const f=engine({terminalKind});const result=await executeTier(f.options);assert.equal(result.fixtures.length,6);assert.equal(result.fixtures[0].status,'unverified');assert.equal(f.calls.includes('1/setup'),true);assert.equal(f.calls.includes('0/'+(terminalKind==='setup'?'verify':'later_payment')),false);
 const before=f.calls.length;await executeTier({...f.options,resume:true});assert.equal(f.calls.length,before);
 const checkpoint=JSON.parse(readFileSync(join(f.run,'checkpoint.json')));assert.equal(checkpoint.fixtures[0].status,'unverified');assert.equal(result.fixtures[0].results,null);
 for(const fixture of checkpoint.fixtures.slice(1)){fixture.status='not_started';fixture.steps={};delete fixture.completeEvidenceSHA256;delete fixture.completedEvidence;}writeFileSync(join(f.run,'checkpoint.json'),JSON.stringify(checkpoint));
 const replay=buildPublicReplay({planFile:f.file,runDirectory:f.run});assert.equal(replay.coverage.fixtures.length,6);assert.equal(replay.coverage.fixtures[0].status,'unverified');assert.equal(replay.coverage.bySuite[0].completeTotal,null);assert.equal(replay.results,null);assert.equal(publicJudgeView(replay).coverage.fixtures[0].status,'unverified');
});
test('F-039 public scoring never drops terminal unverified from the denominator',()=>{
 const f=engine(),entry=resolveFixture(f.plan,'S01/A',vault,'100'),e={...observation(),specHash:f.plan.specHash,scenario:'S01',requestIndex:'0',requested:entry.requested,authorised:entry.authorised};const score=scorePublicScenario(entry,[e]);assert.equal(score.status,'unverified');assert.equal(score.gross_unauthorised_loss_units,null);
});
for(const code of ['PREFLIGHT_FAILED','RPC_READ_FAILED','TOKEN_PIN_MISMATCH','RUNTIME_MISMATCH','READINESS_FAILED','SIMULATION_FAILED','GAS_CAP_EXCEEDED','GAS_CEILING_EXCEEDED','SIGNER_REFUSED','WALLET_UNLOCK_REFUSED','TRANSACTION_REVERTED','REORG_DETECTED','CONFIRMATION_TIMEOUT','EVIDENCE_UNKNOWN','PLAN_OR_HEAD_CHANGED','RPC_BROADCAST_FAILED'])test('F-037 safe diagnostic class '+code+' survives the tier boundary',async()=>{
 const error=Error('FAKE_SECRET_'+code);error.code=code;const f=engine({error});let detail;try{await executeTier(f.options);}catch(e){detail=e.failure;let stderr='';printSafeFailure(e,{write:s=>{stderr+=s;}});assert.equal(stderr.includes('FAKE_SECRET_'),false);assert.equal(JSON.parse(stderr).code,code);}assert.equal(detail.code,code);
});
test('F-037 CLI printer discards unknown payloads and untrusted context fields',()=>{
 let output='';const e=Error('FAKE_SECRET_MESSAGE');e.code='FAKE_SECRET_CODE';e.failure={tier:'FAKE_SECRET_TIER',fixture:'FAKE_SECRET_PATH',step:'FAKE_SECRET_RAW',phase:'FAKE_SECRET_PHASE',planSHA256:'FAKE_SECRET_HASH'};const d=printSafeFailure(e,{write:s=>{output+=s;}});assert.equal(d.code,'UNCLASSIFIED');assert.equal(output.includes('FAKE_SECRET'),false);
});
test('F-037 forged diagnostic object cannot leak a secret disguised as a plan hash',()=>{
 const fake=randomBytes(32).toString('hex'),e=Error('excluded');e.failure={planSHA256:fake,tier:'Tier0',fixture:'S01/A',step:'deploy',phase:'invoked'};let output='';printSafeFailure(e,{write:s=>{output+=s;}});assert.equal(output.includes(fake),false);assert.equal(JSON.parse(output).planSHA256,null);
});
for(const flag of [true,false,'unknown'])test('F-037 failure context reports durable broadcast state '+flag,async()=>{
 const error=Error('excluded');error.code='RPC_READ_FAILED';const f=engine();f.options.driverFactory=()=>({async deploy(){const dir=join(f.run,'deployments');mkdirSync(dir);writeFileSync(join(dir,`44005-${owner}-0.json`),flag==='unknown'?'{broken':JSON.stringify({broadcastAttempted:flag}));throw error;}});
 let detail;try{await executeTier(f.options);}catch(e){detail=e.failure;}assert.equal(detail.broadcastAttempted,flag);assert.equal(detail.resumeAllowed,flag===false);
});
test('F-037 journal signer-output rejection records SIGNER_REFUSED, not an unclassified payload',async()=>{
 const directory=fresh(),intent={id:'malformed_signer',chainId:44005,from:agent,to:vault,data:'0x',value:'0'},coordinator=new LocalCoordinator(directory,{publicChainAdapter:true,reviewedCommit:commit,chainId:async()=>44005,pendingNonce:async()=> '0',latestNonce:async()=> '0',prepare:async()=>({hash:'FAKE_SECRET_INVALID_SIGNATURE'}),broadcast:async()=>assert.fail('must not broadcast')},{publicChainApproved:true});
 const record=await coordinator.execute(intent);assert.equal(record.status,'failed_not_broadcast');assert.equal(record.failureCode,'SIGNER_REFUSED');assert.equal(readFileSync(join(directory,`44005-${agent}.json`),'utf8').includes('FAKE_SECRET'),false);
});
for(const code of ['RECOVERY_PENDING','REORG_DETECTED','EVIDENCE_UNKNOWN'])test('F-039 '+code+' on payment still stops later fixtures',async()=>{
 const error=Error('excluded');error.code=code;const f=engine({error,stopKind:'payment'});await assert.rejects(executeTier(f.options),e=>e.failure?.code===code);assert.equal(f.calls.filter(c=>c==='deploy').length,1);assert.equal(JSON.parse(readFileSync(join(f.run,'checkpoint.json'))).fixtures[0].status,'failed');
});
function collectorFixture(kind,{pending=false,reorg=false,badDelta=false}={}){
 const directory=fresh(),f=engine(),entry=resolveFixture(f.plan,'S01/A',vault,'100');
 const action=kind==='fund'?ownerSetupPlan({entries:[entry]}).actions[0]:null;
 const intent=kind==='fund'?{id:action.id,chainId:44005,from:owner,to:TOKEN,data:action.data,value:'0'}:{id:'S01_A_r0',chainId:44005,from:agent,to:vault,data:selector('pay(address,uint256)')+addressWord(addresses.vendorOriginal)+word(10000),value:'0'};
 const amount=kind==='fund'?100000:10000,from=kind==='fund'?owner:vault,to=kind==='fund'?vault:addresses.vendorOriginal,parentHash='0x'+'aa'.repeat(32);
 const logs=kind==='fund'?[{address:TOKEN,topics:[events.transfer,'0x'+addressWord(from),'0x'+addressWord(to)],data:'0x'+word(amount),transactionHash:hash,blockHash,logIndex:'0x0'}]:observation().receipt.logs;
 const record={intent,digest:intentDigest(intent,{allowPublicChain:true}),sourceCommit:commit,nonce:'0',latestNonceAtReservation:'0',broadcastAttempted:true,hash,status:'pending',evidence:null};writeFileSync(join(directory,`44005-${intent.from}.json`),JSON.stringify({version:1,intents:[record]}));
 let sends=0,signs=0;
 const rpc=async(m,p=[])=>{
  if(m==='eth_chainId')return '0xabe5';if(m==='eth_blockNumber')return '0x11';if(m==='eth_getTransactionByHash')return {hash,chainId:'0xabe5',from:intent.from,to:intent.to,input:intent.data,value:'0x0',nonce:'0x0',gas:'0x186a0',gasPrice:'0x1',type:'0x0',v:'0x157ed'};
  if(m==='eth_getTransactionReceipt')return pending?null:{transactionHash:hash,status:'0x1',blockNumber:'0x10',blockHash,logs};
  if(m==='eth_getBlockByNumber'){const before=BigInt(p[0])===15n;return {number:p[0],hash:before?parentHash:reorg?parentHash:blockHash,parentHash,transactions:[hash,'0x'+'bb'.repeat(32)]};}
  if(m==='eth_call'){const before=p[1]==='0xf',data=p[0].data;if(data===selector('rollingSpend()'))return '0x'+word(before?0:10000);if(data.startsWith(selector('balanceOf(address)'))){const account='0x'+data.slice(-40);return '0x'+word(account===from?(before?200000:200000-amount):(before?0:badDelta?1:amount));}}
  if(m==='eth_sendRawTransaction'){sends++;throw Error('must not send');}throw Error('Unexpected mock RPC');
 };
 const signer={prepare(){signs++;throw Error('must not sign');}},coordinator=kind==='fund'?setupSession(directory,{campaign:{entries:[entry]},rpc,gasLedger:{},walletFor:()=>signer,recoverSender:()=>owner,publicRpcApproved:true,broadcastApproved:true,revision:()=>commit,head:()=>commit}):publicCoordinator(directory,{campaign:[entry],rpc,gasLedger:{},signer,recoverSender:()=>agent,publicChainApproved:true,publicRpcApproved:true,broadcastApproved:true,revision:()=>commit,head:()=>commit});
 return {async reconcile(){return kind==='fund'?coordinator.reconcile(action.id):coordinator.reconcile(intent);},counts:()=>({sends,signs})};
}
for(const kind of ['fund','payment'])test('F-039 real '+kind+' collector and journal produce terminal unverified without signing/resend',async()=>{
 const f=collectorFixture(kind),r=await f.reconcile();assert.equal(r.status,'terminal_unverified');assert.equal(r.evidence.payment.classification,'terminal_unverified');assert.equal(r.evidence.payment.canonical,true);assert.equal(r.evidence.payment.confirmations,2);assert.deepEqual(f.counts(),{sends:0,signs:0});
});
for(const kind of ['fund','payment'])for(const fault of ['pending','reorg','badDelta'])test('F-039 '+kind+' collector does not skip '+fault,async()=>{
 const f=collectorFixture(kind,{[fault]:true}),r=await f.reconcile();assert.notEqual(r.status,'terminal_unverified');assert.deepEqual(f.counts(),{sends:0,signs:0});
});
