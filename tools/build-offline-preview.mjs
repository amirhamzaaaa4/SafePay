import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read = file => readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
let html = read('web/index.html');
const css = read('web/styles.css');
let script = read('web/app.mjs');
let publicScript = read('web/public-replay.mjs');
publicScript = read('web/replay-approval.mjs')+'\n'+publicScript.replace("import { assertReplayAttestation, APPROVED_REPLAYS } from './replay-approval.mjs';", '');
const data = read('web/data/local-replay.json').replaceAll('<', '\\u003c');
const campaignIndex = JSON.parse(read('web/data/public-campaigns.json'));
const publicData = JSON.stringify({index:campaignIndex,bundles:Object.fromEntries(campaignIndex.campaigns.map(c=>{if(!/^\/data\/public-(?:tier0|tier1a|tier1b|s04c-rerun)\.json$/.test(c.snapshot))throw Error('Unexpected offline campaign file');return [c.id,JSON.parse(read('web'+c.snapshot))];}))}).replaceAll('<', '\\u003c');
script = script.replace("  const response = await fetch('/data/local-replay.json'); if (!response.ok) throw new Error('Evidence file unavailable');\n  bundle = await response.json();", "  bundle = JSON.parse(document.getElementById('embedded-evidence').textContent);");
publicScript = publicScript.replace(/\/\/ BEGIN_NETWORK_LOADER[\s\S]*?\/\/ END_NETWORK_LOADER/, '').replace('const views=await loadPublicCampaigns();', "const embedded=JSON.parse(document.getElementById('embedded-public-campaigns').textContent);const views=publicCampaignViews(embedded.index,embedded.bundles);");
if ([script,publicScript].some(s=>/\bfetch\s*\(/.test(s))) throw new Error('Offline preview must not make a network request');
const digest = content => createHash('sha256').update(content).digest('base64');
const policy = `default-src 'none'; script-src ${[script,publicScript,data,publicData].map(s=>`'sha256-${digest(s)}'`).join(' ')}; style-src 'sha256-${digest(css)}'; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`;
html = html.replace(/content="default-src[^\"]*"/, `content="${policy}"`)
  .replace('<link rel="stylesheet" href="/styles.css">', `<style>${css}</style>`)
  .replace('<script type="module" src="/app.mjs"></script>', `<script id="embedded-evidence" type="application/json">${data}</script><script type="module">${script}</script>`)
  .replace('<script type="module" src="/public-replay.mjs"></script>', `<script id="embedded-public-campaigns" type="application/json">${publicData}</script><script type="module">${publicScript}</script>`)
  .replace('href="/"', 'href="./offline-preview.html"').replace('href="/data/local-replay.json"', 'href="./data/local-replay.json"').replace('href="/data/public-replay.json"', 'href="./data/public-replay.json"');
writeFileSync('web/offline-preview.html', html);
console.log('Built web/offline-preview.html: embedded local evidence, no network requests, hashed inline scripts/styles.');
