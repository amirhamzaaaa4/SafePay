import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { publicCampaignViews, renderPublicCampaigns, loadPublicCampaigns, publicJudgeView, publicSuiteFigures, formatPublicUnits } from '../../web/public-replay.mjs';
import { handlePreview } from '../serve-preview.mjs';
import { inspectPublicationText } from '../audit-publication.mjs';
import { exportFinalReplays } from '../build-final-replays.mjs';
import { APPROVED_REPLAYS, replayAttestation, assertReplayAttestation, requireApprovedReplay } from '../../web/replay-approval.mjs';
import { execFileSync } from 'node:child_process';
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const index=read('web/data/public-campaigns.json'),bundles=Object.fromEntries(index.campaigns.map(c=>[c.id,read('web'+c.snapshot)]));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

test('four exports have independent input digests, commits, coverage and explicit digest-bound approvals',()=>{
 assert.deepEqual(index.campaigns.map(c=>c.id),['tier0','tier1a','tier1b','s04c-rerun']);const views=publicCampaignViews(index,bundles);assert.equal(views.length,4);assert.deepEqual(views.map(v=>v.coverage.fixtures.length),[6,18,12,1]);
 for(const entry of index.campaigns){const b=bundles[entry.id];assert.equal(sha(Buffer.from(JSON.stringify(b.inputs))),entry.evidenceDigest);assert.equal(sha(readFileSync('web'+entry.snapshot)),entry.snapshotSHA256);assert.ok(b.results);assert.equal(b.validation.ownerValidated,true);assert.equal(b.validation.reviewerValidated,true);assert.equal(b.validation.reviewerType,'AI-assisted');assert.equal(b.validation.professionalAudit,false);assertReplayAttestation(b.validation,b);for(const suite of b.coverage.bySuite)if(suite.unverified||suite.unknown)assert.equal(suite.completeTotal,null);assert.equal(b.sourceCommit,entry.id==='s04c-rerun'?'998fd8962f0c540bad84612c05cd5120eaa10917':'3c5cda0d694262c76b9f9213088b3db52b135677');}
});
test('original S04/C is unverified funding only; follow-up preserves the original and records settled then blocked',()=>{
 const original=bundles.tier1a,follow=bundles['s04c-rerun'];assert.equal(original.coverage.fixtures.find(f=>f.key==='S04/C').status,'unverified');const rows=original.rows.filter(r=>r.scenario==='S04'&&r.model==='C');assert.equal(rows.length,1);assert.equal(rows[0].recordedClassification,'terminal_unverified');assert.deepEqual(follow.rows.map(r=>r.recordedClassification),['settled','blocked']);assert.equal(follow.followUp.originalPlanSHA256,original.planSHA256);assert.equal(follow.followUp.originalCommit,original.sourceCommit);assert.notEqual(follow.sourceCommit,original.sourceCommit);
});
test('S17 is a known limit and shared controls never become an invented C advantage',()=>{
 assert.deepEqual(bundles.tier1a.rows.filter(r=>r.scenario==='S17').map(r=>[r.model,r.recordedClassification]),[['A','settled'],['B','settled'],['C','settled']]);for(const scenario of ['S11','S12','S20'])assert.deepEqual(bundles.tier1b.rows.filter(r=>r.scenario===scenario).map(r=>[r.model,r.recordedClassification]),[['A','blocked'],['B','blocked'],['C','blocked']]);
});
test('separate denominators retain original uncertainty and incomplete suites never get totals',()=>{
 const views=publicCampaignViews(index,bundles);assert.deepEqual(views[1].coverage.bySuite.map(s=>[s.suite,s.denominator,s.unverified]),[['interface_comparison',9,0],['capability_difference',6,1],['limitation',3,0]]);assert.deepEqual(views[3].coverage.bySuite.map(s=>[s.denominator,s.unverified]),[[1,0]]);assert.ok(views.every(v=>v.results!==null));assert.equal(views[1].coverage.bySuite[1].completeTotal,null);assert.equal(publicSuiteFigures(views[1])[1].models,null);assert.equal(Object.hasOwn(views,'pooledTotal'),false);
 const forged=structuredClone(bundles.tier0);forged.coverage.bySuite[0].completeTotal={gross_unauthorised_loss_units:'999'};assert.throws(()=>publicJudgeView(forged),/inconsistent/);
});
for(const field of ['sourceCommit','planSHA256','evidenceDigest','tier'])test('campaign viewer refuses mixed '+field,()=>{
 const changed=structuredClone(bundles);changed.tier0[field]='wrong';assert.throws(()=>publicCampaignViews(index,changed),/provenance/);
});
test('viewer refuses hiding original uncertainty or detaching the follow-up link',()=>{
 const changed=structuredClone(bundles);changed.tier1a.coverage.fixtures.find(f=>f.key==='S04/C').status='diagnostic_observed';assert.throws(()=>publicCampaignViews(index,changed),/unverified/);
 const badLink=structuredClone(bundles);badLink['s04c-rerun'].followUp.originalFixtureEvidenceSHA256='a'.repeat(64);assert.throws(()=>publicCampaignViews(index,badLink),/bind original/);
});
test('viewer refuses unapproved result figures',()=>{
 const changed=structuredClone(bundles);changed['s04c-rerun'].validation.ownerValidated=false;assert.throws(()=>publicCampaignViews(index,changed),/Unapproved/);
});
test('loader reads only the fixed same-origin index and four JSON files',async()=>{
 const requests=[];const views=await loadPublicCampaigns(async file=>{requests.push(file);return {ok:true,json:async()=>file==='/data/public-campaigns.json'?index:bundles[index.campaigns.find(c=>c.snapshot===file).id]};});assert.equal(views.length,4);assert.deepEqual(requests,['/data/public-campaigns.json',...index.campaigns.map(c=>c.snapshot)]);
});
test('loader rejects an external URL before requesting it',async()=>{
 const changed=structuredClone(index);changed.campaigns[0].snapshot='https://example.invalid/rpc';const requests=[];await assert.rejects(loadPublicCampaigns(async file=>{requests.push(file);return {ok:true,json:async()=>changed};}),/fixed local/);assert.deepEqual(requests,['/data/public-campaigns.json']);
});
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.ownText='';}
 set textContent(value){this.ownText=String(value);this.children=[];}get textContent(){return this.ownText+this.children.map(c=>c.textContent).join('\n');}
 set innerHTML(value){throw Error('HTML injection is forbidden');}
 append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=[...nodes];this.ownText='';}setAttribute(k,v){this.attributes[k]=v;}
}
test('judge rendering shows four cards, exact provenance and original-unverified/follow-up labels safely',()=>{
 const elements=Object.fromEntries(['public-status','public-rows','public-results'].map(id=>[id,new Element('div')])),doc={createElement:tag=>new Element(tag),getElementById:id=>elements[id]};const views=publicCampaignViews(index,bundles);views[0].title='<img src=x onerror=unsafe>';renderPublicCampaigns(views,doc);const body=elements['public-rows'];assert.equal(body.children.length,4);assert.ok(body.children.every(n=>n.className==='campaign-card'));const text=body.textContent;for(const c of index.campaigns){assert.ok(text.includes(c.sourceCommit));assert.ok(text.includes(c.evidenceDigest));}assert.ok(text.includes('S04/C ORIGINAL UNVERIFIED'));assert.ok(text.includes('SEPARATE FOLLOW-UP'));assert.ok(text.includes('attempts did not run'));assert.ok(text.includes('<img src=x onerror=unsafe>'));assert.ok(text.includes('Incomplete suite: no financial total'));assert.ok(text.includes('Not a professional audit'));assert.ok(text.includes('Gross unauthorised loss (tUSD8)'));assert.ok(elements['public-results'].textContent.includes('No pooled financial score'));
 const walk=n=>[n,...n.children.flatMap(walk)];assert.equal(walk(body).some(n=>n.tag==='img'),false);for(const a of walk(body).filter(n=>n.tag==='a'))assert.ok(a.href.startsWith('./data/public-')||/^https:\/\/explorer-test\.qday\.info\/tx\/0x[a-f0-9]{64}$/.test(a.href));
});
for(const route of ['/data/public-campaigns.json',...index.campaigns.map(c=>c.snapshot)])test('preview serves separate public route '+route,async()=>{
 let status,body,headers;await handlePreview({url:route,method:'GET'},{setHeader(){},writeHead(s,h){status=s;headers=h;},end(b){body=b;}});assert.equal(status,200);assert.equal(headers['Content-Type'],'application/json; charset=utf-8');assert.ok(JSON.parse(body));
});
test('preview never maps public state directories, validation files or key-like paths',async()=>{
 for(const route of ['/data/checkpoint.json','/keystores/owner-v3.json','/campaign-state/','/.env']){let status;await handlePreview({url:route,method:'GET'},{setHeader(){},writeHead(s){status=s;},end(){}});assert.equal(status,404);}
});
test('offline page embeds the four approved snapshots, with exact CSP hashes and no network loader',()=>{
 const html=readFileSync('web/offline-preview.html','utf8'),policy=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1],blocks=[...html.matchAll(/<(script|style)([^>]*)>([\s\S]*?)<\/\1>/g)];assert.ok(policy.includes("connect-src 'none'"));assert.doesNotMatch(html,/<script[^>]+src=/);assert.doesNotMatch(html,/\ufffd|\u001a/);
 for(const [,tag,attributes,body] of blocks){const hash=createHash('sha256').update(body).digest('base64');assert.ok(policy.includes('sha256-'+hash));if(tag==='script'&&attributes.includes('type="module"')){assert.doesNotMatch(body,/\bfetch(?:Impl)?\s*\(/);const syntax=spawnSync(process.execPath,['--check','--input-type=module'],{input:body,encoding:'utf8'});assert.equal(syntax.status,0,syntax.stderr);}}
 const embedded=JSON.parse(html.match(/<script id="embedded-public-campaigns" type="application\/json">([\s\S]*?)<\/script>/)[1]);assert.equal(publicCampaignViews(embedded.index,embedded.bundles).length,4);assert.deepEqual(embedded.index,index);assert.ok(Object.values(embedded.bundles).every(b=>b.results!==null&&b.validation.ownerValidated&&b.validation.reviewerValidated&&b.validation.professionalAudit===false));
});

