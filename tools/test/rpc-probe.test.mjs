import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadClient, OFFICIAL_RPC } from '../lib/rpc-read-client.mjs';
import { runTokenProbe, referencedStorageSlots, addressWord, TOKEN } from '../lib/token-probe-core.mjs';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../toolchain/package.json', import.meta.url));
const { keccak256 } = require('js-sha3');
const response = (request, result, status = 200) => new Response(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }), { status });
const defaults = { intervalMs: 0, backoffMs: 0 };

test('read methods only and fixed official endpoint', async () => {
  let fetches = 0;
  const c = createReadClient({ ...defaults, fetchImpl: async (url, options) => { fetches++; assert.equal(url, OFFICIAL_RPC); return response(JSON.parse(options.body), '0xabe5'); } });
  await assert.rejects(c.call('eth_sendRawTransaction', []), /non_read_method/);
  await assert.rejects(c.call('personal_unlockAccount', []), /non_read_method/);
  assert.equal(fetches, 0); assert.equal(await c.call('eth_chainId', []), '0xabe5');
});
test('timeout retries are bounded and every failure is recorded', async () => {
  const c = createReadClient({ ...defaults, fetchImpl: async () => { throw new DOMException('simulated', 'TimeoutError'); } });
  await assert.rejects(c.call('eth_chainId', []), /request_timeout/);
  assert.equal(c.reads[0].attempts.length, 3); assert.ok(c.reads[0].attempts.every(a => a.status === 'failed' && a.failure.kind === 'request_timeout'));
});
test('DNS failure stays distinct from server timeout', async () => {
  const c = createReadClient({ ...defaults, fetchImpl: async () => { throw new Error('fetch failed', { cause: { code: 'ENOTFOUND' } }); } });
  await assert.rejects(c.call('eth_chainId', []), /dns_failure/);
  assert.equal(c.reads[0].failure.detail.code, 'ENOTFOUND');
});
test('temporary HTTP failure can retry without hiding original response', async () => {
  let count = 0;
  const c = createReadClient({ ...defaults, fetchImpl: async (_, o) => { const r = JSON.parse(o.body); return ++count === 1 ? new Response('gateway unavailable', { status: 503 }) : response(r, '0xabe5'); } });
  assert.equal(await c.call('eth_chainId', []), '0xabe5');
  assert.equal(c.reads[0].attempts[0].http_status, 503); assert.equal(c.reads[0].attempts.length, 2);
});
test('JSON-RPC errors and wrong request IDs are not silently accepted', async () => {
  const c = createReadClient({ ...defaults, fetchImpl: async (_, o) => new Response(JSON.stringify({ jsonrpc: '2.0', id: JSON.parse(o.body).id, error: { code: -32601, message: 'Method not found' } })) });
  await assert.rejects(c.call('eth_getStorageAt', []), /rpc_error/); assert.equal(c.reads[0].attempts.length, 1);
  const wrong = createReadClient({ ...defaults, fetchImpl: async () => response({ id: 999 }, '0xabe5') });
  await assert.rejects(wrong.call('eth_chainId', []), /invalid_rpc_envelope/); assert.equal(wrong.reads[0].attempts.length, 1);
});
test('hard run budget stops retries and clamps the last request timeout', async () => {
  let clock = 1000;
  const c = createReadClient({ ...defaults, timeoutMs: 30, budgetMs: 50, now: () => clock, fetchImpl: async () => { clock += 30; throw new DOMException('simulated', 'TimeoutError'); } });
  await assert.rejects(c.call('eth_chainId', []), /run_deadline_exhausted|request_timeout/);
  assert.deepEqual(c.reads[0].attempts.map(a => a.timeout_ms), [30, 20]);
  await assert.rejects(c.call('eth_getCode', []), /run_deadline_exhausted/);
});
test('a successful response arriving beyond the run budget is rejected', async () => {
  let clock = 0;
  const c = createReadClient({ ...defaults, budgetMs: 10, now: () => clock, fetchImpl: async (_, o) => { clock = 11; return response(JSON.parse(o.body), '0xabe5'); } });
  await assert.rejects(c.call('eth_chainId', []), /run_deadline_exhausted/);
});
test('one slow read cannot consume the entire run budget', async () => {
  let clock = 0, failing = true;
  const c = createReadClient({ ...defaults, timeoutMs: 30, readBudgetMs: 45, budgetMs: 150, now: () => clock, fetchImpl: async (_, o) => {
    if (failing) { clock += Math.min(30, 45 - clock); throw new DOMException('simulated', 'TimeoutError'); }
    return response(JSON.parse(o.body), '0xabe5');
  } });
  await assert.rejects(c.call('eth_getStorageAt', []), /read_deadline_exhausted/);
  assert.equal(c.remaining(), 105); failing = false; assert.equal(await c.call('eth_chainId', []), '0xabe5');
});
test('concurrent calls are rejected rather than sent together', async () => {
  let finish, started;
  const begun = new Promise(r => { started = r; });
  const c = createReadClient({ ...defaults, fetchImpl: async (_, o) => { started(); return new Promise(r => { finish = () => r(response(JSON.parse(o.body), '0xabe5')); }); } });
  const first = c.call('eth_chainId', []); await begun;
  await assert.rejects(c.call('eth_getCode', []), /concurrent_read/); finish(); await first;
});
test('pending attempt checkpoint occurs before the network call', async () => {
  let saved = false, c;
  c = createReadClient({ ...defaults, onProgress: () => { if (c.reads[0]?.attempts[0]?.status === 'pending') saved = true; }, fetchImpl: async (_, o) => { assert.ok(saved); return response(JSON.parse(o.body), '0xabe5'); } });
  await c.call('eth_chainId', []);
});
test('limits cannot be widened beyond configured bounds', () => {
  assert.throws(() => createReadClient({ attempts: 4 }), /bounds/); assert.throws(() => createReadClient({ budgetMs: 240001 }), /bounds/);
});

