import { codedError } from './safe-errors.mjs';
// Owner-run integration; run-tier.mjs is the explicit CLI. No environment/key fallback.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { sha, addr, cleanRevision, currentRevision, approvedRpc } from './core.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { validateTierPlan, tierConfirmation, executeTier } from './tier.mjs';
import { createKeystoreWallets } from './keystore-wallet.mjs';
export async function ownerTierHost(options,dependencies={}){
 const {input=process.stdin,output=process.stdout,errorOutput=process.stderr,revision=cleanRevision,head=currentRevision,walletFactory=createKeystoreWallets,rpcFactory=approvedRpc,execute=executeTier}=dependencies;
 if(!['scopeApproved','publicRpcApproved','broadcastApproved','signingApproved','packageApproved','lockfileApproved','installApproved'].every(k=>options[k]===true)||!input.isTTY||!output.isTTY||!errorOutput.isTTY)throw codedError('APPROVAL_REQUIRED','Separate owner approvals and interactive TTY required');
 const commit=revision(),file=externalStateDirectory(options.planFile),bytes=readFileSync(file),hash=sha(bytes),plan=validateTierPlan(JSON.parse(bytes));if(plan.commit!==commit)throw codedError('PLAN_OR_HEAD_CHANGED','Plan revision mismatch');
 if(options.owner!==undefined&&addr(options.owner)!==plan.owner||options.agent!==undefined&&addr(options.agent)!==plan.agent)throw codedError('PREFLIGHT_FAILED','Config addresses differ from reviewed plan');
 const directory=externalStateDirectory(options.directory);
 externalStateDirectory(options.ownerKeystore);externalStateDirectory(options.agentKeystore);
 if(plan.tier==='Tier2'&&options.waitingApproved!==true)throw codedError('APPROVAL_REQUIRED','Separate waiting approval required');
 output.write(`Review the full ordered plan before confirming. Plan SHA-256: ${hash}\n`);
 const question=`Type exactly once to ${options.resume===true?'RESUME':'START'} this tier:\n${tierConfirmation(plan,hash)}\n`;
 let typed;
 if(dependencies.confirm)typed=await dependencies.confirm(question);
 else{const prompt=createInterface({input,output});try{typed=await prompt.question(question);}finally{prompt.close();}}
 if(typed!==tierConfirmation(plan,hash))throw codedError('APPROVAL_REQUIRED','Tier confirmation refused');
 const wallets=await walletFactory({...options,owner:plan.owner,agent:plan.agent});
 try{return await execute({planFile:file,directory,typedConfirmation:typed,resume:options.resume===true,walletFor:wallets.walletFor,recoverSender:wallets.recoverSender,scopeApproved:true,publicRpcApproved:true,broadcastApproved:true,signingApproved:true,waitingApproved:options.waitingApproved===true,rpc:rpcFactory({publicRpcApproved:true,broadcastApproved:true}),revision:()=>commit,head});}finally{wallets.close();}
}