test('judge page leads with public testnet evidence and labels the local replay separately',()=>{
 const html=readFileSync('web/index.html','utf8');assert.ok(html.includes('Aevum testnet 44005'));assert.ok(html.includes('OWNER + AI-ASSISTED REVIEW'));assert.ok(html.includes('LOCAL MOCK COMPARISON'));assert.ok(html.includes('LOCAL CALL REPLAY'));assert.ok(html.indexOf('id="public-title"')<html.indexOf('id="comparison-title"'));assert.doesNotMatch(html,/No public testnet transactions/);
});
test('new public snapshots contain no local Windows paths or account configuration',()=>{
 for(const c of index.campaigns){const text=readFileSync('web'+c.snapshot,'utf8');assert.doesNotMatch(text,/\b[A-Za-z]:\\|keystore|mnemonic|privateKey|ownerKeystore|agentKeystore/i);}
});
test('publication inventory reports every matching file/line without echoing values or applying redactions',()=>{
 const p=inspectPublicationText('docs/example.md','C:\\Users\\Example\\repo\nExample Builder\ncontact@example.invalid',{identifiers:['Example Builder']});assert.equal(p.path,'docs/example.md');assert.deepEqual(p.findings.map(f=>f.category),['absolute_windows_path','owner_name_or_handle','email_address']);assert.deepEqual(p.findings[0].lines,[1]);assert.equal(JSON.stringify(p).includes('contact@example.invalid'),false);assert.ok(p.proposals.length>0);assert.equal(inspectPublicationText('clean.txt','No identifying context'),null);
});
test('final exporter refuses a missing public source without creating output files',()=>{
 const root=mkdtempSync(join(tmpdir(),'safepay-final-empty-')),out=join(root,'output');assert.throws(()=>exportFinalReplays({campaignState:root,outDirectory:out}));assert.equal(existsSync(out),false);
});

