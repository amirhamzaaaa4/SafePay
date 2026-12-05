import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { scoreBundle } from '../runner/scoring.mjs';
const load = path => JSON.parse(readFileSync(path, 'utf8'));
const specBytes = readFileSync('benchmark/scenarios.json');
const frozen = load('benchmark/FREEZE.json');
if (createHash('sha256').update(specBytes).digest('hex') !== frozen.sha256) throw new Error('Benchmark hash mismatch');
const spec = JSON.parse(specBytes);
const summary = load('docs/evidence/local-test-summary.json');
if (summary.failed !== 0 || !summary.tests) throw new Error('Successful current Forge run required');
for (const [path, expected] of Object.entries(summary.source_sha256 ?? {})) {
  if (createHash('sha256').update(readFileSync(path)).digest('hex') !== expected) throw new Error(`Source changed since test run: ${path}`);
}
if (!summary.source_sha256) throw new Error('Test source fingerprints required');
const bundle = {
  evidence_kind: 'local_evm_harness', chain_id: 31337, captured_at: summary.recorded_at,
  spec_sha256: frozen.sha256, source_commit: null, public_testnet: false,
  results: null, scores: null, provenance_complete: false,
  review_status: 'Owner accepted benchmark v2; F-013 correction candidate pending review; G2/G3 unreviewed',
  missing_provenance: ['source_commit', 'canonical_block_hash', 'transaction_hash', 'receipt'],
  transaction_hashes: null,
  limitations: [
    'Local mock-token EVM calls only; not Aevum testnet transactions.',
    'S14 transport recovery is tested with mocks separately; no financial benchmark result for S14.',
    'Baseline models are simplified experimental controls, not replicas of commercial products.',
    'Exact-settlement count differs from amount-covered count when a baseline overpays.',
    'Owner trust and selection of another genuinely approved invoice remain limitations.',
  ],
  addresses: { vendorOriginal: '0x000000000000000000000000000000000000beef', vendorNew: '0x000000000000000000000000000000000000cafe', attacker: '0x0000000000000000000000000000000000000bad' },
  observations: [], scenarios: spec.scenarios.map(s => ({ id: s.id, title: s.title, suite: s.suite, requests: s.requests, constraints: s.ground_truth.constraints })),
  source_sha256: Object.fromEntries(['contracts/src/VaultControls.sol', 'contracts/src/SafePayVault.sol', 'contracts/src/BaselineVault.sol', 'contracts/test/Benchmark.t.sol', 'runner/scoring.mjs'].map(p => [p, createHash('sha256').update(readFileSync(p)).digest('hex')])),
};
for (const scenario of spec.scenarios) {
  if (!summary.tests.some(t => t.name === `testBenchmark${scenario.id}()` && t.status === 'Success')) throw new Error(`Missing successful harness run ${scenario.id}`);
  const path = `outputs/local-evidence/${scenario.id}.json`;
  if (statSync(path).mtimeMs < Date.parse(summary.started_at) - 2000 || statSync(path).mtimeMs > Date.parse(summary.recorded_at) + 2000) throw new Error('Harness observations outside the current test run');
  const rows = load(path).observations;
  for (const row of rows) {
    if (row.scenario !== scenario.id) throw new Error('Cross-scenario evidence');
    for (const key of ['recipient_before', 'recipient_after']) if (row[key]) row[key] = Object.fromEntries(Object.entries(row[key]).map(([a, value]) => [a.toLowerCase(), value]));
    Object.assign(row, { spec_sha256: frozen.sha256, source_commit: null, chain_id: 31337, block_hash: null, transaction_hash: null, receipt: null, evidence_kind: 'local_evm_call_not_transaction' });
  }
  for (const model of ['A', 'B', 'C']) {
    const actual = rows.filter(r => r.model === model && !['not_run', 'not_applicable'].includes(r.status));
    if (!actual.length) continue;
    if (actual.length !== scenario.requests.length) throw new Error(`Request count mismatch ${scenario.id}/${model}`);
    actual.forEach((row, index) => {
      const request = scenario.requests[index];
      for (const field of ['invoice', 'recipient', 'amount_units', 'op']) {
        if (request[field] !== undefined && request[field] !== row.request[field]) throw new Error(`Request mismatch ${scenario.id}/${model}/${field}`);
      }
    });
  }
  bundle.observations.push(...rows);
}
const diagnostic = scoreBundle(spec, bundle);
const unexpectedUnknown = diagnostic.rows.filter(r => r.status === 'unknown' && r.scenario !== 'S14');
if (unexpectedUnknown.length) throw new Error(`Invalid local evidence: ${JSON.stringify(unexpectedUnknown)}`);
bundle.case_status = diagnostic.rows.map(({ scenario, suite, model, status }) => ({ scenario, suite, model, status }));
mkdirSync('web/data', { recursive: true });
writeFileSync('web/data/local-replay.json', JSON.stringify(bundle, null, 2) + '\n');
writeFileSync('docs/evidence/local-replay-summary.json', JSON.stringify({ results: null, scores: null, validated_benchmark_run: false, provenance_complete: false, case_status: bundle.case_status, captured_at: bundle.captured_at, spec_sha256: bundle.spec_sha256, source_commit: null, source_sha256: bundle.source_sha256, review_status: bundle.review_status, missing_provenance: bundle.missing_provenance }, null, 2) + '\n');
console.log(JSON.stringify({ observations: bundle.observations.length, results: null, scores: null, status: 'Withheld pending provenance and G2/G3 review' }, null, 2));
