// Read-only, sequential, checkpointed probe. No wallet, signer, faucet or broadcast path.
import { readFileSync, writeFileSync, mkdirSync, existsSync, openSync, closeSync, unlinkSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createReadClient, OFFICIAL_RPC } from './lib/rpc-read-client.mjs';
import { runTokenProbe, TOKEN, OWNER, PINNED_BLOCK } from './lib/token-probe-core.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
if (args.includes('--help')) { console.log('node tools/probe-token.mjs [--diagnostic]\nRead-only official HTTPS RPC, block 4161683. Sequential, 30s per attempt, 45s per logical read, at most 3 attempts/read, 180s overall budget (earliest bound wins). Every attempt is checkpointed. --diagnostic uses a separate agent report; no official results are populated.'); process.exit(0); }
if (args.some(a => a !== '--diagnostic')) throw new Error('Unknown argument');
const require = createRequire(new URL('./toolchain/package.json', import.meta.url));
const { keccak256 } = require('js-sha3');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const evidence = resolve(root, 'docs/evidence'); mkdirSync(evidence, { recursive: true });
const path = resolve(evidence, args.includes('--diagnostic') ? 'token-probe-agent-connectivity.json' : 'token-probe.json');
const lockPath = path + '.lock'; let lock;
try { lock = openSync(lockPath, 'wx'); } catch { throw new Error('Probe report locked; do not run concurrent probes or remove a stale lock without investigation'); }
const report = {
  schema_version: 2, recorded_at: new Date().toISOString(), status: 'running', results: null,
  rpc: OFFICIAL_RPC, requested_block: PINNED_BLOCK, token: TOKEN, owner: OWNER,
  identified_implementation: null, identified_admin: null, f008_status: 'OPEN',
  reads: [], source_sha256: Object.fromEntries(['tools/probe-token.mjs', 'tools/lib/rpc-read-client.mjs', 'tools/lib/token-probe-core.mjs'].map(p => [p, sha256(readFileSync(resolve(root, p)))])),
  trust_assumption: 'Proxy admin and implementation behavior are external trust dependencies. Addresses do not identify real-world controllers. This probe alone cannot close F-008.',
};
function save() {
  const tmp = path + `.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(report, null, 2) + '\n', { flush: true }); renameSync(tmp, path);
}
try {
  if (existsSync(path)) {
    const previous = readFileSync(path); const history = resolve(evidence, 'token-probe-history'); mkdirSync(history, { recursive: true });
    const archived = resolve(history, sha256(previous) + '.json');
    if (!existsSync(archived)) writeFileSync(archived, previous, { flag: 'wx' });
    report.previous_report_sha256 = sha256(previous);
  }
  let lastProgress = null;
  const client = createReadClient({ onProgress: () => {
    save();
    const read = report.reads.at(-1), attempt = read?.attempts.at(-1);
    const text = attempt ? `${read.method} attempt ${attempt.number}: ${attempt.status}` : null;
    if (text && text !== lastProgress) { console.error(text); lastProgress = text; }
  } });
  report.reads = client.reads; report.limits = client.limits; save();
  await runTokenProbe({ client, keccak: keccak256, sha256, report, checkpoint: save });
  report.finished_at = new Date().toISOString(); save();
  console.log(JSON.stringify({ status: report.status, requested_block: PINNED_BLOCK, implementation: report.identified_implementation, admin: report.identified_admin, f008_status: report.f008_status, error: report.error, report: path }));
  if (report.status === 'blocked_or_incomplete') process.exitCode = 1;
} finally { closeSync(lock); unlinkSync(lockPath); }
