// Fixed final export, offline/read-only at the source. No wallet or chain client.
import { readFileSync, writeFileSync, mkdirSync, existsSync, realpathSync } from 'node:fs';
import { resolve, join, relative, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sha } from './review/core.mjs';
import { buildPublicReplay } from './build-public-replay.mjs';
import { replayAttestation, requireApprovedReplay, assertReplayAttestation } from '../web/replay-approval.mjs';
export const FINAL_CAMPAIGNS=Object.freeze([
 {id:'tier0',tier:'Tier0',title:'Tier0 - smoke',plan:'split-plans-OGrxmx/Tier0.json',hash:'43ac60a1c7343e128b2d4c985efad5f0d7e4c0ca10e122bfc334d33d38b848c3',commit:'3c5cda0d694262c76b9f9213088b3db52b135677',file:'public-tier0.json',role:'original'},
 {id:'tier1a',tier:'Tier1A',title:'Tier1A - original comparison',plan:'split-plans-OGrxmx/Tier1A.json',hash:'4b7fee172e3f86d6fa966f8bbd34237e6c29be5a89be55e78b8ba0e460d58ae4',commit:'3c5cda0d694262c76b9f9213088b3db52b135677',file:'public-tier1a.json',role:'original'},
 {id:'tier1b',tier:'Tier1B',title:'Tier1B - shared controls',plan:'split-plans-OGrxmx/Tier1B.json',hash:'2f437cb5b27e0489179403b8bb2880723b4310bb8c81a7092c0fd1a1cfab6aca',commit:'3c5cda0d694262c76b9f9213088b3db52b135677',file:'public-tier1b.json',role:'original'},
 {id:'s04c-rerun',tier:'Tier1A-S04C-Rerun',title:'S04/C - separate follow-up',plan:'s04c-rerun-plan-yemHwR/Tier1A-S04C-Rerun.json',hash:'306cab96a0c89b7f367d7f06355c4296c213e83ab8f3d2b49f49e8c6417e5492',commit:'998fd8962f0c540bad84612c05cd5120eaa10917',file:'public-s04c-rerun.json',role:'follow_up'}
]);
export function exportFinalReplays({campaignState,outDirectory='web/data',approved=false,attestationDirectory='docs/approvals/public-replays'}){
 if(typeof approved!=='boolean')throw Error('Explicit boolean approval mode required');
 const root=realpathSync(campaignState),out=resolve(outDirectory),inside=p=>{const r=relative(root,realpathSync(p));if(r===''||r.startsWith('..')||isAbsolute(r))throw Error('Public source escapes campaign-state');return p;};
 const outRelative=relative(root,out);if(outRelative===''||!outRelative.startsWith('..')&&!isAbsolute(outRelative))throw Error('Output must not modify campaign-state');
 const attestOut=resolve(attestationDirectory),attestRelative=relative(root,attestOut);
 if(attestRelative===''||!attestRelative.startsWith('..')&&!isAbsolute(attestRelative))throw Error('Attestations must not modify campaign-state');
 const outputs=[],attestations=[],campaigns=[];
 for(const entry of FINAL_CAMPAIGNS){
  const planFile=inside(join(root,entry.plan)),planBytes=readFileSync(planFile),plan=JSON.parse(planBytes);
  if(sha(planBytes)!==entry.hash||plan.commit!==entry.commit||plan.tier!==entry.tier)throw Error('Unexpected final public plan');
  if(plan.replacement){inside(plan.replacement.originalPlanFile);inside(plan.replacement.originalRunDirectory);if(resolve(plan.replacement.ledgerDirectory)!==resolve(root))throw Error('Follow-up references a different campaign-state root');}
  const runDirectory=inside(join(root,`${entry.tier}-${entry.hash}`));inside(join(runDirectory,'checkpoint.json'));
  for(let i=0;i<plan.jobs.length;i++)inside(join(runDirectory,`fixture-${i}-complete.json`));
  const pending=buildPublicReplay({planFile,runDirectory});requireApprovedReplay(pending);
  const attestation=approved?replayAttestation(pending):null;
  const bundle=approved?buildPublicReplay({planFile,runDirectory,validationAttestation:attestation}):pending,bytes=JSON.stringify(bundle,null,2)+'\n';
  if(approved)attestations.push([entry.tier+'.json',JSON.stringify(attestation,null,2)+'\n']);
  else if(bundle.results!==null||bundle.validation.ownerValidated||bundle.validation.reviewerValidated)throw Error('Unapproved export must remain pending');
  outputs.push([entry.file,bytes]);campaigns.push({id:entry.id,tier:entry.tier,title:entry.title,role:entry.role,snapshot:'/data/'+entry.file,sourceCommit:bundle.sourceCommit,planSHA256:bundle.planSHA256,evidenceDigest:bundle.evidenceDigest,snapshotSHA256:sha(Buffer.from(bytes)),...(bundle.followUp?{followUpOf:{campaign:'tier1a',fixture:'S04/C',originalCommit:bundle.followUp.originalCommit,originalPlanSHA256:bundle.followUp.originalPlanSHA256}}:{})});
 }
 const index={schema:1,evidence_kind:'separate_public_campaigns',campaigns,note:'Four independent snapshots. No pooled totals. Original S04/C stays unverified; rerun is a separate follow-up. '+(approved?'Exact evidence digests approved by owner and AI-assisted reviewer; not a professional audit.':'Snapshot digests await owner/reviewer approval.')};
 outputs.push(['public-campaigns.json',JSON.stringify(index,null,2)+'\n']);
 // Check every destination before writing any. Only the approved pending->validated
 // transition may change an export; public source evidence is never written.
 for(const [name,bytes] of outputs)if(existsSync(join(out,name))&&readFileSync(join(out,name),'utf8')!==bytes){
  if(!approved)throw Error('Refuse to overwrite a differing public snapshot');
  const previous=JSON.parse(readFileSync(join(out,name),'utf8')),next=JSON.parse(bytes);
  if(name==='public-campaigns.json'){
   if(previous.evidence_kind!==next.evidence_kind||previous.campaigns?.length!==4||previous.campaigns.some((c,i)=>['id','snapshot','sourceCommit','planSHA256','evidenceDigest'].some(k=>c[k]!==next.campaigns[i][k])))throw Error('Refuse unrelated campaign index overwrite');
  }else{
   requireApprovedReplay(previous);
   if(JSON.stringify(previous.inputs)!==JSON.stringify(next.inputs)||previous.results!==null||previous.validation?.ownerValidated||previous.validation?.reviewerValidated)throw Error('Refuse unrelated or already-approved snapshot overwrite');
  }
 }
 for(const [name,bytes] of attestations)if(existsSync(join(attestOut,name))&&readFileSync(join(attestOut,name),'utf8')!==bytes)throw Error('Refuse to overwrite a differing attestation');
 if(approved){mkdirSync(attestOut,{recursive:true});for(const [name,bytes] of attestations){assertReplayAttestation(JSON.parse(bytes),JSON.parse(bytes));if(!existsSync(join(attestOut,name)))writeFileSync(join(attestOut,name),bytes,{flag:'wx'});}}
 mkdirSync(out,{recursive:true});for(const [name,bytes] of outputs)if(!existsSync(join(out,name))||readFileSync(join(out,name),'utf8')!==bytes)writeFileSync(join(out,name),bytes);
 return index;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2);if(![2,3].includes(args.length)||args[0]!=='--campaign-state'||args.length===3&&args[2]!=='--approved')throw Error('Usage: --campaign-state AUTHORISED_PUBLIC_CAMPAIGN_DIRECTORY [--approved]');
 const result=exportFinalReplays({campaignState:args[1],approved:args[2]==='--approved'});console.log(JSON.stringify(result.campaigns.map(({id,evidenceDigest,sourceCommit})=>({id,evidenceDigest,sourceCommit})),null,2));
}
