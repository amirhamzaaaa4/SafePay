export const READ_METHODS = Object.freeze(['eth_chainId', 'eth_getBlockByNumber', 'eth_getCode', 'eth_getStorageAt', 'eth_call', 'eth_getBalance', 'eth_getTransactionCount']);
export const OFFICIAL_RPC = 'https://rpc-test.qday.info';
export class ProbeError extends Error {
  constructor(kind, retryable = false, detail = null) { super(kind); this.kind = kind; this.retryable = retryable; this.detail = detail; }
}
function networkError(error) {
  const code = error.cause?.code ?? error.code;
  if (['AbortError', 'TimeoutError'].includes(error.name)) return new ProbeError('request_timeout', true);
  if (['ENOTFOUND', 'EAI_AGAIN'].includes(code)) return new ProbeError('dns_failure', true, { code });
  if (['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET'].includes(code)) return new ProbeError('connection_failure', true, { code });
  return error instanceof ProbeError ? error : new ProbeError('network_failure', true, { code: code ?? null });
}
/** Sequential, fixed official HTTPS endpoint, bounded attempts and hard run budget. */
export function createReadClient({ fetchImpl = fetch, timeoutMs = 30000, attempts = 3, budgetMs = 180000, readBudgetMs = 45000, intervalMs = 150, backoffMs = 500, now = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)), onProgress = () => {} } = {}) {
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 3 || timeoutMs < 1 || timeoutMs > 45000 || budgetMs < 1 || budgetMs > 240000 || readBudgetMs < 1 || readBudgetMs > 60000 || intervalMs < 0 || intervalMs > 1000 || backoffMs < 0 || backoffMs > 2000) throw new Error('Probe limits out of bounds');
  const deadline = now() + budgetMs, reads = []; let id = 0, active = false, lastEnd = null;
  const remaining = () => Math.max(0, deadline - now());
  async function delay(ms) { if (remaining() <= ms) throw new ProbeError('run_deadline_exhausted'); if (ms) await sleep(ms); }
  async function call(method, params) {
    if (!READ_METHODS.includes(method)) throw new ProbeError('non_read_method_excluded');
    if (active) throw new ProbeError('concurrent_read_excluded');
    active = true;
    try {
      if (lastEnd !== null) await delay(Math.max(0, intervalMs - (now() - lastEnd)));
      const readDeadline = Math.min(deadline, now() + readBudgetMs), readRemaining = () => Math.max(0, readDeadline - now());
      const read = { method, params, budget_ms: Math.min(readBudgetMs, remaining()), attempts: [], status: 'pending' }; reads.push(read);
      let failure;
      for (let number = 1; number <= attempts; number++) {
        if (!readRemaining()) { failure = new ProbeError(remaining() ? 'read_deadline_exhausted' : 'run_deadline_exhausted'); break; }
        const request = { jsonrpc: '2.0', id: ++id, method, params };
        const attempt = { number, request, started_at: new Date(now()).toISOString(), timeout_ms: Math.min(timeoutMs, readRemaining()), status: 'pending', response: null };
        read.attempts.push(attempt); await onProgress(); const begin = now();
        try {
          const response = await fetchImpl(OFFICIAL_RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request), signal: AbortSignal.timeout(attempt.timeout_ms) });
          attempt.http_status = response.status; const body = await response.text();
          try { attempt.response = JSON.parse(body); } catch { attempt.response = { non_json_body: body.slice(0, 4096), truncated: body.length > 4096 }; }
          if (!remaining()) throw new ProbeError('run_deadline_exhausted');
          if (!readRemaining()) throw new ProbeError('read_deadline_exhausted');
          if (!response.ok) throw new ProbeError(`http_${response.status}`, response.status === 429 || response.status >= 500);
          const rpc = attempt.response;
          if (!rpc || rpc.jsonrpc !== '2.0' || rpc.id !== request.id || (('error' in rpc) === ('result' in rpc))) throw new ProbeError('invalid_rpc_envelope');
          if (rpc.error) throw new ProbeError('rpc_error', rpc.error.code === -32005 || /timeout|temporar|busy|rate.limit/i.test(String(rpc.error.message)), { code: rpc.error.code, message: rpc.error.message });
          attempt.status = 'success'; read.status = 'success'; read.result = rpc.result; return rpc.result;
        } catch (error) {
          failure = networkError(error); attempt.status = 'failed'; attempt.failure = { kind: failure.kind, detail: failure.detail, retryable: failure.retryable };
        } finally { attempt.elapsed_ms = Math.max(0, now() - begin); attempt.ended_at = new Date(now()).toISOString(); lastEnd = now(); await onProgress(); }
        if (!failure.retryable || number === attempts) break;
        const wait = Math.min(2000, backoffMs * number);
        if (readRemaining() <= wait) { failure = new ProbeError(remaining() ? 'read_deadline_exhausted' : 'run_deadline_exhausted'); break; }
        try { await delay(wait); } catch (error) { failure = error; break; }
      }
      read.status = 'failed'; read.failure = { kind: failure.kind, detail: failure.detail }; await onProgress(); throw failure;
    } finally { active = false; }
  }
  return { call, reads, remaining, limits: { endpoint: OFFICIAL_RPC, request_timeout_ms: timeoutMs, max_attempts_per_read: attempts, logical_read_budget_ms: readBudgetMs, total_budget_ms: budgetMs, interval_ms: intervalMs, concurrency: 1 } };
}
