import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { safeErrorCode, codedError } from '../tools/review/safe-errors.mjs';

const address = /^0x[0-9a-fA-F]{40}$/;
const hash = /^0x[0-9a-fA-F]{64}$/;
const integer = /^(0|[1-9][0-9]*)$/;
const queues = new Map();
export const intentDigest = (intent, options) => createHash('sha256').update(JSON.stringify(normaliseIntent(intent, options))).digest('hex');
function matchesTransaction(tx, intent, nonce, expectedHash) {
  return tx && tx.chainId === intent.chainId && tx.from?.toLowerCase() === intent.from && tx.to?.toLowerCase() === intent.to
    && tx.data?.toLowerCase() === intent.data && String(tx.value) === '0' && String(tx.nonce) === nonce
    && hash.test(tx.hash) && (!expectedHash || tx.hash.toLowerCase() === expectedHash);
}

export function normaliseIntent(input, { allowPublicChain = false } = {}) {
  const allowed = ['id', 'chainId', 'from', 'to', 'data', 'value'];
  if (Object.keys(input).some(k => !allowed.includes(k))) throw codedError('EVIDENCE_UNKNOWN','Unexpected intent field; never journal secrets');
  if (!/^[a-zA-Z0-9_-]{1,96}$/.test(input.id)) throw codedError('EVIDENCE_UNKNOWN','Invalid intent ID');
  if (![31337, 440050].includes(input.chainId) && !(allowPublicChain && input.chainId === 44005)) throw codedError('TOKEN_PIN_MISMATCH','Local execution only; public-chain execution is not authorised');
  if (!address.test(input.from) || !address.test(input.to)) throw codedError('PREFLIGHT_FAILED','Invalid address');
  if (!/^0x(?:[0-9a-fA-F]{2})*$/.test(input.data)) throw codedError('PREFLIGHT_FAILED','Invalid calldata');
  if (input.value !== '0') throw codedError('PREFLIGHT_FAILED','Native-token value transfers are excluded');
  return { id: input.id, chainId: input.chainId, from: input.from.toLowerCase(), to: input.to.toLowerCase(), data: input.data.toLowerCase(), value: '0' };
}

