// Offline proposal only. Reads original evidence and ledger; never loads a wallet or calls RPC.
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cleanRevision } from './core.mjs';
import { codedError, printSafeFailure } from './safe-errors.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { GasLedger, GAS_CAP } from './gas-ledger.mjs';
import { buildLocally } from './local-build.mjs';
import { worstTierGas } from './generate-tier-plans.mjs';
import { S04C_RERUN_TIER, S04C_PRIOR_RESERVED_WEI, readS04cRerunOrigin, buildTierPlan, writeTierPlan } from './tier.mjs';

export async function generateS04cRerun({originalPlanFile,originalRunDirectory,directory,gasPriceWei,revision=cleanRevision,build=buildLocally}){
 if(!/^[1-9][0-9]*$/.test(String(gasPriceWei)))throw codedError('PREFLIGHT_FAILED','Positive owner-supplied gas price in wei required');
 directory=externalStateDirectory(directory);
 const {original,replacement}=readS04cRerunOrigin({originalPlanFile,originalRunDirectory,ledgerDirectory:directory});
 const commit=revision(),ledger=await new GasLedger(directory).snapshot(),prior=BigInt(ledger.totalReserved);
 if(prior<BigInt(S04C_PRIOR_RESERVED_WEI))throw codedError('GAS_CAP_EXCEEDED','Original 0.4095 tQDAY reservations must remain in the shared ledger');
 const plan=buildTierPlan({tier:S04C_RERUN_TIER,owner:original.owner,agent:original.agent,addresses:original.addresses,replacement,stateDirectory:directory,revision:()=>commit,build});
 if(['creationHash','bytecodeHash','runtimeHash'].some(k=>plan.deployments.C[k]!==original.deployments.C[k]))throw codedError('PREFLIGHT_FAILED','Rerun contract bytecode differs from the original model C');
 const gas=worstTierGas(plan),price=BigInt(gasPriceWei)*2n,cost=gas*price;
 if(prior+cost>GAS_CAP)throw codedError('GAS_CAP_EXCEEDED','S04/C rerun ceiling exceeds remaining shared budget');
 const output=mkdtempSync(join(directory,'s04c-rerun-plan-')),file=join(output,S04C_RERUN_TIER+'.json'),planSHA256=writeTierPlan(file,plan);
 return {kind:'offline_s04c_rerun_proposal_not_execution',file,planSHA256,commit,tier:plan.tier,runDirectory:join(directory,`${plan.tier}-${planSHA256}`),vaultCount:plan.vaultCount,transactionCount:plan.totalTransactions,fundingUnits:plan.totalFundingUnits,totalGasCeilings:gas.toString(),suppliedGasPriceWei:String(gasPriceWei),gasPriceCeilingWei:price.toString(),worstCaseNativeWei:cost.toString(),priorReservedWei:prior.toString(),cumulativeCeilingWei:(prior+cost).toString(),remainingBeforeRerunWei:(GAS_CAP-prior).toString(),capWei:GAS_CAP.toString(),replacement,ledgerWrites:false,originalEvidenceWrites:false,rpcCalls:0,keysLoaded:false,results:null};
}
export function parseRerunArguments(argv){
 const flags={'--original-plan':'originalPlanFile','--original-run-dir':'originalRunDirectory','--state-dir':'directory','--gas-price-wei':'gasPriceWei'},options={};
 if(argv.length!==8)throw codedError('PREFLIGHT_FAILED','Four S04/C rerun arguments required');
 for(let i=0;i<argv.length;i+=2){const key=flags[argv[i]],value=argv[i+1];if(!Object.hasOwn(flags,argv[i])||options[key]!==undefined||!value||value.startsWith('--'))throw codedError('PREFLIGHT_FAILED','Unknown, duplicate or incomplete S04/C rerun argument');options[key]=value;}
 if(Object.keys(options).length!==4)throw codedError('PREFLIGHT_FAILED','All S04/C rerun arguments required');
 return options;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(JSON.stringify(await generateS04cRerun(parseRerunArguments(process.argv.slice(2))),null,2));}
 catch(error){printSafeFailure(error);process.exitCode=1;}
}
