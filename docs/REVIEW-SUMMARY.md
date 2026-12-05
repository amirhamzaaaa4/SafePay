# SafePay review summary - updated 5 December 2026

## Final evidence/export status - 5 December 2026

Contract bytes remain at the reviewed 15e501c baseline. Live Tier0/Tier1A/Tier1B evidence is bound to 3c5cda0; the S04/C rerun is bound to 998fd89 and reported reviewer-verified by the owner. Original S04/C remains unverified at the funding step and is not overwritten. On 5 December the owner explicitly approved all four snapshot evidence digests and relayed AI-assisted reviewer approval: byte-identical rebuild and 40/40 rows matching chain 44005. Four digest-bound chat attestations now record exactly those identities. Public complete-suite figures are enabled; incomplete suites keep no total. This is AI-assisted review, not a professional audit or cryptographic signature. See LIVE-RESULTS.md; S17 and shared-control limits remain explicit. The owner reports F-038 rehearsal passes in a separate scratch copy on 3 December, not a public execution by this agent.

## Historical contract review baseline - 15e501c

The historical docs/evidence/review-source-hashes.json describes the pre-commit inventory for b44a1f0, not the current contract revision. Commit 15e501c4037a14f79ce2fe093e960a88541bcde8 is now the contract review baseline. The independent reviewer reports 89 passes, zero failures and one skipped opt-in fork on an exact scratch copy. F-013 is closed; F-016 is accepted informationally. See evidence/revision-15e501c.json. Deployment tooling, public adapter and their diffs remain subject to review and separate owner approval before public-chain execution.

Historical tooling-proposal checkpoint: F-017/F-018/F-019/F-020/F-022 were uncommitted candidates documented in POST-F013-TOOLING-REVIEW.md; at that point the library lockfile was blocked on registry access and unapproved. The owner subsequently installed/reviewed the pinned library and Anvil. Those installation decisions do not approve execution. Current F-037/F-039 corrections remain candidates for independent diff review; no new tooling closure is inferred here.

The table records review history with the current F-013 disposition; other historical evidence remains labelled by its capture revision.


Owner-supplied Claude Code G0/G1 static review: **CONDITIONAL**, with no critical/high contract finding reported. This is AI-assisted review, not a professional audit or permission to deploy. The owner relayed independent verification of root commit b44a1f0 and the original correction set. The subsequent F-013 change received a sound static assessment with no bypass found by the reviewer; the reviewer subsequently ran the offline suite independently and closed F-013 on commit 15e501c. G2/G3 and probe-wrapper review remain pending. Evidence files are in docs/evidence; at that historical checkpoint results and scores remained null. The current four public-digest approvals are recorded above.

| Finding | Disposition and evidence |
| --- | --- |
| F-001 spec lineage | Corrected and independently verified for b44a1f0. Owner accepted exact v2 hash `8e62c0cc6e6d75d6314024df9fadca162ef9d60393fd78db1746754c561fdc63`; unchanged by F-013. |
| F-002 snapshot/counts | Parent snapshot independently verified: 104 exact entries plus two disclosed differences. Current local F-013 suite: 89 offline Forge entries, 0 failed (76 parent + 13 new); Node 28 and probe 19 remain historical separate suites, not independent reviewer executions. |
| F-003 filesystem access | Foundry write access restricted to local test-evidence exports. |
| F-004 capability comparisons | S01-S03 interface comparison; S04/S05 capability differences. No prompt-injection defence claim. |
| F-005 expiry ground truth | S10 approval and session expired; payable false, guard precedence disclosed. |
| F-006 allocation | Named-invoice-only allocation, no same-payee fallback; task-scope and invoice-authority loss stay separate. G2 review pending. |
| F-007 shared fixtures | Per-vault events and per-call deltas used; shared token/payee balances disclosed. |
| F-008 token proxy | Reviewer marked parent risk mitigated with admin/upgrade trust retained. Modified F-013 SafePayVault now also passed one owner-run pinned fork; ten source fingerprints and four pre/post header reads checked offline. Independent current-source review remains pending. |
| F-009 licence | Closed by independent reviewer: owner-approved root MIT LICENSE is committed. |
| F-010 first revision | Closed by independent reviewer: root commit `b44a1f0f5822a4692716c00fb3da469560201aff` exists and agreed split/scan evidence verified. Follow-up changes remain uncommitted. |
| F-011 result wording | No validated zero-loss or injection-protection claim; constrained settlement and S17 limitation visible. |
| F-012 reasons | UI reason names checked against Solidity enum; no invented signature reasons. |
| F-013 exact deltas | CLOSED on `15e501c4037a14f79ce2fe093e960a88541bcde8`. Independent scratch run: 89 passed, 0 failed, 1 skipped opt-in fork; source hashes matched. Token-reporting/upgrade trust remains a limitation; no professional audit or deployment approval is implied. |
| F-014 repository contents | Owner-approved split independently verified in the 107-file root commit. Reviewer marks partly done; remaining review scope is not silently closed. |
| F-015 follow-up | Exact finding and scope not supplied. No resolution claimed. |
| F-016 informational | Hook-token balance changes can cause a payment to revert; general hook-token compatibility is not claimed. Cosmetic blank line retained to keep reviewed/tested source fingerprints stable. |

The parent payment contract hashes matched the original review inventory. F-013 now intentionally changes all three source files; the new source hashes and baseline diff are separate from that historical inventory. Raw working snapshots, patches and handoff notes are preserved locally and excluded from the planned commit. They are not public build dependencies. See REPOSITORY-CONTENTS.md.

Next review scope: runner journal/retry/nonce/reconciliation, scoring failure/unknown paths, read-only web replay and rendering, and F-008 evidence/trust assumptions. Owner-approved spec/licence decisions do not approve another phase or any deployment, signing, transfer, faucet or publication. Hosted starter remains excluded; additional budget AUD 0.