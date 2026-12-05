import { createReadClient } from './rpc-read-client.mjs';

/** Fixed chain/block; read-only, sequential retries. Each phase has a 60-second budget. */
export async function checkForkPin({ expectedBlockHash, fetchImpl = fetch, now = Date.now, sleep, onProgress = () => {} }) {
  if (!/^0x[0-9a-f]{64}$/.test(expectedBlockHash)) throw new Error('Invalid expected pinned block hash');
  let client;
  client = createReadClient({
    fetchImpl, now, ...(sleep ? { sleep } : {}), timeoutMs: 30000,
    attempts: 3, readBudgetMs: 45000, budgetMs: 60000,
    onProgress: () => onProgress({ reads: client.reads, limits: client.limits }),
  });
  const evidence = () => ({ reads: client.reads, limits: client.limits });
  try {
    const chain = await client.call('eth_chainId', []);
    if (chain !== '0xabe5') return { ok: false, error: 'wrong_chain', observed_chain: chain, ...evidence() };
    const block = await client.call('eth_getBlockByNumber', ['0x3f8093', false]);
    const response = client.reads.at(-1).attempts.at(-1).response;
    if (block?.number !== '0x3f8093' || block?.hash !== expectedBlockHash) {
      return { ok: false, error: 'pinned_header_mismatch', response, ...evidence() };
    }
    return { ok: true, response, ...evidence() };
  } catch (error) {
    return { ok: false, error: error.kind ?? error.name, detail: error.detail ?? null, ...evidence() };
  }
}
