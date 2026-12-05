// Pinned LOCAL fork simulation. Fixed Forge test command; no signer or broadcast options.
import { readFileSync, writeFileSync, mkdirSync, existsSync, openSync, closeSync, unlinkSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkForkPin } from './lib/fork-pin.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const require = createRequire(new URL('./toolchain/package.json', import.meta.url));
const { keccak256 } = require('js-sha3');
const probeBytes = readFileSync(resolve(root, 'docs/evidence/token-probe.json')), probe = JSON.parse(probeBytes);
const expectedBlockHash = '0xb6e7a3ad93541e0a0c10f39ea3d2a9db0393692248adf0ca979d7e4d817f061a';
if (probe.status !== 'identity_evidence_collected_pending_fork_review' || probe.requested_block !== 4161683 || probe.chain_id !== 44005 || probe.block_hash !== expectedBlockHash || probe.pin_rechecked !== true || probe.failures.length) throw new Error('Complete expected pinned probe evidence required');
if (probe.identified_implementation !== '0xd6be708f41b07b2f4a7b48889b8e16626e317597' || probe.identified_admin !== '0x6032e6e660d5c05846b7f305f8a186fa59c6fb88') throw new Error('Pinned token identities differ');
for (const role of ['implementation', 'admin']) {
  const slot = probe.storage_probes.find(p => p.family === 'zeppelinos_' + role);
  const getter = probe.view_probes.find(p => p.role === role);
  const expected = probe['identified_' + role];
  if (slot?.status !== 'success' || getter?.status !== 'success' || slot.address !== expected || getter.address !== expected || slot.value !== getter.value || probe.getter_storage_consistency[role] !== 'matches') throw new Error('Uncorroborated token identity');
}
for (const [path, hash] of Object.entries(probe.source_sha256)) if (sha(readFileSync(resolve(root, path))) !== hash) throw new Error('Probe source changed; rerun read-only probe first');
for (const [address, expected] of [[probe.token, probe.proxy_code.keccak256], [probe.identified_implementation, probe.implementation_code.keccak256]]) {
  const read = probe.reads.find(r => r.method === 'eth_getCode' && r.params[0].toLowerCase() === address.toLowerCase());
  if (!read || '0x' + keccak256(Buffer.from(read.result.slice(2), 'hex')) !== expected) throw new Error('Saved raw bytecode hash mismatch');
}
const compiler = resolve(root, '.tools/solc/solc-0.8.24.exe');
if (sha(readFileSync(compiler)) !== '580ee56b61bbcaad953117e1e4a0874d90e6af5cb4ce4359571d7da25f6620e9') throw new Error('Compiler checksum mismatch');
const sources = ['contracts/src/VaultControls.sol', 'contracts/src/SafePayVault.sol', 'contracts/src/BaselineVault.sol', 'contracts/test/helpers/TestBase.sol', 'contracts/test/fork/RealTokenFork.t.sol', 'contracts/foundry.toml', 'benchmark/scenarios.json', 'tools/check-fork.mjs', 'tools/lib/fork-pin.mjs', 'tools/lib/rpc-read-client.mjs'];
const hashes = Object.fromEntries(sources.map(p => [p, sha(readFileSync(resolve(root, p)))]));
const evidence = resolve(root, 'docs/evidence'), reportPath = resolve(evidence, 'fork-test-summary.json');
mkdirSync(evidence, { recursive: true });
const lockPath = reportPath + '.lock';
let lock;
try { lock = openSync(lockPath, 'wx'); } catch { throw new Error('Fork report locked; investigate concurrent process or stale lock before retrying'); }
try {
  if (existsSync(reportPath)) {
    const previous = readFileSync(reportPath), history = resolve(evidence, 'fork-history', sha(previous));
    mkdirSync(history, { recursive: true });
    for (const name of ['fork-test-summary.json', 'fork-tests.raw.txt', 'fork-tests.stderr.txt']) {
      const current = resolve(evidence, name), archive = resolve(history, name);
      if (!existsSync(current)) continue;
      const bytes = readFileSync(current);
      if (existsSync(archive)) { if (!readFileSync(archive).equals(bytes)) throw new Error('Fork history conflict; previous evidence not overwritten'); }
      else writeFileSync(archive, bytes, { flag: 'wx' });
    }
  }
  const report = { recorded_at: new Date().toISOString(), status: 'checking_pin_before', f008_status: 'OPEN_pending_pinned_fork_or_independent_review', results: null, local_simulation_only: true, remote_rpc_read_only: true, signing: false, broadcast: false, public_transfers: false, source_commit: null, probe_sha256: sha(probeBytes), requested_block: 4161683, recorded_probe_block_hash: expectedBlockHash, source_sha256: hashes, tests: [], forge_started: false, live_pin_before: null, live_pin_after: null };
  function save() {
    const tmp = reportPath + `.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(report, null, 2) + '\n', { flush: true }); renameSync(tmp, reportPath);
  }
  async function checkPin(phase) {
    let lastProgress;
    return checkForkPin({ expectedBlockHash, onProgress: state => {
      report[phase] = { ok: false, pending: true, ...state }; save();
      const read = state.reads.at(-1), attempt = read?.attempts.at(-1);
      const progress = attempt ? `${phase}: ${read.method} attempt ${attempt.number}: ${attempt.status}` : null;
      if (progress && progress !== lastProgress) { console.error(progress); lastProgress = progress; }
    } });
  }
  console.log('Checking pinned block 4161683. Read-only RPC: 30s attempts, up to 3, 45s/read, 60s/phase. Forge limit 180s; overall configured work <=300s plus local overhead. No signing or broadcast.');
  save();
  const livePinBefore = await checkPin('live_pin_before'); report.live_pin_before = livePinBefore;
  report.forge_started = livePinBefore.ok; report.status = livePinBefore.ok ? 'running_local_fork' : 'blocked_before_fork'; save();
  const run = livePinBefore.ok ? spawnSync(resolve(root, 'tools/toolchain/node_modules/@foundry-rs/forge-win32-amd64/bin/forge.exe'), ['test', '--offline', '--match-path', 'test/fork/RealTokenFork.t.sol', '--json'], { cwd: resolve(root, 'contracts'), env: { ...process.env, SAFEPAY_RUN_FORK: 'true' }, encoding: 'utf8', timeout: 180000, maxBuffer: 16 * 1024 * 1024 }) : { status: null, error: { code: 'PIN_PREFLIGHT_FAILED' }, stdout: '', stderr: JSON.stringify(livePinBefore) };
  const livePinAfter = run.status === 0 ? await checkPin('live_pin_after') : { ok: false, not_run: true };
  report.live_pin_after = livePinAfter;
  writeFileSync(resolve(evidence, 'fork-tests.raw.txt'), run.stdout ?? '');
  writeFileSync(resolve(evidence, 'fork-tests.stderr.txt'), run.stderr ?? '');
  let tests = [];
  try { tests = Object.values(JSON.parse(run.stdout)).flatMap(s => Object.entries(s.test_results).map(([name, t]) => ({ name, status: t.status, reason: t.reason }))); } catch { /* No parsed results means no passing test claim. */ }
  const unchanged = sources.every(p => sha(readFileSync(resolve(root, p))) === hashes[p]);
  const passed = !run.error && run.status === 0 && unchanged && livePinBefore.ok && livePinAfter.ok && tests.length === 1 && tests[0].status === 'Success';
  Object.assign(report, { finished_at: new Date().toISOString(), status: passed ? 'passed_local_pinned_fork_pending_review' : !livePinBefore.ok ? 'blocked_before_fork' : run.status === 0 && !livePinAfter.ok ? 'blocked_after_fork' : 'failed_local_fork', tests, process_error: run.error?.code ?? null, exit_code: run.status, source_unchanged: unchanged });
  save();
  console.log(JSON.stringify({ status: report.status, tests: tests.length, forge_started: report.forge_started, f008_status: report.f008_status }));
  process.exitCode = passed ? 0 : 1;
} finally { closeSync(lock); unlinkSync(lockPath); }
