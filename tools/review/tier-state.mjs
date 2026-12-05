import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { externalStateDirectory } from './state-path.mjs';
import { codedError, safeFailure } from './safe-errors.mjs';
export function recoveryError(code){return codedError(code);}
export async function broadcastState(directory,index,id,step){
 if(!step||step.phase==='checking'||step.kind==='verify')return false;
 try{
  const from=step.descriptor?.from;
  const path=step.kind==='deploy'?join(directory,'deployments',`44005-${from}-${step.nonce}.json`):join(directory,`fixture-${index}`,`44005-${from}.json`);
  const saved=JSON.parse(await readFile(path,'utf8'));
  const record=step.kind==='deploy'?saved:saved.version===1&&Array.isArray(saved.intents)?saved.intents.find(r=>step.actionId?r.intent?.id===step.actionId:r.nonce===step.nonce&&['from','to','data','value'].every(k=>r.intent?.[k]===step.descriptor?.[k])):null;
  if(record?.broadcastAttempted===true)return true;if(record?.broadcastAttempted===false)return false;
  if(step.kind!=='deploy'&&saved.version===1&&Array.isArray(saved.intents)&&!record)return false;
 }catch(e){if(e.code==='ENOENT')return false;}
 return 'unknown';
}
export async function openTierState({root,runDirectory,plan,hash,commit,resume=false}){
 root=externalStateDirectory(root);runDirectory=externalStateDirectory(runDirectory);
 if(!resume){await mkdir(root,{recursive:true});await mkdir(runDirectory);}
 let lock;try{lock=await open(join(runDirectory,'run.lock'),'wx');}catch{throw recoveryError('RUN_DIRECTORY_UNAVAILABLE_OR_LOCKED');}
 const path=join(runDirectory,'checkpoint.json');
 let state;
 try{
  if(resume){state=JSON.parse(await readFile(path,'utf8'));
   if(state.schema!==1||state.planSHA256!==hash||state.commit!==commit||state.runDirectory!==runDirectory||state.ledgerDirectory!==root||state.failurePolicy!==plan.failurePolicy||state.fixtures?.length!==plan.jobs.length)throw recoveryError('RESUME_IDENTITY_MISMATCH');
   for(let i=0;i<plan.jobs.length;i++)if(state.fixtures[i].key!==plan.jobs[i].key||!state.fixtures[i].steps)throw recoveryError('RESUME_FIXTURE_MISMATCH');
  }else state={schema:1,tier:plan.tier,planSHA256:hash,commit,runDirectory,ledgerDirectory:root,failurePolicy:plan.failurePolicy,status:'running',fixtures:plan.jobs.map(j=>({key:j.key,status:'not_started',steps:{},failures:[]})),results:null};
 }catch(e){await lock.close();await unlink(join(runDirectory,'run.lock'));throw e;}
 const save=async()=>{const temp=path+'.'+randomUUID()+'.tmp',f=await open(temp,'wx');try{await f.writeFile(JSON.stringify(state,null,2)+'\n');await f.sync();}finally{await f.close();}await rename(temp,path);};
 await save();
 return {state,save,async close(){await lock.close();await unlink(join(runDirectory,'run.lock'));},async fail(index,step,error){
  const fixture=state.fixtures[index],saved=fixture.steps[step],detail=safeFailure(error,{tier:plan.tier,fixture:fixture.key,step,phase:saved?.phase??'not_started',planSHA256:hash,broadcastAttempted:await broadcastState(runDirectory,index,step,saved)}),failure={recordedAt:new Date().toISOString(),...detail,status:'failed_stop_for_review',results:null};
  fixture.status='failed';fixture.failures.push(failure);state.status='failed';await save();
  const f=await open(join(runDirectory,`fixture-${index}-failure-${randomUUID()}.json`),'wx');try{await f.writeFile(JSON.stringify(failure,null,2)+'\n');await f.sync();}finally{await f.close();}return detail;
 }};
}
