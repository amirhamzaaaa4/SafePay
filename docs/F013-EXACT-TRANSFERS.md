# F-013 - exact payment balance deltas

Parent revision: `b44a1f0f5822a4692716c00fb3da469560201aff`. On 27 November 2026 Brisbane, the owner approved adding exact payment debit/credit checks to all three models, with new tests and independent review. This is a local correction candidate, not deployment or next-gate approval.

## Change

Both SafePayVault.pay(invoiceId) and BaselineVault.pay(recipient, amount) use the same internal VaultControls._transferExact helper. It reads vault and recipient balances, performs SafeERC20.safeTransfer, and reads both balances again. Success requires a vault debit and recipient credit exactly equal to the payment amount. Direction checks precede subtraction so a balance increase/decrease cannot produce an arithmetic panic instead of the intended error.

A mismatch reverts with UnexpectedTokenBalanceDelta(), restoring the token state, invoice state and all spend buckets in the transaction. A settlement event is emitted only after the helper succeeds. This is a reverting token-compatibility failure, not a successful transaction carrying a policy BLOCKED event. Existing Reason enum ordering, payment interfaces and event encodings remain unchanged. False-return and reverting transfers still fail; ordinary no-return tokens remain supported if the balances match.

The exact same helper applies to models A, B and C so token-behavior checks remain a common control. It adds four balanceOf calls per attempted transfer after policy checks. It does not change invoice authority, budget rules or the accepted benchmark's predictions/ground truth. The accepted specification remains `8e62c0cc6e6d75d6314024df9fadca162ef9d60393fd78db1746754c561fdc63` without a byte change. The new hostile-token regressions are separate from that frozen benchmark.

Scope is payment settlement. The existing owner-only, paused withdrawal path is unchanged; it does not mark invoices paid or consume the payment budget.

## Regression coverage

The new local fixture exercises recipient fees, sender fees, true-with-no-transfer (including a plausible Transfer event), recipient bonuses, underdebits, debit-without-credit, increasing vault balances and decreasing recipient balances. Tests check all three models, nonzero existing spend/recipient balances, every spend bucket, invoice state, token supply/balances, and retrying the same invoice after normal token behavior is restored. One-base-unit fee cases, a fixed-seed amount/mode fuzz test and normal/no-return success cases are included. This fixture is synthetic and does not claim any such behavior exists in the pinned tUSD8 implementation.

Before the guard, the new suite reported 11 expected rejection-test failures and two supported-transfer passes against the exact parent payment sources. Actual post-change counts and hashes are recorded in evidence after execution; no pass is implied by this design note.

## Residual assumption and review gate

Balance reporting remains trusted. A malicious token implementation can lie consistently about balances; the checks cannot prove its honesty, prevent upgrades or protect future funds from admin pause/blacklist/rebase behavior. Rebase or fee behavior that changes observed deltas causes payments to revert, which trades availability for the exact-settlement invariant. Token admin trust is still explicit.

The earlier owner-run pinned fork belongs to the parent source and is retained as historical evidence. The subsequent successful modified-source fork below supplies compatibility evidence for the exact working source. Independent diff/evidence review is still required before any deployment. No real transaction, signature, transfer, faucet or publication is authorised. Results stay null; no financial outcome claim is made.

## Subsequent fork attempt and retry-wrapper correction

The owner attempted the modified-source fork. The old wrapper timed out during its single 10-second header check, before launching Forge: zero tests ran. This does not establish token compatibility or a contract failure. The attempt is archived under docs/evidence/fork-history. The wrapper now uses bounded sequential retries and mandatory chain/header checks; see PROBE-CONNECTIVITY.md and the separate fork-retry validation evidence. The original f013-validation.json is a snapshot from before this connectivity follow-up and is not rewritten as a current full-workspace manifest. At that stage a new successful fork and independent review were still required. The owner subsequently completed the fork successfully, as recorded below; independent review remains pending.

## Successful modified-source fork - 27 November 2026 Brisbane

The owner reran the revised wrapper successfully: one testPinnedRealTokenBalanceDeltas() passed. Pre/post chain and block reads all succeeded on the first attempt at chain 44005, block 4161683, unchanged block hash. All ten recorded source fingerprints match current source, including the F-013 contracts and retry wrapper. Raw summary SHA-256: `78e0fa72e25b1d9e16ded490df32448542eec85ce71fc53c948751757d2fe713`. Exact raw artifacts are archived by that summary digest under fork-history; offline inspection is recorded in f013-fork-audit.json.

This validates the SafePayVault funding/settlement path against pinned historical token state in local simulation. A/B exact-delta coverage remains in the offline fixture tests; no A/B real-token fork claim is added. No signing, broadcast or public transfer occurred. The earlier timeout and agent DNS diagnostics remain historical evidence, not current blockers for this successful owner run. The raw OPEN_pending_pinned_fork_or_independent_review label is preserved unchanged; the remaining gate is independent F-013 and wrapper review. Changes remain uncommitted against b44a1f0 and results/scores remain null.

## Static review and F-016 - 27 November 2026

The owner relayed an independent Claude Code diff/test/evidence review: logic sound, no bypass found; F-013 mitigated pending the reviewer's independent offline run or explicit owner acceptance of the existing execution evidence. The reviewer did not run tests or the fork; author/owner-run passes are not relabelled as independent execution.

F-016 is informational. A token with hooks can permit balance changes during transfer and cause the exact-delta check to revert; general hook-token compatibility is not claimed. Balance reporting remains trusted. The cosmetic blank line in SafePayVault.sol is retained for now so the reviewed/tested source hashes are unchanged. No code behavior is changed for this note.

Next action is the independent offline rerun on an exact scratch copy of the current source. The existing owner approval for this correction included new tests and review; this is still local review scope, not next-phase permission. Only after review/evidence acceptance should the owner create a separate F-013 commit and have its blobs/revision verified. No deployment, signing, transfer, faucet or publication is approved.
