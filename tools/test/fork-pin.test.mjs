import test from 'node:test';
import assert from 'node:assert/strict';
import { checkForkPin } from '../lib/fork-pin.mjs';
import { OFFICIAL_RPC } from '../lib/rpc-read-client.mjs';

const hash = '0x' + 'ab'.repeat(32);
const header = { number: '0x3f8093', hash };
const reply = (request, result) => new Response(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }));
function options(handler, extra = {}) {
  let clock = 0;
  return { expectedBlockHash: hash, now: () => clock, sleep: async ms => { clock += ms; }, fetchImpl: async (url, init) => {
    assert.equal(url, OFFICIAL_RPC);
    const request = JSON.parse(init.body);
    assert.ok(['eth_chainId', 'eth_getBlockByNumber'].includes(request.method));
    return handler(request);
  }, ...extra };
}

test('fork pin checks fixed chain before exact historical header', async () => {
  const requests = [];
  const result = await checkForkPin(options(request => {
    requests.push(request);
    return reply(request, request.method === 'eth_chainId' ? '0xabe5' : header);
  }));
  assert.equal(result.ok, true);
  assert.deepEqual(requests.map(r => r.method), ['eth_chainId', 'eth_getBlockByNumber']);
  assert.deepEqual(requests[1].params, ['0x3f8093', false]);
  assert.equal(result.response.result.hash, hash);
  assert.equal(result.limits.request_timeout_ms, 30000);
  assert.equal(result.limits.logical_read_budget_ms, 45000);
  assert.equal(result.limits.total_budget_ms, 60000);
  assert.equal(result.limits.concurrency, 1);
});

test('fork pin retries a transient header timeout and preserves failed attempt', async () => {
  let headers = 0;
  const result = await checkForkPin(options(request => {
    if (request.method === 'eth_chainId') return reply(request, '0xabe5');
    if (++headers === 1) throw new DOMException('mock timeout', 'TimeoutError');
    return reply(request, header);
  }));
  assert.equal(result.ok, true);
  assert.equal(result.reads[1].attempts.length, 2);
  assert.equal(result.reads[1].attempts[0].failure.kind, 'request_timeout');
  assert.equal(result.reads[1].attempts[1].status, 'success');
});

test('fork pin bounds persistent timeout retries and never returns success', async () => {
  let requests = 0;
  const result = await checkForkPin(options(() => { requests++; throw new DOMException('mock timeout', 'TimeoutError'); }));
  assert.equal(result.ok, false);
  assert.equal(result.error, 'request_timeout');
  assert.equal(requests, 3);
  assert.equal(result.reads.length, 1);
});

test('fork pin retains DNS diagnosis instead of calling it a test failure', async () => {
  const result = await checkForkPin(options(() => { throw new Error('mock DNS', { cause: { code: 'ENOTFOUND' } }); }));
  assert.equal(result.ok, false);
  assert.equal(result.error, 'dns_failure');
  assert.equal(result.detail.code, 'ENOTFOUND');
  assert.equal(result.reads[0].attempts.length, 3);
});

test('wrong chain stops before any header read', async () => {
  const requests = [];
  const result = await checkForkPin(options(request => { requests.push(request); return reply(request, '0x1'); }));
  assert.equal(result.ok, false);
  assert.equal(result.error, 'wrong_chain');
  assert.equal(requests.length, 1);
});

for (const [name, block] of [['number', { ...header, number: '0x3f8094' }], ['hash', { ...header, hash: '0x' + 'cd'.repeat(32) }]]) {
  test(`wrong pinned ${name} fails closed without treating it as transient`, async () => {
    const result = await checkForkPin(options(request => reply(request, request.method === 'eth_chainId' ? '0xabe5' : block)));
    assert.equal(result.ok, false);
    assert.equal(result.error, 'pinned_header_mismatch');
    assert.equal(result.reads[1].attempts.length, 1);
  });
}

test('wrong JSON-RPC request ID fails without retry', async () => {
  const result = await checkForkPin(options(request => reply({ ...request, id: 999 }, '0xabe5')));
  assert.equal(result.ok, false);
  assert.equal(result.error, 'invalid_rpc_envelope');
  assert.equal(result.reads[0].attempts.length, 1);
});

test('temporary HTTP failure retries while preserving the original status', async () => {
  let calls = 0;
  const result = await checkForkPin(options(request => {
    if (++calls === 1) return new Response('busy', { status: 503 });
    return reply(request, request.method === 'eth_chainId' ? '0xabe5' : header);
  }));
  assert.equal(result.ok, true);
  assert.equal(result.reads[0].attempts[0].http_status, 503);
});

test('each pending attempt is checkpointed before the network request', async () => {
  let saved;
  const result = await checkForkPin(options(request => {
    assert.equal(saved.reads.at(-1).attempts.at(-1).status, 'pending');
    return reply(request, request.method === 'eth_chainId' ? '0xabe5' : header);
  }, { onProgress: state => { saved = state; } }));
  assert.equal(result.ok, true);
});

test('60-second phase budget bounds slow successful chain read plus header retries', async () => {
  let clock = 0, saved;
  const result = await checkForkPin(options(request => {
    if (request.method === 'eth_chainId') { clock += 25000; return reply(request, '0xabe5'); }
    clock += saved.reads.at(-1).attempts.at(-1).timeout_ms;
    throw new DOMException('mock timeout', 'TimeoutError');
  }, { now: () => clock, sleep: async ms => { clock += ms; }, onProgress: state => { saved = state; } }));
  assert.equal(result.ok, false);
  assert.ok(clock <= 60000);
  assert.ok(result.reads[1].attempts.length <= 3);
  assert.equal(result.error, 'run_deadline_exhausted');
});

test('missing or malformed expected hash cannot create a successful pin', async () => {
  await assert.rejects(checkForkPin({ expectedBlockHash: undefined }), /Invalid expected/);
  await assert.rejects(checkForkPin({ expectedBlockHash: '0x123' }), /Invalid expected/);
});
