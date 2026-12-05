// Metadata-only proposal utility. NEVER installs or executes dependency code.
import { mkdtempSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT, sha } from './core.mjs';
export function prepareLockProposal(){
 const scratch=mkdtempSync(join(tmpdir(),'safepay-lock-proposal-')),source=join(ROOT,'tools/toolchain'),baseline={};
 for(const name of ['package.json','package-lock.json']){const bytes=readFileSync(join(source,name));baseline[name]=sha(bytes);writeFileSync(join(scratch,name),bytes,{flag:'wx'});}
 const pkg=JSON.parse(readFileSync(join(scratch,'package.json'),'utf8'));pkg.devDependencies.viem='2.58.6';writeFileSync(join(scratch,'package.json'),JSON.stringify(pkg,null,2)+'\n');
 for(const name of ['user.npmrc','global.npmrc'])writeFileSync(join(scratch,name),'',{flag:'wx'});
 return {scratch,baseline,candidate:'viem@2.58.6',packageInstall:false,scriptsEnabled:false,status:'prepared_offline_only'};
}
export function resolveLockProposal({metadataResolutionApproved=false}={}){
 if(!metadataResolutionApproved)throw Error('Explicit metadata-resolution flag required');
 const proposal=prepareLockProposal(),{scratch,baseline}=proposal;
 const candidates=[join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')];
 try{for(const path of execFileSync('where.exe',['npm.cmd'],{encoding:'utf8'}).trim().split(/\r?\n/))candidates.push(join(dirname(path),'node_modules/npm/bin/npm-cli.js'));}catch{}
 const cli=candidates.find(existsSync);if(!cli)throw Error('Local npm CLI unavailable');
 const keys=new Set(['SYSTEMROOT','WINDIR','SYSTEMDRIVE','COMSPEC','PATH','PATHEXT','TEMP','TMP']);
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>keys.has(k.toUpperCase())));env.NPM_CONFIG_UPDATE_NOTIFIER='false';
 const args=[cli,'install','--package-lock-only','--ignore-scripts','--no-audit','--no-fund','--registry=https://registry.npmjs.org','--fetch-retries=0','--fetch-timeout=15000','--cache',join(scratch,'cache'),'--userconfig',join(scratch,'user.npmrc'),'--globalconfig',join(scratch,'global.npmrc')];
 const result=spawnSync(process.execPath,args,{cwd:scratch,env,timeout:50000,maxBuffer:1024*1024,encoding:'utf8'});
 for(const [name,hash] of Object.entries(baseline))if(sha(readFileSync(join(ROOT,'tools/toolchain',name)))!==hash)throw Error('Actual toolchain manifest changed');
 if(existsSync(join(scratch,'node_modules')))throw Error('Unexpected package installation');
 const text=(result.stdout??'')+(result.stderr??'');
 if(result.status!==0)return {...proposal,status:'blocked_no_complete_lockfile',exitCode:result.status,dnsError:text.includes('ENOTFOUND')?'ENOTFOUND':null};
 const bytes=readFileSync(join(scratch,'package-lock.json')),lock=JSON.parse(bytes);
 if(lock.packages?.['node_modules/viem']?.version!=='2.58.6'||Object.entries(lock.packages).some(([path,p])=>path&&(!p.integrity||!p.resolved?.startsWith('https://registry.npmjs.org/'))))throw Error('Incomplete integrity-resolved lock proposal');
 const destination=join(ROOT,'docs/dependency-proposals/viem-2.58.6-resolved');mkdirSync(destination);
 for(const name of ['package.json','package-lock.json'])writeFileSync(join(destination,name),readFileSync(join(scratch,name)),{flag:'wx'});
 const diff=spawnSync('git',['diff','--no-index','--',join(ROOT,'tools/toolchain/package-lock.json'),join(scratch,'package-lock.json')],{encoding:'utf8',maxBuffer:8*1024*1024});
 if(![0,1].includes(diff.status))throw Error('Lockfile diff unavailable');
 writeFileSync(join(destination,'package-lock.diff'),diff.stdout,{flag:'wx'});
 return {...proposal,status:'lock_resolved_pending_dependency_and_lifecycle_review',destination,lockfileSHA256:sha(bytes),hasInstallScript:Object.entries(lock.packages).filter(([,p])=>p.hasInstallScript).map(([name])=>name),installationApproved:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const args=process.argv.slice(2);if(args.length!==1||!['--prepare-only','--resolve-metadata-only'].includes(args[0]))throw Error('Explicit proposal mode required');
 console.log(JSON.stringify(args[0]==='--prepare-only'?prepareLockProposal():resolveLockProposal({metadataResolutionApproved:true}),null,2));
 }catch{console.log(JSON.stringify({status:'proposal_refused',packageInstall:false,scriptsEnabled:false}));process.exitCode=1;}
}
