import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const files = new Map([
  ['/', ['web/index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['web/index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['web/styles.css', 'text/css; charset=utf-8']],
  ['/app.mjs', ['web/app.mjs', 'text/javascript; charset=utf-8']],
  ['/public-replay.mjs', ['web/public-replay.mjs', 'text/javascript; charset=utf-8']],
  ['/replay-approval.mjs', ['web/replay-approval.mjs', 'text/javascript; charset=utf-8']],
  ['/data/public-replay.json', ['web/data/public-replay.json', 'application/json; charset=utf-8']],
  ['/data/public-campaigns.json', ['web/data/public-campaigns.json', 'application/json; charset=utf-8']],
  ['/data/public-tier0.json', ['web/data/public-tier0.json', 'application/json; charset=utf-8']],
  ['/data/public-tier1a.json', ['web/data/public-tier1a.json', 'application/json; charset=utf-8']],
  ['/data/public-tier1b.json', ['web/data/public-tier1b.json', 'application/json; charset=utf-8']],
  ['/data/public-s04c-rerun.json', ['web/data/public-s04c-rerun.json', 'application/json; charset=utf-8']],
  ['/data/local-replay.json', ['web/data/local-replay.json', 'application/json; charset=utf-8']],
]);
export async function handlePreview(req, res) {
  const route = new URL(req.url, 'http://127.0.0.1:4173').pathname;
  const file = files.get(route);
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
  if (!file) { res.writeHead(404); res.end('Not found'); return; }
  try { const bytes = await readFile(file[0]); res.writeHead(200, { 'Content-Type': file[1] }); res.end(req.method === 'HEAD' ? undefined : bytes); }
  catch { res.writeHead(503); res.end('Preview data is not available. Run local checks and build-local-replay first.'); }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=createServer(handlePreview);server.listen(4173,'127.0.0.1',()=>console.log('SafePay localhost preview: recorded evidence only'));
}