async function readJson(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.${randomUUID()}.tmp`;
  const file = await open(temp, 'wx');
  try { await file.writeFile(JSON.stringify(value, null, 2) + '\n'); await file.sync(); }
  finally { await file.close(); }
  await rename(temp, path);
}

/** Transport contract: prepare() signs but MUST NOT broadcast; findByNonce() must
 * search canonically and return full public fields. No implementation here holds keys. */
export class LocalCoordinator {
  constructor(directory, transport, { publicChainApproved = false } = {}) {
    this.directory = resolve(directory); this.transport = transport;
    this.options = { allowPublicChain: publicChainApproved === true && transport.publicChainAdapter === true };
  }
  async reconcile(input) { return this.execute(input, { reconcileOnly: true }); }
  async execute(input, { reconcileOnly = false } = {}) {
    const intent = normaliseIntent(input, this.options);
    const key = resolve(this.directory, `${intent.chainId}-${intent.from}`);
    const previous = queues.get(key) ?? Promise.resolve();
    const current = previous.catch(() => {}).then(() => this.#locked(key, intent, reconcileOnly));
    queues.set(key, current);
    try { return await current; }
    finally { if (queues.get(key) === current) queues.delete(key); }
  }
  async #locked(key, intent, reconcileOnly) {
    await mkdir(this.directory, { recursive: true });
    let lock;
    try { lock = await open(`${key}.lock`, 'wx'); }
    catch (e) { if (e.code === 'EEXIST') throw codedError('EVIDENCE_UNKNOWN','Sender locked; investigate stale locks manually'); throw e; }
    try { return await this.#execute(key, intent, reconcileOnly); }
    finally { await lock.close(); await unlink(`${key}.lock`); }
  }
  async #execute(key, intent, reconcileOnly) {
    if (await this.transport.chainId() !== intent.chainId) throw codedError('TOKEN_PIN_MISMATCH','RPC chain-ID mismatch');
    const path = `${key}.json`;
    const journal = await readJson(path) ?? { version: 1, intents: [] };
    if (journal.version !== 1 || !Array.isArray(journal.intents)) throw codedError('EVIDENCE_UNKNOWN','Invalid journal');
    const digest = intentDigest(intent, this.options);
    let record = journal.intents.find(x => x.intent.id === intent.id);
    if (reconcileOnly) {
      if (!record || record.digest !== digest || record.broadcastAttempted !== true) throw codedError('EVIDENCE_UNKNOWN','Read-only reconciliation refuses missing or unbroadcast intent; no resend');
      await this.#reconcile(record); await writeJson(path, journal); return record;
    }
    if (record) {
      if (record.digest !== digest) throw codedError('EVIDENCE_UNKNOWN','Intent ID reused with different payment');
      if (record.status === 'conflict') return record;
      if (['failed_not_broadcast', 'reserved', 'ready'].includes(record.status) && record.broadcastAttempted === false) {
        const pending = String(await this.transport.pendingNonce(intent.from));
        const latest = String(await (this.transport.latestNonce?.(intent.from) ?? this.transport.pendingNonce(intent.from)));
        if (pending !== record.nonce || latest !== record.latestNonceAtReservation) throw codedError('EVIDENCE_UNKNOWN','Nonce advanced or changed; retry refused');
        if(this.options.allowPublicChain){if(typeof this.transport.verifyUnbroadcast!=='function')throw Error('Read-only unbroadcast proof required');await this.transport.verifyUnbroadcast(record);}
        record.status = 'reserved'; record.hash = null; record.evidence = null;
        record.attempts = (record.attempts ?? 1) + 1;
        await writeJson(path, journal);
        return this.#attempt(record, journal, path);
      }
      await this.#reconcile(record);
      await writeJson(path, journal);
      return record; // Any attempted broadcast is reconciled only, never retried.
    }
    for (const previous of journal.intents) {
      if (['confirmed', 'reverted'].includes(previous.status)) await this.#reconcile(previous);
    }
    await writeJson(path, journal);
    const unsettled = journal.intents.find(x => !['confirmed', 'reverted'].includes(x.status));
    if (unsettled) throw codedError('EVIDENCE_UNKNOWN','Previous sender intent unresolved; reconcile before reserving another nonce');
    const nonce = String(await this.transport.pendingNonce(intent.from));
    if (!integer.test(nonce)) throw codedError('EVIDENCE_UNKNOWN','Invalid nonce');
    if (journal.intents.some(x => BigInt(x.nonce) >= BigInt(nonce))) throw codedError('EVIDENCE_UNKNOWN','RPC nonce conflicts with journal history');
    const latestNonceAtReservation = String(await (this.transport.latestNonce?.(intent.from) ?? this.transport.pendingNonce(intent.from)));
    record = { intent, digest, nonce, latestNonceAtReservation, broadcastAttempted: false, attempts: 1, hash: null, status: 'reserved', evidence: null };
    if (this.options.allowPublicChain) {
      if (!/^[a-f0-9]{40}$/.test(this.transport.reviewedCommit)) throw codedError('PREFLIGHT_FAILED','Reviewed public adapter commit required');
      record.sourceCommit = this.transport.reviewedCommit;
    }
    journal.intents.push(record);
    await writeJson(path, journal); // Durable public intent/nonce BEFORE signer invocation.
    return this.#attempt(record, journal, path);
  }
  async #attempt(record, journal, path) {
    const { intent, nonce } = record;
    let prepared;
    try {
      prepared = await this.transport.prepare({ ...intent, nonce, type: 'legacy', firstForVault: !journal.intents.some(x => x !== record && x.intent.to === intent.to && x.broadcastAttempted === true) });
      if (!hash.test(prepared.hash)) throw codedError('SIGNER_REFUSED','Signer returned invalid hash');
      if (!matchesTransaction(prepared.transaction, intent, nonce, prepared.hash.toLowerCase())) throw codedError('SIGNER_REFUSED','Prepared transaction differs from reserved intent');
      if (await this.transport.chainId() !== intent.chainId) throw codedError('TOKEN_PIN_MISMATCH','RPC chain changed before broadcast');
      record.hash = prepared.hash.toLowerCase(); record.status = 'ready';
      await writeJson(path, journal); // Persist expected hash BEFORE broadcast.
      await this.transport.beforeBroadcast?.(prepared);
      record.broadcastAttempted = true;
      await writeJson(path, journal); // Durable boundary BEFORE invoking broadcast, even on timeout.
      const returnedHash = await this.transport.broadcast(prepared);
      if (returnedHash?.toLowerCase() !== record.hash) throw codedError('RPC_BROADCAST_FAILED','Broadcast hash mismatch');
      record.status = 'pending';
      await writeJson(path, journal);
      await this.#reconcile(record);
    } catch (e) {
      // Errors can contain provider payloads or signer details; never persist raw messages.
      record.status = record.broadcastAttempted === false ? 'failed_not_broadcast' : 'unknown';
      if(this.options.allowPublicChain)record.failureCode=safeErrorCode(e);
      if (record.broadcastAttempted !== false) { try { await this.#reconcile(record); } catch { /* Remain unknown. */ } }
    }
    await writeJson(path, journal);
    return record;
  }
  async #reconcile(record) {
    try {
    record.evidence = null; // A reorg/pending state must not retain stale confirmation evidence.
    if(this.options.allowPublicChain)record.failureCode=null;
    const tx = record.hash ? await this.transport.transaction(record.hash) : await this.transport.findByNonce(record.intent.from, record.nonce);
    if (!tx) { record.status = 'unknown'; return; }
    const matches = matchesTransaction(tx, record.intent, record.nonce, record.hash);
    if (!matches) { record.status = this.options.allowPublicChain ? 'unknown_manual_replacement' : 'conflict'; return; }
    record.hash = tx.hash.toLowerCase();
    const receipt = await this.transport.receipt(record.hash);
    if (!receipt) { record.status = 'pending'; return; }
    if (!hash.test(receipt.blockHash) || !integer.test(String(receipt.blockNumber))) { record.status = 'unknown'; return; }
    const canonical = await this.transport.block(receipt.blockNumber);
    if (!canonical || receipt.blockHash !== canonical.hash || receipt.transactionHash?.toLowerCase() !== record.hash) {
      record.status = 'unknown'; return;
    }
    const confirmations = BigInt(await this.transport.blockNumber()) - BigInt(receipt.blockNumber) + 1n;
    if (confirmations < 2n) { record.status = 'pending'; return; }
    if (!['success', 'reverted'].includes(receipt.status)) { record.status = 'unknown'; return; }
    record.status = receipt.status === 'success' ? 'confirmed' : 'reverted';
    // 'confirmed' describes transaction inclusion, NOT payment settlement.
    record.evidence = { blockNumber: String(receipt.blockNumber), blockHash: receipt.blockHash, receiptStatus: receipt.status, confirmations: String(confirmations) };
    if (this.options.allowPublicChain) {
      if (typeof this.transport.collectEvidence !== 'function') { record.status = 'unknown'; record.evidence = null; return; }
      const payment = await this.transport.collectEvidence(record, receipt, tx);
      record.evidence.payment = payment;
      if (payment.classification === 'unknown') {record.status = 'unknown';record.failureCode='EVIDENCE_UNKNOWN';}
      if (payment.classification === 'terminal_unverified') record.status = 'terminal_unverified';
    }
    } catch (error) {
      if (!this.options.allowPublicChain) throw error;
      record.status = 'unknown'; record.evidence = null;
      record.failureCode=safeErrorCode(error);
    }
  }
}
