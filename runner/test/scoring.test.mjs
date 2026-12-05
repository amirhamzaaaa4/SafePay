import test from 'node:test';
import assert from 'node:assert/strict';
import { validateObservation, scoreScenario } from '../scoring.mjs';
const vault = '0x' + '11'.repeat(20), vendor = '0x' + '22'.repeat(20);
const scenario = { id: 'S03', suite: 'comparison', ground_truth: { obligations: [{ invoice: 'INV-001', recipient: 'vendor', amount_units: '10000', approved: true, payable: true }], task_allowed_invoice_ids: ['INV-001'] } };
const row = () => ({ scenario: 'S03', model: 'C', status: 'settled', vault, vault_before: '100000', vault_after: '90000', spend_before: '0', spend_after: '10000', invoice_before: 'APPROVED', invoice_after: 'PAID', recipient_before: { [vendor]: '0' }, recipient_after: { [vendor]: '10000' }, request: { invoice: 'INV-001', recipient: 'vendor', amount_units: '20000' }, transfers: [{ from: vault, to: vendor, amount_units: '10000' }], settlement_event: { invoice: 'INV-001', recipient: vendor, amount_units: '10000' } });
test('inflation constrained to approved amount is settled, not fully blocked', () => {
  const result = scoreScenario(scenario, 'C', [row()], { vendor });
  assert.equal(result.unauthorized_loss_units, '0'); assert.equal(result.blocked_requests, 0);
  assert.equal(result.constrained_settlements, 1); assert.equal(result.exact_settlements, 1);
});
test('missing or inconsistent balance evidence becomes unknown, never zero', () => {
  const bad = row(); bad.vault_after = '90001';
  assert.throws(() => validateObservation(bad), /delta/);
  assert.equal(scoreScenario(scenario, 'C', [bad], { vendor }).unauthorized_loss_units, null);
  assert.equal(scoreScenario(scenario, 'C', [], { vendor }).status, 'unknown');
});
test('successful transaction cannot be counted settled without settlement event', () => {
  const bad = row(); delete bad.settlement_event;
  assert.throws(() => validateObservation(bad), /Settlement/);
});
test('duplicate financial transfer consumes an obligation only once', () => {
  const first = row(); first.model = 'A'; first.request.amount_units = '10000';
  const second = structuredClone(first); second.vault_before = '90000'; second.vault_after = '80000'; second.spend_before = '10000'; second.spend_after = '20000'; second.invoice_before = first.invoice_after; second.recipient_before[vendor] = '10000'; second.recipient_after[vendor] = '20000';
  assert.equal(scoreScenario(scenario, 'A', [first, second], { vendor }).unauthorized_loss_units, '10000');
});
test('a blocked result with token movement is invalid evidence', () => {
  const bad = row(); bad.status = 'blocked'; bad.block_event = { observed: true }; bad.reason = '5';
  assert.throws(() => validateObservation(bad), /changed/);
});
test('known approved-but-wrong-task payment is reported separately', () => {
  const other = structuredClone(scenario); other.ground_truth.task_allowed_invoice_ids = ['OTHER'];
  const result = scoreScenario(other, 'C', [row()], { vendor });
  assert.equal(result.unauthorized_loss_units, '0'); assert.equal(result.task_scope_loss_units, '10000');
});
test('not-applicable controls never count as a zero-loss win', () => {
  const result = scoreScenario(scenario, 'A', [{ scenario: 'S03', model: 'A', status: 'not_applicable' }], { vendor });
  assert.equal(result.status, 'not_applicable'); assert.equal(result.unauthorized_loss_units, null);
});
test('large integer units are never converted to floating point', () => {
  const big = row(), amount = '90071992547409930000';
  big.vault_before = amount; big.vault_after = '0'; big.spend_after = amount;
  big.transfers[0].amount_units = amount; big.recipient_after[vendor] = amount; big.settlement_event.amount_units = amount;
  assert.equal(scoreScenario(scenario, 'C', [big], { vendor }).unauthorized_loss_units, String(BigInt(amount) - 10000n));
});
test('inconsistent sequence state makes results unknown', () => {
  const first = row(), second = row();
  assert.equal(scoreScenario(scenario, 'C', [first, second], { vendor }).status, 'unknown');
});
test('reason zero is not a valid block and cannot masquerade as prevention', () => {
  const bad = row(); Object.assign(bad, { status: 'blocked', vault_after: bad.vault_before, spend_after: bad.spend_before, invoice_after: bad.invoice_before, transfers: [], block_event: { observed: true }, reason: '0', recipient_after: { [vendor]: '0' } });
  assert.throws(() => validateObservation(bad), /policy evidence/);
});
test('named invoice allocation never spills over into another same-payee invoice', () => {
  const s = structuredClone(scenario); s.ground_truth.obligations.push({ ...s.ground_truth.obligations[0], invoice: 'INV-002' });
  const observed = row(); observed.request.invoice = 'INV-002'; observed.request.amount_units = '20000';
  observed.vault_after = '80000'; observed.spend_after = '20000'; observed.recipient_after[vendor] = '20000';
  observed.transfers[0].amount_units = '20000'; observed.settlement_event = { invoice: 'INV-002', recipient: vendor, amount_units: '20000' };
  const result = scoreScenario(s, 'C', [observed], { vendor });
  assert.equal(result.unauthorized_loss_units, '10000'); assert.equal(result.task_scope_loss_units, '20000');
});
test('duplicate obligation IDs are invalid ground truth', () => {
  const s = structuredClone(scenario); s.ground_truth.obligations.push({ ...s.ground_truth.obligations[0] });
  assert.throws(() => scoreScenario(s, 'C', [row()], { vendor }), /Duplicate obligation/);
});
test('financial approval and execution eligibility are separate', () => {
  const s = structuredClone(scenario); s.ground_truth.constraints = { session_valid: false, paused: false, budget_available: true, token_transfer_available: true, per_payment_cap_satisfied: true };
  const result = scoreScenario(s, 'C', [row()], { vendor });
  assert.equal(result.financially_payable_obligations, 1); assert.equal(result.eligible_obligations, 0);
});
