# SafePay Phase 1 core checkpoint

2026-11-26, corrected after the owner-supplied Claude Code review. G0/G1 verdict CONDITIONAL, not gate approval; G2/G3 separately unreviewed. Public deployment, signing, transfers and publication remain unapproved.

## Implemented

Independent SafePayVault with owner-only immutable invoices; pay(invoiceId) agent interface; one-time settlement; approval expiry/revocation; vendor identity/address epoch binding; immediate freeze on change proposal; timelocked activation; cancellation invalidates old approvals; reason-coded denials; pause and owner-only paused recovery.

Shared VaultControls gives all models identical rolling caps, per-payment limits, session expiry/revocation, SafeERC20, nonReentrant settlement and owner controls. Budget is vault-wide, not reset by sessions/configuration. Current hour plus preceding 24 hourly buckets is conservative and bounded at 25 iterations. Ownable2Step prevents accidental handover, agent cannot be owner/pending owner, renunciation disabled.

BaselineVault implements A (caps) and B (caps+allowlist), without pretending to provide invoice authorization. Comparison tests forward original recipient/amount in A/B and only invoice ID in C. C's constrained legitimate settlement is explicitly distinguished from total blocking.

## Toolchain and source evidence

User installed pinned packages in tools/toolchain using --ignore-scripts, then downloaded native solc in .tools/solc. Independent file hashing before execution matched official SHA-256:
580ee56b61bbcaad953117e1e4a0874d90e6af5cb4ce4359571d7da25f6620e9.
Official manifest reference: https://raw.githubusercontent.com/argotorg/solc-bin/gh-pages/windows-amd64/list.json
Native compiler reports 0.8.24+commit.e11b9ed9.Windows.msvc. Forge reports 1.7.1 commit 4072e48705af9d93e3c0f6e29e93b5e9a40caed8.
14 minimal OpenZeppelin v5.1.0 blobs match exact upstream Git hashes in PIN.json, including MIT license. No dependency lifecycle script was executed. No starter/competitor contract copied; NOTICE records attribution.

Benchmark v2 is the owner-accepted specification for real runs, hash 8e62c0cc6e6d75d6314024df9fadca162ef9d60393fd78db1746754c561fdc63. Historical bytes and an explicit changelog are preserved. Owner approval on 26 November 2026 is recorded separately in FREEZE.json and OWNER-DECISIONS.md without changing specification bytes. Root MIT LICENSE is applied. Independent correction review remains pending; validated results and scores remain null.

## Validation

Current offline Forge suite: 76 passing entries, 0 failures (56 existing checks/properties plus 20 evidence-export cases). The opt-in fork test is excluded, not counted passed. Mocked runner/scoring suite: 28 passing Node tests. See docs/evidence/local-test-summary.json and runner-test-summary.json. Three fuzz properties run 256 cases each; three stateful invariants run 128 campaigns at depth 64. Calls may share traces and are not unique scenarios.

S01-S03 are interface comparisons; S04/S05 are structural capability differences, excluded from interface totals. Vault state is separate, but models share a token/payee set within each scenario. Attribution uses per-vault Transfer events and per-call deltas, not gross recipient balances. S10 has both approval and session expired; S17 remains visible. Only the named invoice receives allocation. Validated results are withheld.
Runtime sizes after initial compilation: SafePayVault 7,342 bytes, BaselineVault 4,629 bytes. Both below EIP-170. Final artifact/compiler settings are checked by tools/check-shanghai.mjs. No unsupported Cancun runtime instructions found.

The first test run had three exact custom-error assertion mismatches; expectations were corrected to include error arguments. No contract behavior was weakened to make them pass. Compiler and opcode checks do not establish correctness.

## Remaining work and risks

Incident update (2026-11-26): organiser-acknowledged, independent verification pending. Owner reports QDay support considers the MetaMask warning a false positive and has escalated it to MetaMask. No independent MetaMask clearance is confirmed. Hosted site remains excluded; local development can continue. See SECURITY.md.

- G0/G1 verdict CONDITIONAL; owner accepted benchmark v2 and MIT, with independent correction review pending. G2/G3 independent review pending. No next gate approved.
- Owner-terminal identity probe and one pinned local tUSD8 fork test passed. Saved evidence/source hashes checked offline; F-008 independent review remains pending. Agent-terminal network DNS remains restricted. No security settings were weakened.
- Local mocked coordinator/journal and read-only replay exist for G2/G3 review. Live signing/broadcast adapter and wallet owner UI are absent. Browser inspection timed out; visual/mobile verification is not claimed.
- No EIP-712, vendor signatures, EIP-3009, ERC-4337, x402 or live LLM added.
- Owner-trust, approved-wrong-invoice and conservative-budget limitations remain.
- Forge lint flags timestamp comparisons. These are intentional on-chain session/approval/timelock policies; block timestamp/ordering is trusted, with boundary tests, and 60-second demonstration timelock is not a production recommendation.
- Optional Forge global signature cache is denied by sandbox. Read/write attempts emitted warnings on verbose builds; no successful outside-workspace write was observed. It is not needed for compilation/tests.
- Additional spending AUD 0. No deployment, transfers, publishing, wallet secrets, private-project access or system-wide installations.
- Git repository initialised locally, but staging failed because sandbox denies .git/index.lock creation. No commit exists; do not claim a committed release. Review snapshot hashes are recorded in docs/evidence/review-source-hashes.json. Owner can stage/commit from ordinary PowerShell after review; no permissions were changed or bypassed.
