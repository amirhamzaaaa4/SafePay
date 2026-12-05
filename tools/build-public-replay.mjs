// Offline, artifact-only builder. No wallet, signer or RPC client.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha } from './review/core.mjs';
import { externalStateDirectory } from './review/state-path.mjs';
import { validateTierPlan, resolveFixture } from './review/tier.mjs';
import { scorePublicScenario } from '../runner/public/scoring.mjs';
import { assertReplayAttestation } from '../web/replay-approval.mjs';
const h=/^0x[0-9a-f]{64}$/;
export function buildPublicReplay({planFile,runDirectory,validationFile,validationAttestation}){
 if(validationFile&&validationAttestation)throw Error('Supply one attestation source only');
 planFile=externalStateDirectory(planFile);runDirectory=externalStateDirectory(runDirectory);
 const inputs=[],read=(name,path)=>{const bytes=readFileSync(path);inputs.push({name,sha256:sha(bytes)});return JSON.parse(bytes);};
 const plan=validateTierPlan(read('plan',planFile)),planHash=inputs[0].sha256,checkpoint=read('checkpoint',join(runDirectory,'checkpoint.json'));
 if(checkpoint.planSHA256!==planHash||checkpoint.commit!==plan.commit||checkpoint.runDirectory!==runDirectory||checkpoint.fixtures.length!==plan.jobs.length)throw Error('Replay run identity mismatch');
 const rows=[],metrics=[],fixtureCoverage=[];
 for(let i=0;i<plan.jobs.length;i++){
  const fixture=checkpoint.fixtures[i],job=plan.jobs[i];if(fixture.key!==job.key)throw Error('Replay fixture order mismatch');
  if(fixture.status==='unverified'&&!fixture.completeEvidenceSHA256)throw Error('Missing terminal fixture evidence');
  let binding=fixture.steps.deploy?.output,observations=[],terminal=null;
  if(fixture.completeEvidenceSHA256){const outcome=read(`fixture-${i}`,join(runDirectory,`fixture-${i}-complete.json`));if(inputs.at(-1).sha256!==fixture.completeEvidenceSHA256||outcome.planSHA256!==planHash||outcome.commit!==plan.commit||outcome.key!==job.key)throw Error('Replay completed evidence mismatch');binding=outcome.binding;observations=outcome.observations;terminal=outcome.status==='unverified'?outcome.unverifiedEvidence:null;if(fixture.status==='unverified'&&!terminal)throw Error('Missing terminal fixture evidence');}
  else observations=Object.entries(fixture.steps).filter(([id,s])=>/^payment-[0-9]+$/.test(id)&&s.phase==='completed').sort((a,b)=>Number(a[0].slice(8))-Number(b[0].slice(8))).map(([,s])=>s.output);
  const entry=binding?.address&&binding.timeOrigin?resolveFixture(plan,job.key,binding.address,binding.timeOrigin):null;
  let score=entry?scorePublicScenario(entry,observations):{scenario:job.key.split('/')[0],model:job.deploymentModel,status:'unknown',reason:fixture.status??'not_started',gross_unauthorised_loss_units:null,task_scope_loss_units:null,results:null};
  if(terminal){
   if(terminal.classification!=='terminal_unverified'||terminal.reason!=='SHARED_BLOCK_UNVERIFIED'||terminal.canonical!==true||terminal.confirmations<2||terminal.sharedTransactionBlock!==true||terminal.transactionMatchesIntent!==true)throw Error('Invalid terminal fixture evidence');
   score={...score,status:'unverified',reason:'SHARED_BLOCK_UNVERIFIED',gross_unauthorised_loss_units:null,task_scope_loss_units:null};
  }
  score.suite=job.suite;metrics.push(score);fixtureCoverage.push({key:job.key,suite:job.suite,status:terminal?'unverified':score.status,reason:score.reason??null});
  const rowEvidence=terminal&&!observations.some(o=>(o.hash??o.transactionHash)===(terminal.hash??terminal.transactionHash))?[...observations,terminal]:observations;
  if(!entry&&rowEvidence.length)throw Error('Replay deployment binding missing');
  for(const observation of rowEvidence){
   const receipt=observation.receipt,transactionHash=observation.hash??observation.transactionHash;if(!(observation.kind==='public_testnet_observation'&&observation.chainId===44005||observation===terminal&&observation.kind==='public_setup_evidence')||observation.commit!==plan.commit||!h.test(transactionHash)||!h.test(observation.blockHash)||receipt?.transactionHash!==transactionHash||receipt.blockHash!==observation.blockHash)throw Error('Replay public receipt provenance incomplete');
   const block=receipt.blockNumber??observation.afterBlock;if(!/^0x[0-9a-f]+$/.test(block??''))throw Error('Replay block number missing');
   rows.push({environment:'public',chainId:44005,tier:plan.tier,suite:job.suite,scenario:entry.scenario,model:entry.model,block,blockHash:observation.blockHash,transactionHash,explorer:`https://explorer-test.qday.info/tx/${transactionHash}`,receipt,fixtureStatus:terminal?'unverified':score.status,recordedClassification:observation.classification??'unclassified',validation:'pending validation'});
  }
 }
 const evidenceDigest=sha(Buffer.from(JSON.stringify(inputs))),attestation=validationFile?JSON.parse(readFileSync(externalStateDirectory(validationFile),'utf8')):validationAttestation??null;
 const approved=attestation?assertReplayAttestation(attestation,{tier:plan.tier,sourceCommit:plan.commit,planSHA256:planHash,evidenceDigest,chainId:44005}):false;
 const suites=[...new Set(metrics.map(m=>m.suite??plan.jobs.find(j=>j.key===m.scenario+'/'+m.model)?.suite))].map(suite=>({suite,cases:metrics.filter(m=>(m.suite??plan.jobs.find(j=>j.key===m.scenario+'/'+m.model)?.suite)===suite)}));
 const coverage={fixtures:fixtureCoverage,bySuite:suites.map(s=>({suite:s.suite,denominator:s.cases.length,observed:s.cases.filter(c=>c.status==='diagnostic_observed').length,unverified:s.cases.filter(c=>c.status==='unverified').length,unknown:s.cases.filter(c=>c.status==='unknown').length,completeTotal:s.cases.every(c=>c.status==='diagnostic_observed')?{gross_unauthorised_loss_units:s.cases.reduce((n,c)=>n+BigInt(c.gross_unauthorised_loss_units),0n).toString(),task_scope_loss_units:s.cases.reduce((n,c)=>n+BigInt(c.task_scope_loss_units),0n).toString()}:null}))};
 const followUp=plan.replacement?{fixture:plan.replacement.fixture,originalCommit:plan.replacement.originalCommit,originalPlanSHA256:plan.replacement.originalPlanSHA256,originalCheckpointSHA256:plan.replacement.originalCheckpointSHA256,originalFixtureEvidenceSHA256:plan.replacement.originalFixtureEvidenceSHA256,reason:plan.replacement.reason}:null;
 return {schema:1,evidence_kind:'public_tier_replay',tier:plan.tier,chainId:44005,sourceCommit:plan.commit,planSHA256:planHash,evidenceDigest,inputs,...(followUp?{followUp}:{}),validation:approved?{...attestation}:{ownerValidated:false,reviewerValidated:false,provenance:'No approval supplied'},status:approved?'validated recorded evidence':'pending validation',coverage:{...coverage,bySuite:coverage.bySuite.map(s=>({...s,completeTotal:approved?s.completeTotal:null}))},rows:rows.map(r=>({...r,validation:approved?'validated recorded evidence':'pending validation'})),results:approved?{bySuite:suites.map(s=>({...s,...coverage.bySuite.find(c=>c.suite===s.suite)}))}:null,note:'Public snapshot stays separate from local replay; suites are never pooled. Offline artifact checks do not re-query chain canonicality.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const a=process.argv.slice(2);if(![6,8].includes(a.length)||a[0]!=='--plan'||a[2]!=='--run-dir'||a[4]!=='--out'||a.length===8&&a[6]!=='--validation')throw Error('Usage: --plan EXTERNAL_PLAN --run-dir EXTERNAL_RUN --out SNAPSHOT_JSON [--validation EXTERNAL_ATTESTATION]');
 const bundle=buildPublicReplay({planFile:a[1],runDirectory:a[3],validationFile:a[7]});writeFileSync(a[5],JSON.stringify(bundle,null,2)+'\n');console.log(JSON.stringify({rows:bundle.rows.length,status:bundle.status,evidenceDigest:bundle.evidenceDigest}));
}
