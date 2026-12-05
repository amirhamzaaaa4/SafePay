// Owner-host integration entry point. No module auto-loading, key/password input or .env access.
import { createInterface } from 'node:readline/promises';
import { deploymentPlan, reviewLiveEnvelope, broadcastDeployment, confirmationText } from './deploy.mjs';
export async function ownerDeploymentHost({owner,rpc,signer,recoverSender,persist,gasLedger,stateDirectory,model='C',argv=process.argv.slice(2)}) {
  if(argv.some(x=>!['--broadcast','--public-chain-approved'].includes(x)))throw Error('Unknown owner-host flag');
  const plan=deploymentPlan({owner,stateDirectory,model});
  if(!argv.includes('--broadcast'))return plan; // Strictly offline by default.
  if(!argv.includes('--public-chain-approved')||!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Explicit public-chain approval and interactive terminal required');
  const envelope=await reviewLiveEnvelope(plan,{rpc,publicRpcApproved:true});
  console.log(JSON.stringify({commit:envelope.commit,token:envelope.token,owner:envelope.owner,model:envelope.model,allowlistEnabled:envelope.allowlistEnabled,vendorChangeDelay:envelope.vendorChangeDelay,delayNote:envelope.delayNote,gasEnvelope:envelope.gasEnvelope},null,2));
  const input=createInterface({input:process.stdin,output:process.stdout});let typed;
  try{typed=await input.question(`Type exactly to authorise this one deployment:\n${confirmationText(envelope)}\n`);}finally{input.close();}
  return broadcastDeployment(envelope,{rpc,signer,recoverSender,persist,publicRpcApproved:true,broadcast:true,typedConfirmation:typed,gasLedger});
}
