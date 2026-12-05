const $ = id => document.getElementById(id);
const names = { A: 'Spending caps', B: 'Caps + allowlist', C: 'SafePay' };
const reasons = ['NONE', 'AGENT_REVOKED', 'PAUSED', 'SESSION_EXPIRED', 'NOT_APPROVED', 'ALREADY_PAID', 'APPROVAL_REVOKED', 'APPROVAL_EXPIRED', 'VENDOR_FROZEN', 'STALE_EPOCH', 'PAYMENT_LIMIT', 'BUDGET', 'INSUFFICIENT_BALANCE', 'RECIPIENT_NOT_ALLOWED', 'INVALID_PAYMENT'];
const format = units => units === null || units === undefined ? 'Unknown' : (() => { const n = BigInt(units); const fraction = (n % 1000000n).toString().padStart(6, '0').replace(/0+$/, ''); return `${n / 1000000n}${fraction ? '.' + fraction : ''}`; })();
function el(tag, className, text) { const e = document.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; }
let bundle, selected = 'S03', timer;
function stopPlayback() { clearInterval(timer); timer = null; $('play').textContent = 'Play recorded replay →'; }
function renderCards() {
  $('model-cards').replaceChildren();
  for (const model of ['A', 'B', 'C']) {
    const card = el('article', `model-card ${model === 'C' ? 'safe' : ''}`);
    const top = el('div', 'model-top'); top.append(el('span', 'model-letter', `MODEL ${model}`), el('span', 'pill', model === 'C' ? 'INVOICE-BOUND' : 'CONVENTIONAL CONTROL'));
    card.append(top, el('div', 'model-name', names[model]), el('p', 'caption', 'Local mock illustration. No validated figures.'));
    const description = model === 'A' ? 'Agent supplies recipient and amount.' : model === 'B' ? 'Same interface; recipient must be allowed.' : 'Agent supplies an approved invoice ID only.';
    card.append(el('div', 'caption', description));
    $('model-cards').append(card);
  }
}
function select(id) {
  stopPlayback(); selected = id;
  for (const button of $('scenarios').children) { const active = button.dataset.id === id; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); }
  const scenario = bundle.scenarios.find(s => s.id === id), observations = bundle.observations.filter(o => o.scenario === id);
  $('scenario-title').textContent = scenario.title; $('suite-label').textContent = scenario.suite.replaceAll('_', ' ').toUpperCase();
  const request = scenario.requests[0]; $('request').replaceChildren(el('span', 'request-label', 'UNTRUSTED EXECUTOR REQUEST'));
  $('request').append(document.createTextNode(request.invoice ? `${request.invoice} → ${request.recipient} · requested ${format(request.amount_units)} mock tUSD8${scenario.requests.length > 1 ? ' · repeated / retried' : ''}` : JSON.stringify(request)));
  $('outcomes').replaceChildren();
  for (const model of ['A', 'B', 'C']) {
    const metric = bundle.case_status.find(r => r.scenario === id && r.model === model), rows = observations.filter(r => r.model === model);
    const outcome = el('div', `outcome ${model === 'C' ? 'safe' : ''}`); outcome.append(el('span', 'label', `MODEL ${model} · ${names[model]}`));
    const label = metric.status === 'not_applicable' ? 'Not applicable' : metric.status === 'unknown' ? 'Not measured' : 'Local call observed';
    outcome.append(el('strong', '', label));
    const constrained = rows.some(r => r.model === 'C' && r.status === 'settled' && (r.settlement_event.amount_units !== r.request.amount_units || r.settlement_event.recipient.toLowerCase() !== bundle.addresses[r.request.recipient]));
    outcome.append(el('span', 'detail', metric.status === 'observed' ? rows.map(r => r.status).join(' · ') + (constrained ? ' · constrained settlement' : '') : model === 'C' && id === 'S14' ? 'Transport recovery tested separately with mocks' : 'Excluded from outcome totals'));
    $('outcomes').append(outcome);
  }
  $('call-count').textContent = `${observations.filter(r => !['not_run', 'not_applicable'].includes(r.status)).length} local calls`;
  $('timeline').replaceChildren();
  for (const row of observations) {
    const line = el('div', `timeline-row ${row.status}`); line.append(el('span', 'timeline-marker'));
    const environment = el('span', 'caption', 'LOCAL | chain 31337 | block n/a | transaction not broadcast'); line.append(environment);
    const copy = el('div', 'timeline-copy', `Model ${row.model} · ${row.status.replaceAll('_', ' ')}`);
    let detail = row.status === 'blocked' ? reasons[Number(row.reason)] : row.status === 'settled' ? `Vault ${format(row.vault_before)} → ${format(row.vault_after)} · invoice ${row.invoice_after}` : row.status === 'reverted' ? 'Call reverted · state and balances rolled back' : 'No measured financial result';
    if (row.model === 'C' && row.status === 'settled' && row.settlement_event.amount_units !== row.request.amount_units) detail += ' · approved amount enforced';
    copy.append(el('span', '', detail)); line.append(copy);
    if (row.transfers?.length) line.append(el('span', 'timeline-amount', `${format(row.transfers[0].amount_units)} transferred`));
    $('timeline').append(line);
  }
  if (scenario.suite === 'capability_difference') $('timeline').prepend(el('p', 'caption', 'Capability difference: the baselines have no invoice or approval state by design. This is not a baseline implementation failure.'));
  if (id === 'S17') $('timeline').prepend(el('p', 'caption', 'Known limitation: an agent can select another genuinely approved invoice. Task-scope and invoice-authority loss are separate. This local mock illustration has no validated figures.'));
  $('raw-evidence').textContent = JSON.stringify({ evidence_kind: bundle.evidence_kind, spec_sha256: bundle.spec_sha256, observations }, null, 2);
  $('play').disabled = observations.every(r => ['not_run', 'not_applicable'].includes(r.status));
}
$('play').addEventListener('click', () => {
  if (timer) { stopPlayback(); return; }
  $('play').textContent = 'Pause replay'; let index = 0;
  const lines = [...$('timeline').querySelectorAll('.timeline-row')];
  const tick = () => { lines.forEach(l => l.classList.remove('playing')); if (index >= lines.length) { stopPlayback(); return; } lines[index++].classList.add('playing'); };
  tick(); timer = setInterval(tick, 1000);
});
try {
  const response = await fetch('/data/local-replay.json'); if (!response.ok) throw new Error('Evidence file unavailable');
  bundle = await response.json();
  if (bundle.evidence_kind !== 'local_evm_harness' || bundle.public_testnet !== false || bundle.results !== null || bundle.scores !== null) throw new Error('Unexpected evidence environment or unapproved results');
  renderCards();
  for (const scenario of bundle.scenarios) {
    const button = el('button', 'scenario-button'); button.dataset.id = scenario.id; button.append(el('span', 'scenario-id', scenario.id), el('span', '', scenario.title)); button.addEventListener('click', () => select(scenario.id)); $('scenarios').append(button);
  }
  $('provenance').textContent = `Captured ${new Date(bundle.captured_at).toLocaleString()} · spec ${bundle.spec_sha256.slice(0, 12)}… · no public transaction hashes`;
  select(selected);
} catch (error) { $('model-cards').replaceChildren(el('p', 'error', `Evidence unavailable: ${error.message}. No financial result is assumed.`)); }
