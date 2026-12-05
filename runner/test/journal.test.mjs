import { tmpdir } from 'node:os';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { LocalCoordinator } from '../journal.mjs';

const from = '0x' + '11'.repeat(20), to = '0x' + '22'.repeat(20);
const txHash = '0x' + 'ab'.repeat(32), blockHash = '0x' + 'cd'.repeat(32);
const intent = { id: 'invoice_1', chainId: 31337, from, to, data: '0x12345678', value: '0' };
class MockTransport {
  sends = 0; signs = 0; tx = null; height = 101; receiptHash = blockHash; nonce = 0;
  async chainId() { return 31337; }
  async pendingNonce() { return this.nonce; }
  async prepare(i) { ++this.signs; this.prepared = { ...i, hash: txHash }; return { hash: txHash, transaction: this.prepared }; }
  async broadcast() { ++this.sends; this.tx = this.prepared; return txHash; }
  async transaction() { return this.tx; }
  async findByNonce() { return this.tx; }
  async receipt() { return { transactionHash: txHash, blockNumber: '100', blockHash: this.receiptHash, status: 'success' }; }
  async block() { return { hash: blockHash }; }
  async blockNumber() { return this.height; }
}
async function fixture(t, transport = new MockTransport()) {
  const parent = resolve(tmpdir());
  const directory = await mkdtemp(resolve(parent, 'run-'));
  if (!directory.startsWith(parent + sep)) throw new Error('Test directory escaped workspace');
  t.after(() => rm(directory, { recursive: true, force: true }));
  return { directory, transport, coordinator: new LocalCoordinator(directory, transport) };
}
test('confirmation means inclusion, and repeat intent never sends twice', async t => {
  const f = await fixture(t); const first = await f.coordinator.execute(intent);
  assert.equal(first.status, 'confirmed');
  const second = await new LocalCoordinator(f.directory, f.transport).execute(intent);
  assert.equal(second.status, 'confirmed'); assert.equal(f.transport.sends, 1); assert.equal(f.transport.signs, 1);
});
test('lost broadcast response reconciles the original transaction', async t => {
  const transport = new MockTransport(); const send = transport.broadcast.bind(transport);
  transport.broadcast = async () => { await send(); throw new Error('timeout secret-provider-payload'); };
  const f = await fixture(t, transport); const r = await f.coordinator.execute(intent);
  assert.equal(r.status, 'confirmed'); assert.equal(transport.sends, 1);
  const saved = await readFile(resolve(f.directory, (await readdir(f.directory)).find(n => n.endsWith('.json'))), 'utf8');
  assert.ok(!saved.includes('secret-provider-payload'));
});
test('unknown broadcast never retries signing or allows a later sender intent', async t => {
  const transport = new MockTransport(); transport.broadcast = async () => { ++transport.sends; throw new Error('connection lost'); };
  const f = await fixture(t, transport);
  assert.equal((await f.coordinator.execute(intent)).status, 'unknown');
  assert.equal((await new LocalCoordinator(f.directory, transport).execute(intent)).status, 'unknown');
  await assert.rejects(f.coordinator.execute({ ...intent, id: 'invoice_2' }), /unresolved/);
  assert.equal(transport.signs, 1); assert.equal(transport.sends, 1);
});
test('different intent cannot reuse an existing ID', async t => {
  const f = await fixture(t); await f.coordinator.execute(intent);
  await assert.rejects(f.coordinator.execute({ ...intent, data: '0x99' }), /reused/);
});
test('RPC chain mismatch and public execution rejected before signing', async t => {
  const f = await fixture(t); f.transport.chainId = async () => 44005;
  await assert.rejects(f.coordinator.execute(intent), /chain-ID/);
  await assert.rejects(f.coordinator.execute({ ...intent, chainId: 44005 }), /not authorised/);
  assert.equal(f.transport.signs, 0);
});
test('unrecognised input fields and native transfers rejected', async t => {
  const f = await fixture(t);
  await assert.rejects(f.coordinator.execute({ ...intent, privateKey: 'DO_NOT_STORE' }), /Unexpected/);
  await assert.rejects(f.coordinator.execute({ ...intent, value: '1' }), /excluded/);
});
test('reorg removes prior confidence and blocks new work', async t => {
  const f = await fixture(t); assert.equal((await f.coordinator.execute(intent)).status, 'confirmed');
  f.transport.receiptHash = '0x' + 'ef'.repeat(32);
  assert.equal((await f.coordinator.execute(intent)).status, 'unknown');
  await assert.rejects(f.coordinator.execute({ ...intent, id: 'invoice_2' }), /unresolved/);
});
test('one confirmation remains pending; later canonical second confirmation resolves', async t => {
  const f = await fixture(t); f.transport.height = 100;
  assert.equal((await f.coordinator.execute(intent)).status, 'pending');
  f.transport.height = 101;
  assert.equal((await f.coordinator.execute(intent)).status, 'confirmed');
});
test('replacement with wrong intent at the reserved nonce is a conflict', async t => {
  const f = await fixture(t);
  f.transport.prepare = async () => { throw new Error('signer disconnected'); };
  assert.equal((await f.coordinator.execute(intent)).status, 'failed_not_broadcast');
  f.transport.tx = { ...intent, nonce: '0', hash: txHash, to: '0x' + '33'.repeat(20) };
  f.transport.nonce = 1;
  await assert.rejects(f.coordinator.execute(intent), /Nonce advanced/);
});
test('concurrent duplicate requests are serialised and broadcast once', async t => {
  const f = await fixture(t);
  const results = await Promise.all([f.coordinator.execute(intent), new LocalCoordinator(f.directory, f.transport).execute(intent)]);
  assert.ok(results.every(r => r.status === 'confirmed')); assert.equal(f.transport.sends, 1);
});
test('stale cross-process lock is never broken automatically', async t => {
  const f = await fixture(t); await writeFile(resolve(f.directory, `31337-${from}.lock`), '');
  await assert.rejects(f.coordinator.execute(intent), /locked/);
});
test('stale RPC nonce cannot reuse journal history', async t => {
  const f = await fixture(t); await f.coordinator.execute(intent);
  await assert.rejects(f.coordinator.execute({ ...intent, id: 'invoice_2' }), /nonce conflicts/);
});
test('prepared transaction with a changed recipient is never broadcast', async t => {
  const f = await fixture(t); const prepare = f.transport.prepare.bind(f.transport);
  f.transport.prepare = async i => { const p = await prepare(i); p.transaction = { ...p.transaction, to: '0x' + '44'.repeat(20) }; return p; };
  assert.equal((await f.coordinator.execute(intent)).status, 'failed_not_broadcast'); assert.equal(f.transport.sends, 0);
});
test('chain change during signing stops broadcast', async t => {
  const f = await fixture(t); let probes = 0; f.transport.chainId = async () => ++probes === 1 ? 31337 : 44005;
  assert.equal((await f.coordinator.execute(intent)).status, 'failed_not_broadcast'); assert.equal(f.transport.sends, 0);
});
test('new intent rechecks canonical history before reserving its nonce', async t => {
  const f = await fixture(t); await f.coordinator.execute(intent);
  f.transport.receiptHash = '0x' + 'ef'.repeat(32); f.transport.nonce = 1;
  await assert.rejects(f.coordinator.execute({ ...intent, id: 'invoice_2' }), /unresolved/);
  assert.equal(f.transport.signs, 1);
});
