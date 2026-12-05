# SafePay security record
Contract review baseline: 15e501c4037a14f79ce2fe093e960a88541bcde8. F-013 is closed following the independent reviewer's 89-pass offline run (0 failures, 1 skipped opt-in fork); F-016 is accepted informationally. This is AI-assisted review, not a professional audit. Uncommitted tooling and public-chain execution retain separate review/owner-approval gates. Live testnet execution is now owner-reported complete: original campaigns at 3c5cda0 and the separate S04/C follow-up at 998fd89. On 5 December the owner approved the four exact replay evidence digests and relayed AI-assisted reviewer approval. Digest-bound attestations record that decision; incomplete suites retain no total. No production deployment or professional audit is claimed.
Static starter review: docs/STARTER-REVIEW.md (SR-01 through SR-08).
No professional audit claimed. Passing local tests are not a security clearance.

| Finding | Severity | Evidence | Fix | Regression test | Commit |
| --- | --- | --- | --- | --- | --- |
| Hosted template warning: organiser-acknowledged; independent verification pending | Unclassified | Owner reports pinned clarification by QDay technical support PQA-Morris, 2026-11-26 | Hosted site excluded; no connection, signature or warning bypass | MetaMask clearance not confirmed | None |
| SR-01 checkout lacks invoice authority | High if reused | Starter Checkout pay/_record | Independent SafePay core implemented | Core authority/immutability and S01â€“S05 comparison tests; see evidence | Phase 1 checkpoint |
| SR-02 public relay gas limits not durable/atomic | Medium | Starter relay route | No public relay implemented | Not applicable to current contracts | Phase 1 checkpoint |
| SR-03 wrong-chain scripts | Medium | Starter env.ts and Deploy.s.sol | No deployment script implemented yet | Chain guards still required before deployment | Open for deployment phase |
| P1-01 Custom-error assertions omitted arguments | Test defect | Initial Forge run, three tests failed | Exact ABI-encoded expected errors | All three now pass; no contract behavior weakened | Phase 1 checkpoint |
| P1-02 Timestamp trust | Accepted design limitation | Forge lint on expiry and timelock comparisons | Uses chain timestamp; no off-chain-time substitution | Session/approval/activation boundaries tested | Phase 1 checkpoint |

## Hosted starter-kit incident update â€” 2026-11-26

The project owner reports that QDay technical support (PQA-Morris) issued and pinned an official clarification: QDay considers the MetaMask warning a false positive from automated site scanning, has reported it to MetaMask and is awaiting review. The owner reports that QDay confirmed both https://github.com/qday-io/aevum-starter-kit and https://aevum-starter-kit.vercel.app/ as official resources.

Evidence classification: organiser explanation relayed by the owner. The pinned message has not been independently retrieved in this workspace. MetaMask has not independently cleared the warning according to the update. Neither the organiser's explanation nor official ownership establishes that the hosted deployment or its dependencies are safe.

Status: **organiser-acknowledged, independent verification pending**. This supersedes the earlier description that organiser investigation was wholly unresolved. It does not clear the warning or change the security policy.

- Do not connect a wallet to the flagged hosted website, approve its signatures/transactions or bypass warnings.
- Continue local development with the manually configured testnet and independently reviewed, pinned source/dependencies.
- Treat future MetaMask clearance or a verified organiser investigation as new evidence, not an automatic permission to connect.
- This incident does not block authorised local SafePay development. Existing review and deployment approval gates remain in force.

Limitations: owner trust, vendor identity assertion, approved-wrong-invoice selection, chain ordering, unverified live RPC/token behavior. Minimal Solidity dependencies were fetched at pinned v5.1.0 and exact Git blob hashes verified; no comprehensive upstream audit or current advisory clearance claimed. Tool npm lockfile is pinned, installed with lifecycle scripts disabled; no full dependency advisory scan performed. Future findings must include reproduction, evidence, fix and actual test result, never a claimed pass before execution.

## Conditional G0/G1 review register â€” 26 November 2026

Source: review result supplied by the owner, attributed to Claude Code. Reviewer reports 76 offline passes and read-only token observations at block 4161683. This is independent AI-assisted review, not a professional audit or authorisation for another gate.

| ID | Severity | Correction/evidence | Disposition |
| --- | --- | --- | --- |
| F-001 | Medium | Owner-accepted unchanged v2, version history and correction lineage verified by independent reviewer for b44a1f0 | Corrected and verified |
| F-002 | Medium | Fresh manifest covers config, TestBase, Benchmark, fork test, runner/web; counts corrected to 76 offline Forge + 28 mocked Node passes | Fresh hashes in review packet |
| F-003 | Low | Test export write permission remains restricted to one workspace folder, documented in config | Narrow scope retained |
| F-004 | Medium | Interface and capability suites separated; structural baseline differences and constrained settlements labelled | v2 candidate |
| F-005 | Low | S10 approval/session both expired; financially payable false; execution eligibility defined separately | v2 candidate |
| F-006 | Medium | Named-invoice-only allocation before validated runs; no same-payee spillover; duplicate IDs rejected; regression tests | Tests pass; G2 review pending |
| F-007 | Low | Shared token/payees explicitly disclosed; per-vault events + per-call deltas used for attribution | Documented |
| F-008 | Medium assumption | Identity/code evidence and owner-run pinned parent fork reviewed; token admin/upgrade trust recorded. New F-013 source has no new fork pass yet. | Mitigated for parent; residual assumption remains |
| F-009 | Low | Owner-approved root MIT LICENSE committed and independently verified | Closed |
| F-010 | Medium | Owner root commit b44a1f0 verified independently; 107-file split and scan evidence checked | Closed; later changes uncommitted |
| F-011 | Medium | Local results remain null; public figures require the four exact digest-bound approvals; no injection-protection or overall zero-loss claim; S17 visible | Current output corrected |
| F-012 | Low | 15 UI reason names match enum, VENDOR_FROZEN used, no signature reasons | Mechanical check passes |

The vault fixes the token address, not its implementation behavior. Upgradeable tUSD8 introduces admin/implementation trust, including future pause/blacklist/fee/rebase behavior; those assumptions must be checked with the pinned fork and documented before live evidence. See TOKEN-ASSUMPTIONS.md. No signature extension is implemented or approved.

Public review status and outstanding scope: docs/REVIEW-SUMMARY.md. Raw replies, patches and handoff notes remain local working material under the owner-approved repository-content policy; they are not required to build or run the public checks. Historical observations with source_commit:null retain that value; commits b44a1f0 and 15e501c exist, and no observation is retroactively bound to either.


## F-013 local correction - 27 November 2026

Owner approved exact payment debit/credit checks shared by models A/B/C. The candidate reverts on mismatched token deltas and preserves invoice/spend state. Offline suite: 89 passed, 0 failed; benchmark bytes and Reason encoding unchanged. Token reporting remains trusted; owner-only paused withdrawals are outside this payment guard. The owner subsequently passed one modified-source pinned SafePayVault fork with matching source hashes and pre/post pins; F-013 was subsequently closed by the independent reviewer on 15e501c following the 89-pass offline run. The reviewer did not independently rerun the public RPC fork. Earlier agent DNS and owner timeout records are preserved as historical diagnostics. Historical parent fork evidence is preserved. See docs/F013-EXACT-TRANSFERS.md and docs/evidence/f013. No deployment or publication approved.
