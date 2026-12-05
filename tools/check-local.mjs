// Local checks only: deliberately exposes no deployment or transaction command.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const compiler = resolve(root, '.tools/solc/solc-0.8.24.exe');
const expected = '580ee56b61bbcaad953117e1e4a0874d90e6af5cb4ce4359571d7da25f6620e9';
if (createHash('sha256').update(readFileSync(compiler)).digest('hex') !== expected) throw new Error('Compiler checksum mismatch');
const forge = resolve(root, 'tools/toolchain/node_modules/@foundry-rs/forge-win32-amd64/bin/forge.exe');
mkdirSync(resolve(root, 'outputs/local-evidence'), { recursive: true });
function fingerprint() {
  const paths = ['contracts/foundry.toml', 'benchmark/scenarios.json'];
  function collect(directory) {
    for (const entry of readdirSync(resolve(root, directory), { withFileTypes: true })) {
      const path = `${directory}/${entry.name}`;
      if (entry.isDirectory()) collect(path); else paths.push(path);
    }
  }
  for (const dir of ['contracts/src', 'contracts/test', 'contracts/lib']) collect(dir);
  return Object.fromEntries(paths.sort().map(p => [p, createHash('sha256').update(readFileSync(resolve(root, p))).digest('hex')]));
}
const sourceHashes = fingerprint(), startedAt = new Date().toISOString();
const result = spawnSync(forge, ['test', '--offline', '--no-match-path', 'test/fork/*', '--fuzz-seed', '0x53414645504159', '--json'], {
  cwd: resolve(root, 'contracts'), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
});
mkdirSync(resolve(root, 'docs/evidence'), { recursive: true });
writeFileSync(resolve(root, 'docs/evidence/forge-tests.stderr.txt'), result.stderr ?? '');
if (result.error) throw result.error;
if (!result.stdout.trim()) {
  writeFileSync(resolve(root, 'docs/evidence/local-test-summary.json'), JSON.stringify({ recorded_at: new Date().toISOString(), status: 'failed_before_test_results', exit_code: result.status, passed: null, failed: null }, null, 2) + '\n');
  process.stderr.write(result.stderr);
  process.exit(result.status || 1);
}
writeFileSync(resolve(root, 'docs/evidence/forge-tests.json'), result.stdout);
const suites = JSON.parse(result.stdout);
if (JSON.stringify(sourceHashes) !== JSON.stringify(fingerprint())) throw new Error('Source changed while tests were running; evidence not accepted');
const tests = Object.values(suites).flatMap(s => Object.entries(s.test_results).map(([name, t]) => ({ name, status: t.status, reason: t.reason })));
const summary = {
  recorded_at: new Date().toISOString(), compiler_sha256: expected,
  started_at: startedAt, source_sha256: sourceHashes,
  forge_version: '1.7.1', compiler_version: '0.8.24', evm_version: 'shanghai',
  fuzz_seed: '0x53414645504159', fuzz_runs: 256, invariant_runs: 128, invariant_depth: 64,
  passed: tests.filter(t => t.status === 'Success').length,
  failed: tests.filter(t => t.status !== 'Success').length,
  tests, public_network_used: false, deployment_performed: false,
};
writeFileSync(resolve(root, 'docs/evidence/local-test-summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify({ passed: summary.passed, failed: summary.failed, evidence: 'docs/evidence/' }));
process.exit(result.status ?? 1);
