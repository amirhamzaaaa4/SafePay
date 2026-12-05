import { codedError } from './safe-errors.mjs';
import { GAS_CAP } from './gas-ledger.mjs';
export const ceilingId=(hash,key,step)=>`ceiling/${hash}/${key}/${step}`;
export async function tierGasPreflight(plan,hash,ledger,rpc){
 const quoted=BigInt(await rpc('eth_gasPrice')),price=quoted*2n;if(quoted<=0n)throw codedError('GAS_CAP_EXCEEDED','Invalid gas price');
 const reservations={};let totalGas=0n;
 for(const job of plan.jobs){
  const steps=[['deploy',plan.gasCeilings.deployment[job.deploymentModel]],...job.setupTemplate.map((a,i)=>[`setup-${i}`,plan.gasCeilings.setup]),...job.paymentTemplate.map((a,i)=>[`payment-${i}`,plan.gasCeilings.payment])];
  for(const [step,gas] of steps){totalGas+=BigInt(gas);reservations[ceilingId(hash,job.key,step)]=(BigInt(gas)*price).toString();}
 }
 const current=await ledger.snapshot();let proposed=0n;
 for(const id of new Set([...Object.keys(current.entries),...Object.keys(reservations)])){const old=BigInt(current.entries[id]??0),next=BigInt(reservations[id]??0);proposed+=old>next?old:next;}
 if(proposed>GAS_CAP)throw codedError('GAS_CAP_EXCEEDED','Worst-case tier gas exceeds cumulative 0.5 tQDAY cap');
 const reserved=await ledger.reserveMany(reservations);
 return {kind:'worst_case_ceiling_preflight_not_measured_cost',quotedGasPrice:quoted.toString(),gasPriceCeiling:price.toString(),totalTierGasCeilings:totalGas.toString(),tierCostCeiling:(totalGas*price).toString(),cumulativeReserved:reserved.totalReserved,cap:GAS_CAP.toString()};
}