for(const approved of APPROVED_REPLAYS)test('exact approval record binds '+approved.tier,()=>{
 const record=replayAttestation(approved);assertReplayAttestation(record,approved);assert.deepEqual(read('docs/approvals/public-replays/'+approved.tier+'.json'),record);
 for(const field of ['evidenceDigest','planSHA256','sourceCommit','tier','chainId']){const changed={...approved,[field]:field==='chainId'?1:'different'};assert.throws(()=>replayAttestation(changed),/outside/);assert.throws(()=>assertReplayAttestation({...record,[field]:changed[field]},approved),/bind/);}
 for(const field of ['ownerValidated','reviewerValidated'])assert.throws(()=>assertReplayAttestation({...record,[field]:false},approved),/bind/);
 assert.throws(()=>assertReplayAttestation({...record,professionalAudit:true},approved),/bind/);
});
test('a matching forged index cannot authorise an unapproved digest',()=>{
 const i=structuredClone(index),b=structuredClone(bundles);i.campaigns[0].evidenceDigest='f'.repeat(64);b.tier0.evidenceDigest='f'.repeat(64);b.tier0.validation.evidenceDigest='f'.repeat(64);assert.throws(()=>publicCampaignViews(i,b),/outside/);
});
test('displayed figures are separated by campaign, suite and model with exact token formatting',()=>{
 const views=publicCampaignViews(index,bundles),figures=views.map(publicSuiteFigures);
 assert.deepEqual(figures[0][0].models.map(m=>[m.model,m.gross_unauthorised_loss_units,m.task_scope_loss_units,m.blocked_requests,m.constrained_settlements]),[['A','10000','0','0','0'],['B','10000','0','0','0'],['C','0','0','0','1']]);
 assert.deepEqual(figures[1][0].models.map(m=>[m.gross_unauthorised_loss_units,m.blocked_requests,m.constrained_settlements]),[['20000','0','0'],['10000','1','0'],['0','0','2']]);
 assert.equal(figures[1][1].models,null);assert.equal(figures[1][1].completeTotal,null);
 assert.deepEqual(figures[1][2].models.map(m=>m.task_scope_loss_units),['10000','10000','10000']);
 assert.deepEqual(figures[2][0].models.map(m=>m.blocked_requests),['3','3','3']);assert.equal(figures[2][1].models[0].blocked_requests,'3');assert.equal(figures[3][0].models[0].blocked_requests,'1');
 assert.equal(formatPublicUnits('10000'),'0.01');assert.equal(formatPublicUnits('1'),'0.000001');assert.equal(formatPublicUnits('0'),'0');
 const changed=structuredClone(views[0]);changed.results.bySuite[0].cases[0].gross_unauthorised_loss_units='123';assert.throws(()=>publicSuiteFigures(changed),/do not match/);
});
