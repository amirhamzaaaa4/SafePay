// Persist offline RPC-probe tests separately from contract and runner gate evidence.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const paths = ['tools/probe-token.mjs', 'tools/lib/rpc-read-client.mjs', 'tools/lib/token-probe-core.mjs', 'tools/test/rpc-probe.test.mjs'];
const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'tools/test/rpc-probe.test.mjs'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
if (result.error) throw result.error;
mkdirSync('docs/evidence', { recursive: true });
writeFileSync('docs/evidence/probe-tests.tap', result.stdout);
writeFileSync('docs/evidence/probe-tests.stderr.txt', result.stderr);
const count = name => Number(result.stdout.match(new RegExp(`^# ${name} (\\d+)$`, 'm'))?.[1] ?? NaN);
const summary = { recorded_at: new Date().toISOString(), tests: count('tests'), passed: count('pass'), failed: count('fail'), network_used: false, synthetic_identity_fixtures: true, saved_bytecode_check: 'Offline self-consistency of owner-supplied partial bytes only, not a new RPC verification', f008_status: 'OPEN', source_sha256: Object.fromEntries(paths.map(p => [p, createHash('sha256').update(readFileSync(p)).digest('hex')])) };
if (!Number.isInteger(summary.tests)) throw new Error('Missing test count');
writeFileSync('docs/evidence/probe-test-summary.json', JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify({ passed: summary.passed, failed: summary.failed, network_used: false, f008_status: 'OPEN' }));
process.exitCode = result.status ?? 1;
