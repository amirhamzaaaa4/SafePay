// Offline only: local compiler, public address configuration, no RPC or key loader.
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cleanRevision } from './core.mjs';
import { externalStateDirectory } from './state-path.mjs';
import { buildTierPlan, writeTierPlan } from './tier.mjs';
import { buildLocally } from './local-build.mjs';
export function worstTierGas(plan){return plan.jobs.reduce((sum,j)=>sum+BigInt(plan.gasCeilings.deployment[j.deploymentModel])+BigInt(j.setupTemplate.length)*BigInt(plan.gasCeilings.setup)+BigInt(j.paymentTemplate.length)*BigInt(plan.gasCeilings.payment),0n);}
export function generateSplitPlans({directory,owner,agent,addresses,gasPriceWei,includeTier0=false,revision=cleanRevision,build=buildLocally}){
 if(!/^[1-9][0-9]*$/.test(String(gasPriceWei)))throw Error('Positive owner-supplied gas price in wei required');
 const root=externalStateDirectory(directory),commit=revision(),cache=new Map();mkdirSync(root,{recursive:true});const output=mkdtempSync(join(root,'split-plans-'));
 const cachedBuild=(o,d,m,options)=>{if(!cache.has(m))cache.set(m,build(o,d,m,options));return cache.get(m);};
 const summaries=(includeTier0?['Tier0','Tier1A','Tier1B']:['Tier1A','Tier1B']).map(tier=>{
  const plan=buildTierPlan({tier,owner,agent,addresses,stateDirectory:output,revision:()=>commit,build:cachedBuild}),file=join(output,tier+'.json'),hash=writeTierPlan(file,plan),gas=worstTierGas(plan);
  return {tier,file,planSHA256:hash,vaultCount:plan.vaultCount,transactionCount:plan.totalTransactions,fundingUnits:plan.totalFundingUnits,gasCeilings:gas.toString(),suppliedGasPriceWei:String(gasPriceWei),gasPriceCeilingWei:(BigInt(gasPriceWei)*2n).toString(),worstCaseNativeWei:(gas*BigInt(gasPriceWei)*2n).toString()};
 });
 return {kind:'offline_plan_proposals_not_execution',commit,plans:summaries,totalFundingUnits:summaries.reduce((n,p)=>n+BigInt(p.fundingUnits),0n).toString(),combinedWorstCaseNativeWei:summaries.reduce((n,p)=>n+BigInt(p.worstCaseNativeWei),0n).toString(),nativeCapWei:'500000000000000000',rpcCalls:0,keysLoaded:false,ledgerWrites:false,scopeApproval:'pending',results:null};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2);if(![6,7].includes(args.length)||args[0]!=='--config'||args[2]!=='--state-dir'||args[4]!=='--gas-price-wei'||args.length===7&&args[6]!=='--include-tier0')throw Error('Usage: --config PUBLIC_ADDRESS_JSON --state-dir ABSOLUTE_EXTERNAL_DIR --gas-price-wei QUOTE [--include-tier0]');
 const config=JSON.parse(readFileSync(externalStateDirectory(args[1]),'utf8'));if(Object.keys(config).some(k=>!['owner','agent','addresses'].includes(k)))throw Error('Public address config only; no secrets');
 console.log(JSON.stringify(generateSplitPlans({...config,directory:args[3],gasPriceWei:args[5],includeTier0:args.includes('--include-tier0')}),null,2));
}
