// Read-only tracked-file inventory. Proposals only: no redaction, Git mutation or history rewrite.
import { readFileSync, realpathSync } from 'node:fs';
import { join, relative, isAbsolute } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT } from './review/core.mjs';
export function inspectPublicationText(path,text,{identifiers=[],publicAccounts=[]}={}){
 const groups=new Map();
 for(const [index,line] of text.split(/\r?\n/).entries()){
  const types=[];
  if(/\b[A-Za-z]:[\\/]+/.test(line)||/\\\\[A-Za-z0-9_.-]+\\[A-Za-z0-9_.$-]+/.test(line))types.push('absolute_windows_path');
  if(line.includes('@')&&/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(line))types.push('email_address');
  if(identifiers.some(s=>s.length>=4&&line.toLowerCase().includes(s.toLowerCase())))types.push('owner_name_or_handle');
  if(/(?:\bdate of birth\b|\bcountry of residence\b|\bnationality\b|\bCQUniversity\b|\+61[ .-]?[2-478](?:[ .-]?\d){8})/i.test(line))types.push('personal_profile_or_phone');
  if(publicAccounts.some(s=>line.toLowerCase().includes(s.toLowerCase())))types.push('owner_linked_public_testnet_account');
  for(const type of types){if(!groups.has(type))groups.set(type,[]);groups.get(type).push(index+1);}
 }
 if(!groups.size)return null;
 const findings=[...groups].map(([category,lines])=>({category,lines})),proposals=[];
 if(groups.has('absolute_windows_path'))proposals.push(path.startsWith('docs/evidence/')?'Preserve raw bytes/hashes privately; propose excluding machine-specific raw diagnostics or publishing a separately labelled sanitized derivative. Do not silently edit cited evidence.':'Replace machine-specific paths with relative paths or <repo-root>/<external-state-root>; retain clearly generic Windows examples where useful.');
 if(groups.has('email_address')||groups.has('personal_profile_or_phone'))proposals.push('Retain synthetic/example contacts; propose removal or a public alias for private contact/profile details in editable prose. Preserve required third-party notices and immutable evidence separately. Owner decides before publication.');
 if(groups.has('owner_name_or_handle'))proposals.push(path==='LICENSE'||path.includes('LICENSE-DECISION')?'Intentional owner-approved authorship/licence attribution: retain unless the owner explicitly revises it.':'Confirm intentional author attribution; propose removing incidental local usernames/handles from working notes before publication.');
 if(groups.has('owner_linked_public_testnet_account'))proposals.push('Public-chain provenance, not a secret key. Keep required receipt/address evidence intact with owner consent; removing prose cannot erase on-chain identity links.');
 return {path,findings,proposals};
}
export function publicationInventory({candidateFiles=[]}={}){
 const tracked=execFileSync('git',['ls-files','-z'],{cwd:ROOT,encoding:'utf8'}).split('\0').filter(Boolean),authors=execFileSync('git',['log','--format=%aN%x00%aE%x00%cN%x00%cE'],{cwd:ROOT,encoding:'utf8'}).split(/[\0\r\n]/).filter(Boolean);
 const licence=readFileSync(join(ROOT,'LICENSE'),'utf8'),name=licence.match(/Copyright \(c\) \d{4} (.+)/)?.[1]?.trim()??'',identifiers=[...new Set([name,...authors.filter(s=>!s.includes('@')),...authors.filter(s=>s.includes('@')).map(s=>s.split('@')[0])])].filter(Boolean),publicAccounts=new Set();
 const probe=JSON.parse(readFileSync(join(ROOT,'docs/evidence/token-probe.json'),'utf8'));if(probe.owner)publicAccounts.add(probe.owner.toLowerCase());
 for(const file of ['public-tier0.json','public-tier1a.json','public-tier1b.json','public-s04c-rerun.json']){
  const snapshot=JSON.parse(readFileSync(join(ROOT,'web/data',file),'utf8'));for(const row of snapshot.rows)if(row.receipt?.from)publicAccounts.add(row.receipt.from.toLowerCase());
 }
 const scan=paths=>{const matches=[],unread=[];for(const path of paths){
  // A tracked key/keystore would be a publication blocker: list its name, never open it.
  if(/(?:^|\/)(?:\.env(?:\..*)?|[^/]+\.(?:key|p12|pfx)|[^/]*(?:keystore|wallet-v3)[^/]*\.json)$/i.test(path)){unread.push({path,reason:'Potential secret-bearing file; not opened'});continue;}
  const target=realpathSync(join(ROOT,path)),rel=relative(realpathSync(ROOT),target);if(rel.startsWith('..')||isAbsolute(rel)){unread.push({path,reason:'Path outside repository; not opened'});continue;}
  const bytes=readFileSync(target);let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{unread.push({path,reason:'Non-UTF-8/binary needs separate manual review'});continue;}
  const finding=inspectPublicationText(path,text,{identifiers,publicAccounts:[...publicAccounts]});if(finding)matches.push(finding);
 }return {scanned:paths.length,matches,unread};};
 return {schema:1,scope:'All tracked working-tree files; separate listed untracked publication candidates. Values are not copied into this inventory.',tracked:scan(tracked),candidates:scan(candidateFiles.filter(p=>!tracked.includes(p))),history:{author_identity_present:authors.length>0,note:'File redactions do not remove Git author/committer identity or earlier blobs. Any history/publication decision requires owner approval; nothing was rewritten.'},redactionsApplied:false,limitations:'Pattern inventory plus known author/profile/account identifiers. Review listed proposals and any unread files before publication; this is not proof that no other personal context exists.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){if(process.argv.length!==2)throw Error('No arguments accepted');console.log(JSON.stringify(publicationInventory(),null,2));}