const partial = JSON.parse(readFileSync(new URL('../../docs/evidence/token-probe-partial-4161683.json', import.meta.url), 'utf8'));
const proxy = partial.reads.find(r => r.request.method === 'eth_getCode').response.result;
const blockHash = '0x' + 'aa'.repeat(32), impl = '0x' + '11'.repeat(20), admin = '0x' + '22'.repeat(20);
const word = a => '0x' + a.slice(2).padStart(64, '0');
function fixture({ storageFails = false, conflict = false, reorg = false, chain = '0xabe5' } = {}) {
  const calls = []; let blocks = 0;
  const client = { async call(method, params) {
    calls.push({ method, params });
    if (method === 'eth_chainId') return chain;
    if (method === 'eth_getBlockByNumber') return { number: '0x3f8093', hash: reorg && ++blocks > 1 ? '0x' + 'bb'.repeat(32) : blockHash };
    if (method === 'eth_getCode') return params[0] === TOKEN ? proxy : '0x6001600055';
    if (method === 'eth_getStorageAt') { if (storageFails) throw new Error('simulated_storage_timeout'); return params[1] === '0x' + keccak256('org.zeppelinos.proxy.implementation') ? word(impl) : word(admin); }
    if (method === 'eth_call' && params[0].data === '0x5c60da1b') return word(impl);
    if (method === 'eth_call' && params[0].data === '0xf851a440') return word(conflict ? impl : admin);
    return '0x' + '0'.repeat(63) + '6';
  } };
  return { client, calls, report: { status: 'pending', identified_implementation: null, identified_admin: null } };
}
async function run(f) { return runTokenProbe({ ...f, keccak: keccak256, sha256: b => createHash('sha256').update(b).digest('hex') }); }
test('saved proxy bytecode independently hashes to the saved partial result', () => {
  assert.equal('0x' + keccak256(Buffer.from(proxy.slice(2), 'hex')), partial.proxy_code.keccak256);
  assert.equal(createHash('sha256').update(Buffer.from(proxy.slice(2), 'hex')).digest('hex'), partial.proxy_code.sha256);
});
test('runtime slot analysis selects both ZeppelinOS SLOAD constants', () => {
  const found = referencedStorageSlots(proxy); assert.ok(found.has('0x' + keccak256('org.zeppelinos.proxy.admin'))); assert.ok(found.has('0x' + keccak256('org.zeppelinos.proxy.implementation')));
  assert.equal(referencedStorageSlots('0x617f5400').size, 0); assert.throws(() => referencedStorageSlots('0x123'), /invalid_bytecode/);
});
test('address-word decoding does not invent zero or malformed addresses', () => {
  assert.equal(addressWord('0x' + '0'.repeat(64)), null); assert.equal(addressWord('0x123'), null); assert.equal(addressWord(word(admin)), admin);
});
test('mock success corroborates slots/getters/code/pin but never closes F-008', async () => {
  const f = fixture(), r = await run(f);
  assert.equal(r.identified_implementation, impl); assert.equal(r.identified_admin, admin); assert.match(r.f008_status, /^OPEN/); assert.equal(r.results, null);
  assert.deepEqual(r.slot_selection.selected, ['zeppelinos_implementation', 'zeppelinos_admin']);
  assert.equal(f.calls.filter(c => c.method === 'eth_getStorageAt').length, 2);
  assert.ok(f.calls.filter(c => c.method !== 'eth_chainId').every(c => c.params.at(-1) === '0x3f8093' || c.method === 'eth_getBlockByNumber'));
});
test('failed storage reads preserve getters and permit later metadata reads', async () => {
  const f = fixture({ storageFails: true }), r = await run(f);
  assert.equal(r.identified_implementation, null); assert.equal(r.identified_admin, null); assert.equal(r.view_probes[0].address, impl);
  assert.ok(r.owner_nonce_raw); assert.equal(r.pin_rechecked, true); assert.equal(r.status, 'blocked_or_incomplete');
});
test('conflicting getter and slot cannot identify proxy controllers', async () => {
  const r = await run(fixture({ conflict: true })); assert.equal(r.identified_admin, null); assert.equal(r.getter_storage_consistency.admin, 'conflict');
});
test('pin change invalidates identity evidence', async () => {
  const r = await run(fixture({ reorg: true })); assert.equal(r.pin_rechecked, false); assert.equal(r.identified_implementation, null);
});
test('wrong chain stops before token or storage reads', async () => {
  const f = fixture({ chain: '0x1' }), r = await run(f); assert.equal(f.calls.length, 1); assert.equal(r.status, 'blocked_or_incomplete'); assert.match(r.f008_status, /^OPEN/);
});
