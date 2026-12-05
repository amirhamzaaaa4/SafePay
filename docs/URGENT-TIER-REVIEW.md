# SafePay urgent tier tooling candidate - 3 December 2026

Build for diff review only. Committed baseline remains `15e501c4037a14f79ce2fe093e960a88541bcde8`. The immediate parent is the uncommitted split candidate captured in `docs/review-baseline/urgent-parent-20261203.json`; these patches show only this follow-up, not all work since the committed baseline.

## F-036: owner entry point

Added `tools/review/run-tier.mjs` around `ownerTierHost` with required `--config EXTERNAL_JSON`, `--plan EXTERNAL_PLAN`, `--state-dir EXTERNAL_DIR`, optional `--resume`, and seven separate mandatory approval flags: `--scope-approved`, `--public-rpc-approved`, `--broadcast`, `--signing-approved`, `--package-approved`, `--lockfile-approved`, `--install-approved`. Optional Tier2 also needs `--waiting-approved` and its own scope/wait approval. Unknown/duplicate/missing flags refuse before configuration reads. All terminal streams must be TTYs and input must support hidden raw mode. The four-field external JSON contains only public owner/agent addresses and encrypted keystore paths. Addresses must match the reviewed plan; keystores, configuration, plans and runtime state stay external.

The owner host retains the exact tier confirmation and checks a clean recorded commit. No RPC factory or signing library/keystore wallet is opened until confirmation succeeds. Wallet passwords still use the existing hidden TTY input, with no key/password argument, environment or plaintext file fallback. CLI errors are generic; raw provider/configuration/signer errors are not printed. Exact future start/resume sequences are in `docs/OWNER-RUNBOOK.md`. No CLI invocation capable of signing was run.

## F-031 remainder: absence is distinct from corruption

Recovery now accepts ENOENT or a missing target intent in a valid sender journal as genuinely absent evidence. The invoked durable checkpoint supplies a separately labelled `checkpoint_without_durable_record` proof basis; no false broadcast flag is invented or written. A completed checkpoint cannot use this path. Invalid JSON, malformed/duplicate journal records, incompatible commits/digests, unreadable files and present records with an attempted broadcast refuse. Existing durable false-flag recovery remains available.

The shared read-only proof requires latest, pending and pinned sender nonces equal the recorded nonce and recorded latest value; full latest/pending blocks must contain no matching sender/nonce transaction. It rechecks the canonical pin and latest/pending nonces. Unreadable or moved state refuses. The engine retains the exact financial descriptor, nonce and gas/price ceilings, requires the existing ceiling slot and mints a fresh single-use permit. It neither allocates a second slot nor resends any attempted broadcast. Deployment evidence uses the same production reconciliation path.

Trust limits remain: honest RPC, a trustworthy local checkpoint/evidence directory, visibility limited to the node's pending pool, no concurrent outside use of either account. This cannot discover a private pending transaction or recover from deleted/altered records with certainty independent of these assumptions. Recovery remains explicit owner-run resume after failure review.

## Tier0 smoke

`Tier0` is exactly S01 and S03 x A/B/C: six separate vaults and 600000 tUSD8 units (0.6 tUSD8). Strict plan rebuilding rejects altered jobs, funding, models or setup. `--include-tier0` adds it to the offline generator alongside Tier1A/1B; legacy generator calls remain compatible. It uses the same confirmation, signing permits, clean-tree checks, evidence and cumulative GasLedger as other tiers.

The runbook requires Tier0 execution/evidence review before Tier1A; the separate scope flag is the owner's approval of the selected plan. Tier ordering/reviewer validation remains an owner procedure, not a machine-verified reviewer attestation. Tier0 is additional funding and gas, not a reuse of Tier1A fixtures. Tier0 + 1A + 1B = 3.6 tUSD8; optional Tier2 raises this to 3.8. Shared conservative gas reservations still must fit 0.5 tQDAY, regardless of funding.

## Validation

253 tests total: **252 passed, 0 failed, 1 skipped**. There are **59 new tests** in `tools/test/urgent-tier.test.mjs`; the 194 earlier cases contributed 193 passes and the same skipped signing test. Real viem signing was deliberately disabled under the current no-signing instruction. TAP SHA-256: `2d91095ba4c15ae242c4e662071e46d4945fdedfd0ba278821cb03b1a4d79a0d`. Stderr was empty.

New coverage:

- 23 CLI/host tests: every missing required flag/path; unknown/duplicate/secret flags; non-TTY streams; external configuration/keystore paths; address/approval gates; no wallet/library/RPC before exact confirmation; start/resume forwarding and wallet cleanup, using injected mocks.
- Two Tier0 tests: exact six-job scope, 600000 funding units, plan tamper rejection and opt-in offline generator.
- 34 recovery tests: genuinely absent deploy/setup/payment records, moved nonce, matching transaction, unreadable chain, corrupt/unreadable durable files, prior-journal validation, completed checkpoints and attempted broadcasts. Seven full-engine tests use actual temporary checkpoints and gas ledgers with production recovery: deploy envelope failure; setup readiness failure; setup/payment pipeline RPC failures; and deploy/setup/payment pre-journal failures. They assert identical descriptor/nonce, fresh/expired permit checks and unchanged ceiling entries/total.

The tests use mock RPC and injected signing-policy calls only; none produces a real signature. No real keystore was opened. All temporary runtime fixtures are outside the repository. Contracts/frozen spec and both package files retain their captured hashes. HEAD is unchanged and the index has no staged changes. A fresh secret-pattern scan is recorded separately; pattern scanning is not proof of absence of secrets.

## Not run / gate

No install, stage, commit, public RPC, live shape probe, real signing/recovery, broadcast, contract deployment, transfer, faucet, publication, browser test or contract/fork rerun. No actual owner plan, funded-account config or keystore was generated. Public benchmark results remain null. AUD 0 additional spending. No private-project access. Independent diff review is still required before owner commit or any execution approval.
