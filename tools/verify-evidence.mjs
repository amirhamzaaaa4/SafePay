// Re-checks every payment row in the published snapshots against the public Aevum testnet.
// Read-only: no wallet, keys, signing or installed packages. Usage: node tools/verify-evidence.mjs
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const RPC = 'https://rpc-test.qday.info';
const FILES = ['public-tier0.json', 'public-tier1a.json', 'public-tier1b.json', 'public-s04c-rerun.json'];
let id = 0;
async function rpc(method, params) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }), signal: AbortSignal.timeout(30000) });
      const body = await response.json();
      if (body.error) throw Error(body.error.message);
      return body.result;
    } catch (error) { if (attempt === 4) throw error; await new Promise(resolve => setTimeout(resolve, 1500)); }
  }
}
const logKey = log => [log.address, ...log.topics, log.data].join('|').toLowerCase();

if (Number(await rpc('eth_chainId', [])) !== 44005) throw Error('Unexpected chain');
let checked = 0, failed = 0;
for (const file of FILES) {
  const snapshot = JSON.parse(readFileSync(new URL('../web/data/' + file, import.meta.url), 'utf8'));
  if (createHash('sha256').update(JSON.stringify(snapshot.inputs)).digest('hex') !== snapshot.evidenceDigest) { console.log(file, 'DIGEST MISMATCH'); failed++; }
  let ok = 0;
  for (const row of snapshot.rows) {
    checked++;
    const receipt = await rpc('eth_getTransactionReceipt', [row.transactionHash]);
    const block = receipt && await rpc('eth_getBlockByNumber', [receipt.blockNumber, false]);
    const matches = receipt && receipt.status === '0x1' && receipt.blockHash === row.blockHash && block?.hash === row.blockHash &&
      receipt.logs.map(logKey).join('\n') === row.receipt.logs.map(logKey).join('\n');
    if (matches) ok++; else { failed++; console.log('  MISMATCH', row.scenario + '/' + row.model, row.transactionHash); }
  }
  console.log(file.padEnd(26), `${ok} of ${snapshot.rows.length} rows match the chain`);
}
console.log(failed ? `FAILED: ${failed} problem(s)` : `OK: all ${checked} published payment rows match chain 44005.`);
console.log('This checks transaction success, block hash and event logs. It does not check contract source code or setup transactions.');
process.exitCode = failed ? 1 : 0;
