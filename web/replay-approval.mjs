// Closed approval set from the owner's 5 December 2026 chat instruction.
// Recorded human decisions relaying an AI-assisted review; not signatures or an audit.
export const APPROVED_REPLAYS=Object.freeze([
 {tier:'Tier0',sourceCommit:'3c5cda0d694262c76b9f9213088b3db52b135677',planSHA256:'43ac60a1c7343e128b2d4c985efad5f0d7e4c0ca10e122bfc334d33d38b848c3',evidenceDigest:'3ac1d0aa987027061c41378ce1316160a3605d1ff5631fb105c99e83ce300e90'},
 {tier:'Tier1A',sourceCommit:'3c5cda0d694262c76b9f9213088b3db52b135677',planSHA256:'4b7fee172e3f86d6fa966f8bbd34237e6c29be5a89be55e78b8ba0e460d58ae4',evidenceDigest:'d4ecb58c9651fca84e752760bc2b45beb00c035a8f3cdc33b25e081514888b20'},
 {tier:'Tier1B',sourceCommit:'3c5cda0d694262c76b9f9213088b3db52b135677',planSHA256:'2f437cb5b27e0489179403b8bb2880723b4310bb8c81a7092c0fd1a1cfab6aca',evidenceDigest:'63760ce2ca2b6546f14a667a7863f65b4f68716ee6d96fb7a9584fbe4820d790'},
 {tier:'Tier1A-S04C-Rerun',sourceCommit:'998fd8962f0c540bad84612c05cd5120eaa10917',planSHA256:'306cab96a0c89b7f367d7f06355c4296c213e83ab8f3d2b49f49e8c6417e5492',evidenceDigest:'0cd80ffb4bb545065d7534b890ff8b473379bcef2004c053ac015e0a41083125'}
].map(x=>Object.freeze({...x,chainId:44005})));
const fields=['tier','sourceCommit','planSHA256','evidenceDigest','chainId'];
export function requireApprovedReplay(binding){
 const approved=APPROVED_REPLAYS.find(a=>fields.every(f=>a[f]===binding?.[f]));
 if(!approved)throw Error('Digest or replay identity is outside the four owner-approved records');
 return approved;
}
export function replayAttestation(binding){
 return {schema:1,kind:'owner_chat_replay_approval',...requireApprovedReplay(binding),ownerValidated:true,reviewerValidated:true,reviewerType:'AI-assisted',professionalAudit:false,approvalDate:'2026-12-05',provenance:'Owner approved these exact digests in chat and relayed AI-assisted reviewer approval: byte-identical rebuild and 40/40 rows matched chain 44005. This records that report; no professional audit or cryptographic signature is claimed.'};
}
export function assertReplayAttestation(record,binding){
 requireApprovedReplay(binding);
 if(!record||record.schema!==1||record.kind!=='owner_chat_replay_approval'||record.ownerValidated!==true||record.reviewerValidated!==true||record.reviewerType!=='AI-assisted'||record.professionalAudit!==false||record.approvalDate!=='2026-12-05'||!fields.every(f=>record[f]===binding[f]))throw Error('Attestation does not bind the exact owner-approved replay');
 return true;
}
