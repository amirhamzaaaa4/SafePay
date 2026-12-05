// SKIPPED by default. Requires separately approved install AND offline throwaway signing test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { ROOT, sha, inspectSignedLegacy } from '../review/core.mjs';
import { externalStateDirectory } from '../review/state-path.mjs';
import { freshTestnetKey, keyAddress } from '../review/keystore.mjs';
import { loadReviewedViem, forbiddenTransportPath } from '../review/viem-utilities.mjs';
test('APPROVAL REQUIRED: real viem legacy sign/recover without transports',{skip:process.env.SAFEPAY_APPROVED_VIEM_TEST!=='1'?'Requires approved lockfile, installation and offline signing test':false},async()=>{
 let key;
 try{
  const approvalPath=externalStateDirectory(process.env.SAFEPAY_VIEM_APPROVAL_FILE),approval=JSON.parse(readFileSync(approvalPath,'utf8'));
  assert.equal(approval.candidate,'viem@2.58.6');for(const flag of ['packageApproved','lockfileApproved','installApproved','throwawaySigningTestApproved'])assert.equal(approval[flag],true);
  assert.equal(approval.approvedLockSha256,sha(readFileSync(join(ROOT,'tools/toolchain/package-lock.json'))));
  const utilities=loadReviewedViem();assert.equal(utilities.loadedModules.some(forbiddenTransportPath),false);
  key=freshTestnetKey();const address=keyAddress(key),account=utilities.privateKeyToAccount('0x'+key.toString('hex'));
  const expected={chainId:44005,type:0,from:address,to:address,data:'0x',value:'0',nonce:'0',gas:'21000',gasPrice:'1'};
  const raw=await account.signTransaction({chainId:44005,type:'legacy',to:address,data:'0x',value:0n,nonce:0,gas:21000n,gasPrice:1n});
  const parsed=utilities.parseTransaction(raw);assert.equal(parsed.type,'legacy');assert.equal(Number(parsed.chainId),44005);assert.ok([88045n,88046n].includes(BigInt(parsed.v)));
  const tx=await inspectSignedLegacy(raw,expected,r=>utilities.recoverTransactionAddress({serializedTransaction:r}));assert.equal(tx.from,address);assert.equal(tx.type,0);
  // No RPC transport, no broadcast, no key/signature persistence.
  assert.equal(utilities.loadedModules.some(forbiddenTransportPath),false);
  writeFileSync(join(dirname(approvalPath),'integration-result.json'),JSON.stringify({kind:'offline_ephemeral_key_test',viem:'2.58.6',legacy:true,chainId:44005,v:BigInt(parsed.v).toString(),recoveredSenderMatches:true,forbiddenModules:utilities.loadedModules.filter(forbiddenTransportPath),loadedModuleCount:utilities.loadedModules.length,publicRpcCalls:0,broadcasts:0,keyOrRawSignatureStored:false,lockSha256:approval.approvedLockSha256},null,2)+'\n',{flag:'wx'});
 }catch{throw Error('Approved viem integration failed; sensitive details excluded');}finally{key?.fill(0);}
});
