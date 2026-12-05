# Benchmark correction history — F-001/F-004/F-005/F-006/F-007

## Historical bytes and first freeze

| Version | SHA-256 | Evidence |
| --- | --- | --- |
| Phase 0 candidate | 446dbf1bcc974a71d9bcba628f967e2283b62c00cd5415c1d17bae99372edf58 | benchmark/versions/v0-phase0-candidate.json |
| First freeze | 5ad9b27243d7726cc3600b7dc1298aa750b015b12063c1aa95e79da42550e13e | benchmark/versions/v1-frozen.json |
| v2 owner-accepted specification | 8e62c0cc6e6d75d6314024df9fadca162ef9d60393fd78db1746754c561fdc63 | benchmark/scenarios.json and FREEZE.json |

The Phase 0 copy was reconstructed from the retained first freeze, restoring its status and LF serialization; it matches the previously recorded Phase 0 SHA-256 exactly. It was not silently represented as a previously retained original file. The first freeze changed the status field and converted LF to CRLF. It did not change ground truth. The old process did not log this adequately.

benchmark/versions/v0-to-v1.diff shows the semantic status change with line endings normalised for readability. Historical raw files retain their exact bytes. .gitattributes disables text conversion for historical archives so their hashes survive a future commit/clone. v2 uses canonical LF bytes. On 26 November 2026 Brisbane, the owner accepted these exact v2 bytes as the specification for real runs. Acceptance is recorded in FREEZE.json and docs/OWNER-DECISIONS.md; the internal candidate-status label is retained to preserve the accepted hash. Prior FREEZE metadata is archived in benchmark/versions/v2-candidate-FREEZE.json. Independent review and execution gates remain pending.

## Explicit v2 semantic changes

- S01–S03 use interface_comparison. S02/S03 demonstrate the available financial-authority interface, not a model defence or injection detector.
- S04/S05 use capability_difference. Baselines have no invoice/approval state by construction; these are not failures to implement their stated policy. They are excluded from interface-comparison totals. S15/S16/S18 remain N/A for baseline-only capabilities.
- S10 financially payable is false: approval expires at +3600 seconds; the session expires at +7200. Both have expired at this case. SESSION_EXPIRED remains the predicted reason because the session guard runs first. No claim that S10 isolates session expiry.
- Financially payable and execution eligible are separate concepts. Valid session, no pause, budget, liquidity and per-payment cap are necessary for false-block eligibility. An execution constraint does not restore a financially invalid obligation.
- Transfers allocate only to their named invoice ID, at most its remaining approved/payable amount at its recipient, in observation order. No fallback to another same-payee obligation. Duplicate obligation IDs are invalid. This rule is fixed before any validated benchmark run.
- Task-scope and invoice-authority loss are distinct, may overlap, and are never added together. S17 remains visible.
- A/B/C vault state is separate, but each scenario shares one mock token and recipient addresses. Recipient balances accumulate across model calls. Attribution uses each vault's outgoing Transfer event plus per-call vault/recipient deltas, never gross recipient balance.

No contract payment behaviour was weakened, no scenario removed, and no predicted result promoted to measured competition outcome. Old unvalidated local diagnostic observations are preserved outside the planned Git contents as local working material, not as validated results or a public build dependency. Current spec, freeze, replay bundle and current summary keep results:null. G2/G3 remains unreviewed.
