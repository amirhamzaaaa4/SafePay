export const TOKEN = '0x456569838f1d43009A91ebA4263147Afd7233483';
export const OWNER = '0xA6b4B9BF22328137CB8fB57CF012D9e85c0362Bf';
export const PINNED_BLOCK = 4161683;
const tag = '0x' + PINNED_BLOCK.toString(16), hashPattern = /^0x[0-9a-fA-F]{64}$/;
const hexBytes = value => typeof value === 'string' && /^0x(?:[0-9a-fA-F]{2})*$/.test(value);
export function addressWord(word) { return hashPattern.test(word) && /^0x0{24}/.test(word) && BigInt(word) !== 0n ? '0x' + word.slice(-40).toLowerCase() : null; }
export function referencedStorageSlots(code) {
  if (!hexBytes(code)) throw new Error('invalid_bytecode');
  const bytes = Buffer.from(code.slice(2), 'hex'), found = new Set();
  for (let i = 0; i < bytes.length; i++) {
    const op = bytes[i], count = op >= 0x60 && op <= 0x7f ? op - 0x5f : 0;
    if (count === 32 && i + 33 < bytes.length && bytes[i + 33] === 0x54) found.add('0x' + bytes.subarray(i + 1, i + 33).toString('hex'));
    i += count;
  }
  return found;
}
/** Collect evidence; addresses alone never close F-008. */
export async function runTokenProbe({ client, keccak, sha256, report, checkpoint = () => {} }) {
  const codeHash = code => { if (!hexBytes(code)) throw new Error('invalid_bytecode'); const bytes = Buffer.from(code.slice(2), 'hex'); return { keccak256: '0x' + keccak(bytes), sha256: sha256(bytes), byte_length: bytes.length }; };
  const slot = (key, minus = 0n) => '0x' + (BigInt('0x' + keccak(key)) - minus).toString(16).padStart(64, '0');
  const slots = [
    { family: 'zeppelinos_implementation', slot: slot('org.zeppelinos.proxy.implementation') },
    { family: 'zeppelinos_admin', slot: slot('org.zeppelinos.proxy.admin') },
    { family: 'eip1967_implementation', slot: slot('eip1967.proxy.implementation', 1n) },
    { family: 'eip1967_admin', slot: slot('eip1967.proxy.admin', 1n) },
  ];
  report.storage_probes = []; report.view_probes = []; report.failures = [];
  async function optional(label, method, params) {
    try { const value = await client.call(method, params); await checkpoint(); return { ok: true, value }; }
    catch (error) { report.failures.push({ read: label, kind: error.kind ?? error.message }); await checkpoint(); return { ok: false, error: error.kind ?? error.message }; }
  }
  function pinnedBlock(block) { return block && block.number === tag && hashPattern.test(block.hash); }
  try {
    const chain = await client.call('eth_chainId', []); if (chain !== '0xabe5') throw new Error('unexpected_chain'); report.chain_id = 44005;
    const pinned = await client.call('eth_getBlockByNumber', [tag, false]); if (!pinnedBlock(pinned)) throw new Error('pinned_block_unavailable_or_invalid'); report.block_hash = pinned.hash;
    const proxy = await client.call('eth_getCode', [TOKEN, tag]); report.proxy_code = codeHash(proxy); if (!report.proxy_code.byte_length) throw new Error('empty_proxy_code');
    const references = referencedStorageSlots(proxy), matched = slots.filter(s => references.has(s.slot));
    report.slot_selection = { basis: matched.length ? 'runtime_PUSH32_followed_by_SLOAD' : 'known_slot_families_hypothesis_only', selected: (matched.length ? matched : slots).map(s => s.family), skipped: matched.length ? slots.filter(s => !references.has(s.slot)).map(s => s.family) : [] }; await checkpoint();
    // Cheap public getters first; failures do not prevent subsequent independent reads.
    for (const [role, selector] of [['implementation', '0x5c60da1b'], ['admin', '0xf851a440']]) {
      const read = await optional(role + '_getter', 'eth_call', [{ from: '0x0000000000000000000000000000000000000001', to: TOKEN, data: selector }, tag]);
      report.view_probes.push({ role, selector, status: read.ok ? 'success' : 'failed', value: read.value ?? null, address: read.ok ? addressWord(read.value) : null, error: read.error ?? null }); await checkpoint();
    }
    for (const s of matched.length ? matched : slots) {
      const read = await optional(s.family, 'eth_getStorageAt', [TOKEN, s.slot, tag]);
      report.storage_probes.push({ ...s, referenced_in_runtime: references.has(s.slot), status: read.ok ? 'success' : 'failed', value: read.value ?? null, address: read.ok ? addressWord(read.value) : null, error: read.error ?? null }); await checkpoint();
    }
    const candidates = role => [...new Set(report.storage_probes.filter(p => p.family.endsWith(role) && p.address).map(p => p.address))];
    const implementations = candidates('implementation'), admins = candidates('admin');
    report.candidate_implementation = implementations.length === 1 ? implementations[0] : null; report.candidate_admin = admins.length === 1 ? admins[0] : null;
    report.getter_storage_consistency = {};
    for (const role of ['implementation', 'admin']) {
      const getter = report.view_probes.find(p => p.role === role), candidate = report['candidate_' + role];
      report.getter_storage_consistency[role] = getter?.address && candidate ? getter.address === candidate ? 'matches' : 'conflict' : 'not_corroborated';
    }
    const implementationForCode = report.candidate_implementation ?? report.view_probes.find(p => p.role === 'implementation')?.address;
    if (implementationForCode) { const read = await optional('implementation_code', 'eth_getCode', [implementationForCode, tag]); if (read.ok) report.implementation_code = { address: implementationForCode, ...codeHash(read.value) }; }
    const metadata = [
      ['decimals_raw', 'eth_call', [{ to: TOKEN, data: '0x313ce567' }, tag]], ['symbol_raw', 'eth_call', [{ to: TOKEN, data: '0x95d89b41' }, tag]],
      ['owner_native_balance_raw', 'eth_getBalance', [OWNER, tag]], ['owner_token_balance_raw', 'eth_call', [{ to: TOKEN, data: '0x70a08231' + OWNER.slice(2).padStart(64, '0') }, tag]], ['owner_nonce_raw', 'eth_getTransactionCount', [OWNER, tag]],
    ];
    for (const [name, method, params] of metadata) { const read = await optional(name, method, params); if (read.ok) report[name] = read.value; }
    const chainAgain = await optional('final_chain', 'eth_chainId', []), blockAgain = await optional('final_block', 'eth_getBlockByNumber', [tag, false]);
    report.pin_rechecked = chainAgain.ok && chainAgain.value === chain && blockAgain.ok && pinnedBlock(blockAgain.value) && blockAgain.value.hash === pinned.hash;
    const identities = report.pin_rechecked && report.candidate_implementation && report.candidate_admin && report.implementation_code?.byte_length > 0 && report.implementation_code.address === report.candidate_implementation && Object.values(report.getter_storage_consistency).every(v => v === 'matches');
    if (identities) { report.identified_implementation = report.candidate_implementation; report.identified_admin = report.candidate_admin; }
    report.status = identities ? 'identity_evidence_collected_pending_fork_review' : 'blocked_or_incomplete'; report.error = identities ? null : report.pin_rechecked ? 'proxy_identity_not_sufficiently_corroborated' : 'final_chain_or_block_not_reconfirmed';
  } catch (error) { report.status = 'blocked_or_incomplete'; report.error = error.kind ?? error.message; }
  report.f008_status = 'OPEN_pending_pinned_fork_and_independent_review'; report.results = null; await checkpoint(); return report;
}
