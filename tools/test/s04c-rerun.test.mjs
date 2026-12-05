// Synthetic evidence only. No real ledger, RPC, signing or keystore access.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { keccak, sha } from '../review/core.mjs';
import { buildTierPlan, writeTierPlan, validateTierPlan, tierConfirmation, executeTier, assertTierUnsigned, readS04cRerunOrigin, S04C_RERUN_TIER, S04C_ORIGINAL_COMMIT, S04C_PRIOR_RESERVED_WEI } from '../review/tier.mjs';
import { generateS04cRerun, parseRerunArguments } from '../review/generate-s04c-rerun.mjs';
import { worstTierGas } from '../review/generate-tier-plans.mjs';
import { GasLedger, GAS_CAP } from '../review/gas-ledger.mjs';
import { tierGasPreflight } from '../review/tier-gas.mjs';
import { buildPublicReplay } from '../build-public-replay.mjs';
import { safeFailure } from '../review/safe-errors.mjs';
import { buildLocally } from '../review/local-build.mjs';

const fresh=()=>mkdtempSync(join(tmpdir(),'safepay-s04c-'));
const owner='0x'+'11'.repeat(20),agent='0x'+'22'.repeat(20),oldVault='0x'+'33'.repeat(20),newVault='0x'+'99'.repeat(20),txHash='0x'+'44'.repeat(32),blockHash='0x'+'55'.repeat(32);
const addresses={vendorOriginal:'0x'+'66'.repeat(20),vendorNew:'0x'+'77'.repeat(20),attacker:'0x'+'88'.repeat(20)},candidate='de'.repeat(20);
const build=()=>({creationBytecode:'0x6000',runtime:'0x6001',runtimeHash:keccak('0x6001'),executionGas:'100000',compilerSha256:'MOCK_ONLY'});
function fixture(){
 const directory=fresh(),originalPlanFile=join(fresh(),'Tier1A.json'),original=buildTierPlan({tier:'Tier1A',owner,agent,addresses,stateDirectory:directory,revision:()=>S04C_ORIGINAL_COMMIT,build}),planHash=writeTierPlan(originalPlanFile,original),originalRunDirectory=join(directory,'Tier1A-'+planHash);mkdirSync(originalRunDirectory);
 const binding={address:oldVault,timeOrigin:'100'},fund={kind:'public_setup_evidence',commit:S04C_ORIGINAL_COMMIT,operation:'fund',transactionHash:txHash,blockHash,canonical:true,confirmations:2,transactionMatchesIntent:true,sharedTransactionBlock:true,exclusiveTransactionBlock:false,classification:'terminal_unverified',reason:'SHARED_BLOCK_UNVERIFIED',receipt:{transactionHash:txHash,status:'0x1',blockNumber:'0x10',blockHash,logs:[]},results:null};
 const index=original.jobs.findIndex(j=>j.key==='S04/C'),outcome={kind:'public_tier_fixture',planSHA256:planHash,commit:S04C_ORIGINAL_COMMIT,key:'S04/C',suite:'capability_difference',binding,status:'unverified',unverifiedStep:'setup-0',unverifiedEvidence:fund,observations:[],results:null},bytes=JSON.stringify(outcome,null,2)+'\n',evidenceFile=join(originalRunDirectory,`fixture-${index}-complete.json`);writeFileSync(evidenceFile,bytes);
 const fixtures=original.jobs.map(j=>({key:j.key,status:'completed',steps:{},failures:[]}));fixtures[index]={key:'S04/C',status:'unverified',steps:{deploy:{phase:'completed',output:binding},'setup-0':{phase:'completed',output:fund}},completeEvidenceSHA256:sha(Buffer.from(bytes)),completedEvidence:outcome,failures:[]};
 const checkpointFile=join(originalRunDirectory,'checkpoint.json'),checkpoint={schema:1,tier:'Tier1A',commit:S04C_ORIGINAL_COMMIT,planSHA256:planHash,runDirectory:originalRunDirectory,ledgerDirectory:directory,failurePolicy:original.failurePolicy,status:'completed_with_unverified',fixtures,results:null};writeFileSync(checkpointFile,JSON.stringify(checkpoint,null,2)+'\n');
 const ledgerFile=join(directory,'gas-ledger-44005.json');writeFileSync(ledgerFile,JSON.stringify({chainId:44005,cap:GAS_CAP.toString(),entries:{'ceiling/previous-live-tiers':S04C_PRIOR_RESERVED_WEI},bindings:{}}));
 const originals=()=>Object.fromEntries([originalPlanFile,checkpointFile,evidenceFile].map(p=>[p,sha(readFileSync(p))]));
 const options={originalPlanFile,originalRunDirectory,directory,gasPriceWei:'1000000000',revision:()=>candidate,build};
 return {directory,originalPlanFile,originalRunDirectory,original,index,checkpointFile,evidenceFile,ledgerFile,originals,options,checkpoint};
}
test('legacy Tier1A plan bytes stay identical to the captured 3c5cda0 template',()=>{
 const f=fixture();assert.equal(sha(readFileSync(f.originalPlanFile)),'eb76fd7559a05d22022109c866116d5a7382fc0c11d85b4243f6c905ccde6b78');
});
test('offline proposal is exactly one fresh S04/C fixture, 8 transactions and 100000 seed units',async()=>{
 const f=fixture(),before=f.originals(),ledger=sha(readFileSync(f.ledgerFile));const result=await generateS04cRerun(f.options),plan=JSON.parse(readFileSync(result.file));
 assert.deepEqual(plan.jobs.map(j=>j.key),['S04/C']);assert.deepEqual(Object.keys(plan.deployments),['C']);assert.equal(plan.vaultCount,1);assert.equal(plan.totalTransactions,8);assert.equal(plan.totalFundingUnits,'100000');assert.equal(plan.jobs[0].setupTemplate.length,5);assert.equal(plan.jobs[0].paymentTemplate.length,2);assert.equal(plan.failurePolicy,f.original.failurePolicy);assert.equal(plan.results,null);
 assert.equal(result.totalGasCeilings,'6200000');assert.equal(result.worstCaseNativeWei,'12400000000000000');assert.equal(result.priorReservedWei,S04C_PRIOR_RESERVED_WEI);assert.equal(result.cumulativeCeilingWei,'421900000000000000');assert.equal(result.rpcCalls,0);assert.equal(result.keysLoaded,false);assert.equal(result.ledgerWrites,false);assert.deepEqual(f.originals(),before);assert.equal(sha(readFileSync(f.ledgerFile)),ledger);assert.equal(plan.replacement.originalCommit,S04C_ORIGINAL_COMMIT);assert.equal(plan.commit,candidate);assert.notEqual(result.runDirectory,f.originalRunDirectory);
});
test('scope and provenance cannot be enlarged or changed through a hand-edited rerun plan',async()=>{
 const f=fixture(),r=await generateS04cRerun(f.options),plan=JSON.parse(readFileSync(r.file));
 for(const update of [p=>p.jobs.push(p.jobs[0]),p=>p.jobs[0].key='S04/A',p=>p.jobs[0].setupTemplate.pop(),p=>p.totalFundingUnits='1',p=>p.failurePolicy='STOP_FIRST_FAILURE',p=>p.replacement.fixture='S03/C',p=>p.replacement.originalCommit=candidate,p=>p.replacement.priorReservedFloorWei='1',p=>p.replacement.extra='not permitted',p=>p.deployments.A=p.deployments.C]){const changed=structuredClone(plan);update(changed);assert.throws(()=>validateTierPlan(changed));}
 assert.ok(tierConfirmation(plan,r.planSHA256).includes('tier='+S04C_RERUN_TIER));assert.ok(tierConfirmation(plan,r.planSHA256).includes('failurePolicy='+plan.failurePolicy));assert.ok(tierConfirmation(plan,r.planSHA256).includes(r.planSHA256));assert.equal(safeFailure({code:'RPC_READ_FAILED'},{tier:S04C_RERUN_TIER}).tier,S04C_RERUN_TIER);
});
for(const change of ['wrong commit','payment present','wrong step','not unverified','bad shared block','modified packet'])test('original evidence gate refuses '+change,async()=>{
 const f=fixture();if(change==='wrong commit'){const p=JSON.parse(readFileSync(f.originalPlanFile));p.commit=candidate;writeFileSync(f.originalPlanFile,JSON.stringify(p));}
 else if(change==='modified packet')writeFileSync(f.evidenceFile,'{}');
 else{const c=JSON.parse(readFileSync(f.checkpointFile));if(change==='payment present')c.fixtures[f.index].steps['payment-0']={phase:'invoked'};else if(change==='not unverified')c.fixtures[f.index].status='completed';else{const e=JSON.parse(readFileSync(f.evidenceFile));if(change==='wrong step')e.unverifiedStep='payment-0';else e.unverifiedEvidence.sharedTransactionBlock=false;const bytes=JSON.stringify(e);writeFileSync(f.evidenceFile,bytes);c.fixtures[f.index].completeEvidenceSHA256=sha(Buffer.from(bytes));c.fixtures[f.index].steps['setup-0'].output=e.unverifiedEvidence;}writeFileSync(f.checkpointFile,JSON.stringify(c));}
 await assert.rejects(generateS04cRerun(f.options));
});
test('a different or empty ledger root is refused without any reservation',async()=>{
 const f=fixture(),root=fresh();await assert.rejects(generateS04cRerun({...f.options,directory:root}));writeFileSync(f.ledgerFile,JSON.stringify({chainId:44005,cap:GAS_CAP.toString(),entries:{},bindings:{}}));await assert.rejects(generateS04cRerun(f.options),/reservations/);
});
test('budget preflight accounts for 0.4095 already reserved and refuses a high quote without ledger writes',async()=>{
 const f=fixture(),before=sha(readFileSync(f.ledgerFile));await assert.rejects(generateS04cRerun({...f.options,gasPriceWei:'10000000000'}),/budget/);assert.equal(sha(readFileSync(f.ledgerFile)),before);assert.equal(readdirSync(f.directory).some(n=>n.startsWith('s04c-rerun-plan-')),false);
});
test('remaining-budget price boundary is conservative to the last whole wei of quoted gas price',async()=>{
 const f=fixture(),maximum=(GAS_CAP-BigInt(S04C_PRIOR_RESERVED_WEI))/(6200000n*2n);const below=await generateS04cRerun({...f.options,gasPriceWei:maximum.toString()});assert.ok(BigInt(below.cumulativeCeilingWei)<=GAS_CAP);await assert.rejects(generateS04cRerun({...f.options,gasPriceWei:(maximum+1n).toString()}),/budget/);
});
test('generator refuses a C deployment whose bytecode differs from the original',async()=>{
 const f=fixture();await assert.rejects(generateS04cRerun({...f.options,build:()=>({...build(),creationBytecode:'0x6002'})}),/bytecode/);
});
test('dirty revision refuses generation, and repeated generation cannot create a different execution identity',async()=>{
 const f=fixture();await assert.rejects(generateS04cRerun({...f.options,revision(){throw Error('dirty');}}),/dirty/);const a=await generateS04cRerun(f.options),b=await generateS04cRerun(f.options);assert.notEqual(a.file,b.file);assert.equal(a.planSHA256,b.planSHA256);assert.equal(a.runDirectory,b.runDirectory);
});
test('generator CLI accepts no scenario selector, broadcast, signing or key flags',()=>{
 const args=['--original-plan','p','--original-run-dir','r','--state-dir','s','--gas-price-wei','1'];assert.equal(parseRerunArguments(args).gasPriceWei,'1');for(const flag of ['--scenario','--broadcast','--private-key','--signing-approved','--state-dir'])assert.throws(()=>parseRerunArguments([...args.slice(0,6),flag,'x']));assert.throws(()=>parseRerunArguments(args.slice(0,-2)));
});
function engine(f,proposal,{failPayment=false}={}){
 let nonce=50,index=0,failed=false,oldPermit;const outputs=new Map(),calls=[],permits=new Set(),plan=JSON.parse(readFileSync(proposal.file));
 const factory=ctx=>({async deploy(p){calls.push('deploy');assert.equal(p.model,'C');assert.equal(assertTierUnsigned(ctx.permit,{chainId:44005,type:0,from:owner,to:null,data:p.data,value:'0',nonce:String(nonce++),gas:'100000',gasPrice:'1000000000'}),true);return {address:newVault,timeOrigin:'100'};},bind(){},async setup(a){calls.push(a.operation);assert.equal(a.vault,newVault);assert.equal(permits.has(ctx.permit),false);permits.add(ctx.permit);assert.equal(assertTierUnsigned(ctx.permit,{chainId:44005,type:0,from:a.from,to:a.to,data:a.data,value:'0',nonce:String(nonce++),gas:'100000',gasPrice:'1000000000'}),true);const result={classification:'setup_confirmed'};outputs.set(a.id,result);return result;},async verify(){calls.push('verify');return {verified:true};},async payment(intent){calls.push('payment');if(failPayment&&!failed){failed=true;oldPermit=ctx.permit;const e=Error('mock RPC timeout');e.code='RPC_READ_FAILED';throw e;}const result={classification:index++?'blocked':'settled',mock_only:true,results:null};assert.equal(assertTierUnsigned(ctx.permit,{chainId:44005,type:0,from:agent,to:intent.to,data:intent.data,value:'0',nonce:String(nonce++),gas:'100000',gasPrice:'1000000000'}),true);outputs.set(intent.id,result);return result;},async reconcile(kind,a,s){if(s.phase==='completed')return s.output;return {recovery:'proven_unbroadcast',nonce:s.nonce,latestNonce:s.latestNonce,descriptor:s.descriptor};}});
 const options={planFile:proposal.file,directory:f.directory,typedConfirmation:tierConfirmation(plan,proposal.planSHA256),scopeApproved:true,publicRpcApproved:true,broadcastApproved:true,signingApproved:true,revision:()=>candidate,head:()=>candidate,build,driverFactory:factory,rpc:async(m,p)=>m==='eth_gasPrice'?'0x3b9aca00':m==='eth_getTransactionCount'?'0x'+(p[0]===agent?nonce:nonce).toString(16):{timestamp:'101'}};
 return {options,calls,get oldPermit(){return oldPermit;}};
}
test('existing executor runs only a fresh S04/C vault and two payments, preserving original evidence',async()=>{
 const f=fixture(),before=f.originals(),proposal=await generateS04cRerun(f.options),e=engine(f,proposal);const out=await executeTier(e.options);assert.equal(out.fixtures.length,1);assert.equal(out.fixtures[0].key,'S04/C');assert.deepEqual(e.calls,['deploy','fund','setLimits','setAgent','registerVendor','approveInvoice','verify','payment','payment']);assert.equal(out.results,null);assert.deepEqual(f.originals(),before);assert.equal((await new GasLedger(f.directory).snapshot()).totalReserved,'421900000000000000');assert.equal(JSON.parse(readFileSync(f.checkpointFile)).fixtures[f.index].status,'unverified');
});
test('existing typed confirmation, approval and changed-HEAD gates remain active',async()=>{
 const f=fixture(),p=await generateS04cRerun(f.options);for(const update of [{typedConfirmation:'wrong'},{signingApproved:false},{head:()=>S04C_ORIGINAL_COMMIT}]){const e=engine(f,p);await assert.rejects(executeTier({...e.options,...update}));assert.deepEqual(e.calls,[]);}
});
test('rerun refuses a fresh state root or reduced ledger before any driver/RPC call',async()=>{
 const f=fixture(),p=await generateS04cRerun(f.options);for(const root of [fresh(),f.directory]){if(root===f.directory)writeFileSync(f.ledgerFile,JSON.stringify({chainId:44005,cap:GAS_CAP.toString(),entries:{prior:'1'},bindings:{}}));const e=engine(f,p);let rpc=0;await assert.rejects(executeTier({...e.options,directory:root,rpc(){rpc++;}}));assert.deepEqual(e.calls,[]);assert.equal(rpc,0);}
});
test('changed original evidence refuses a generated plan without mutating the original run',async()=>{
 const f=fixture(),p=await generateS04cRerun(f.options),c=JSON.parse(readFileSync(f.checkpointFile));c.note='synthetic evidence tamper';writeFileSync(f.checkpointFile,JSON.stringify(c));const e=engine(f,p);await assert.rejects(executeTier(e.options),/evidence/);assert.deepEqual(e.calls,[]);
});
test('live gas ceiling guard still refuses above 0.5 cumulative and reuses reservation slots',async()=>{
 const f=fixture(),p=await generateS04cRerun(f.options),plan=JSON.parse(readFileSync(p.file)),ledger=new GasLedger(f.directory);const before=sha(readFileSync(f.ledgerFile));await assert.rejects(tierGasPreflight(plan,p.planSHA256,ledger,async()=> '0x2540be400'),/0.5/);assert.equal(sha(readFileSync(f.ledgerFile)),before);const a=await tierGasPreflight(plan,p.planSHA256,ledger,async()=> '0x3b9aca00'),b=await tierGasPreflight(plan,p.planSHA256,ledger,async()=> '0x3b9aca00');assert.equal(a.cumulativeReserved,b.cumulativeReserved);assert.equal(b.cumulativeReserved,'421900000000000000');
});
test('rerun checkpoint/resume uses fresh permits and never double reserves',async()=>{
 const f=fixture(),p=await generateS04cRerun(f.options),before=f.originals(),e=engine(f,p,{failPayment:true});await assert.rejects(executeTier(e.options),err=>err.failure?.tier===S04C_RERUN_TIER);assert.throws(()=>assertTierUnsigned(e.oldPermit,{}),/approval unavailable/);const reserved=(await new GasLedger(f.directory).snapshot()).totalReserved;const out=await executeTier({...e.options,resume:true});assert.equal(out.fixtures.length,1);assert.equal(e.calls.filter(c=>c==='deploy').length,1);assert.equal((await new GasLedger(f.directory).snapshot()).totalReserved,reserved);assert.deepEqual(f.originals(),before);
});
test('original and rerun replay snapshots retain different commits and separate denominators',async()=>{
 const f=fixture(),before=f.originals(),p=await generateS04cRerun(f.options),plan=JSON.parse(readFileSync(p.file));mkdirSync(p.runDirectory);writeFileSync(join(p.runDirectory,'checkpoint.json'),JSON.stringify({planSHA256:p.planSHA256,commit:candidate,runDirectory:p.runDirectory,fixtures:[{key:'S04/C',status:'not_started',steps:{}}]}));
 const old=buildPublicReplay({planFile:f.originalPlanFile,runDirectory:f.originalRunDirectory}),rerun=buildPublicReplay({planFile:p.file,runDirectory:p.runDirectory});assert.equal(old.sourceCommit,S04C_ORIGINAL_COMMIT);assert.equal(rerun.sourceCommit,candidate);assert.equal(old.coverage.fixtures.find(x=>x.key==='S04/C').status,'unverified');assert.equal(old.coverage.fixtures.length,18);assert.equal(rerun.coverage.fixtures.length,1);assert.equal(old.results,null);assert.equal(rerun.results,null);assert.deepEqual(f.originals(),before);assert.notEqual(old.planSHA256,rerun.planSHA256);
});
test('local compiler confirms the C deployment floor and 6200000 gas ceiling without a wallet',()=>{
 const f=fixture(),origin=readS04cRerunOrigin({originalPlanFile:f.originalPlanFile,originalRunDirectory:f.originalRunDirectory,ledgerDirectory:f.directory});const plan=buildTierPlan({tier:S04C_RERUN_TIER,owner,agent,addresses,replacement:origin.replacement,stateDirectory:fresh(),revision:()=>candidate,build:buildLocally});assert.equal(plan.gasCeilings.deployment.C,'4000000');assert.equal(worstTierGas(plan),6200000n);
});
