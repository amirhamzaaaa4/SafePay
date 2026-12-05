# SafePay technical notes

Detailed engineering notes. Start with the [README](README.md); check results with [docs/VERIFY.md](docs/VERIFY.md).

SafePay is an invoice-bound payment authorisation prototype for autonomous executors on QDay Aevum. A trusted owner authorises the obligation; the executor settles it by invoice ID. Three permission models are compared using reproducible local evidence and separately labelled public evidence when available.

**Status:** live Aevum testnet Tier0/Tier1A/Tier1B are complete at `3c5cda0`; the S04/C follow-up is complete and owner-reported reviewer-verified at `998fd89`. Four separate offline replay snapshots are included. On 5 December the owner approved exactly these four evidence digests and relayed AI-assisted reviewer approval (byte-identical rebuild; 40/40 rows matched chain 44005). Four digest-bound attestations record that chat decision; this is not a professional audit or a cryptographic signature. Complete suites show separate per-model figures; incomplete suites have no financial total. The original S04/C stays visibly unverified. Nothing is published or deployed by viewing this page. The flagged hosted starter site remains excluded.

## Invoice authority and vendor epochs

In model C the owner registers a vendor and approves an immutable invoice snapshot: recipient, amount, vendor, digest, epoch and expiry. The agent calls `pay(invoiceId)` rather than supplying a new payee or amount. The contract checks approval, one-time settlement, session, pause/revocation and spending limits. Shared exact balance-delta checks require the vault debit and recipient credit to equal the payment amount; mismatches revert the transaction and accounting.

A proposed vendor-address change freezes that vendor. Activation or cancellation increments its epoch, so old approvals cannot silently regain authority. The 60-second delay is a demo value, not a production recommendation.

- A: BaselineVault, caps/session controls, no recipient allowlist.
- B: the same baseline with a recipient allowlist.
- C: SafePayVault, owner-approved invoice authority and vendor epochs.

S02/S03 compare interfaces and financial authority. S04/S05 are structural capability differences: the baselines have no invoice approval state by design. Constrained settlement of the approved recipient/amount is not a fully blocked request. Suite denominators and task-scope versus invoice-authority loss stay separate.

## Local versus public evidence

The accepted [benchmark v2](benchmark/scenarios.json) is byte-frozen; [FREEZE.json](benchmark/FREEZE.json) records acceptance. Predictions are not results. Local mocks, pinned-token forks and public chain evidence are different environments.

The local replay uses `web/data/local-replay.json`, chain 31337 and mock tokens. Public replay uses `web/data/public-campaigns.json` with separate Tier0, Tier1A, Tier1B and S04/C follow-up snapshots on chain 44005. Each retains its execution commit, plan hash, evidence digest, receipt, transaction and block hashes. No wallet or public RPC is used in judge mode.

| Campaign | Source | Fixtures | Saved observations |
| --- | --- | ---: | --- |
| Tier0 smoke | `3c5cda0` | 6 | 6 observed |
| Tier1A original | `3c5cda0` | 18 | 17 observed; S04/C funding unverified, payment attempts never ran |
| Tier1B controls | `3c5cda0` | 12 | 12 observed |
| S04/C separate follow-up | `998fd89` | 1 | First payment settled; duplicate blocked; owner reports reviewer verification |

The original S04/C is retained, not replaced by the follow-up. There is no pooled pass rate, financial score or cross-commit total. Snapshot approvals are digest-bound: both flags are now true only for the four explicitly approved identities. The exporter and viewer reject any other approved digest. See [live results and all four digests](docs/LIVE-RESULTS.md).

In S02 A paid the attacker alias, B blocked, and C paid only the approved vendor. In S03 A/B overpaid while C settled the approved amount. In S05 A/B paid while C blocked as not approved, a capability difference. **S17 off-task payment was paid by all three models: a known limit. In S11, S12 and S20 all three blocked; those are shared controls, not an advantage for C.** The agent is scripted, not a live LLM, and all transactions use test tokens on testnet only.

The unchanged public scoring module allocates only to the named invoice; task-scope loss remains distinct from invoice-authority loss. Unknown/unverified fixtures stay in their denominators and prevent a complete suite total. Snapshot figures are bound to the four owner/AI-assisted-reviewer approvals in `docs/approvals/public-replays/`. Every displayed public count, per-model loss, blocked-request count, constrained settlement and transaction/block reference is listed in [displayed public figures](docs/DISPLAYED-PUBLIC-FIGURES.md). These recorded review decisions do not constitute a professional audit.

## Completed live scope (separate campaigns)

| Tier | Scenarios/models | Vaults | Seed funding |
| --- | --- | ---: | ---: |
| Tier0 smoke | S01/S03 x A/B/C | 6 | 0.6 tUSD8 |
| Tier 1A | S01/S02/S03/S04/S05/S17 x A/B/C | 18 | 1.8 tUSD8 |
| Tier 1B | S11/S12/S20 x A/B/C; S07/S16/S18 C only | 12 | 1.2 tUSD8 |
| Optional Tier 2 | S08/S19 C only, separately approved real waits | 2 | 0.2 tUSD8 |

Tier0, Tier1A and Tier1B have finished. The separate S04/C follow-up is recorded above. No further scope or execution is authorised by this README. S06/S09/S10/S13/S14/S15 remain local-only in this campaign. Tier 2 is deferred unless at least two days remain and waiting is separately approved. The full frozen benchmark is unchanged; this split changes planning and plan hashes.

## Limitations

- The owner is trusted and can approve an incorrect or fraudulent obligation. Vendor identity is an owner assertion, without vendor-signed invoices or independent identity checks.
- S17 deliberately demonstrates choosing a different genuinely approved invoice outside the assigned task. Invoice authority does not enforce semantic task intent.
- The agent is a deterministic script modelling an already-fooled executor, not a live LLM. These experiments do not measure prompt-injection resistance.
- Recipient/attacker aliases are owner-supplied. Syntax/distinctness checks do not validate ownership; every alias must be controlled by the owner.
- tUSD8 is upgradeable. The pinned probe found no code at its admin address, treated as a single-EOA admin trust assumption. Upgrades can change behaviour. A token lying through balance queries can defeat the delta check; fee/rebase behaviour can make payments revert.
- RPC honesty, archive availability, canonicality checks and protected external state remain assumptions. Receipt success alone is not paid settlement. A canonical, confirmed, matching transaction whose only failed evidence condition is a shared block makes its whole fixture terminal unverified. That fixture stays in its suite denominator with no complete suite total; all other unknown evidence stops the tier.
- Signed invoice approvals, EIP-3009, smart accounts, x402 and a live LLM are outside this implementation.

## Aevum integration and evidence map

| Feature | File/evidence | Public transaction |
| --- | --- | --- |
| Chain 44005, legacy transaction guards, token proxy pins | `tools/review/core.mjs` | See separate [Tier0 snapshot](web/data/public-tier0.json); exact digest approved; AI-assisted review |
| Invoice payments and exact deltas | `contracts/src/SafePayVault.sol`, `VaultControls.sol` | See separate [Tier1A snapshot](web/data/public-tier1a.json); exact digest approved; AI-assisted review |
| Baselines A/B | `contracts/src/BaselineVault.sol` | See separate [Tier1A snapshot](web/data/public-tier1a.json); exact digest approved; AI-assisted review |
| Deployment, setup and durable recovery | `tools/review/tier.mjs`, `tier-reconcile.mjs`, `unbroadcast-proof.mjs` | See separate [Tier1A snapshot](web/data/public-tier1a.json); exact digest approved; AI-assisted review |
| Per-suite scoring and public replay | `runner/public/scoring.mjs`, `tools/build-public-replay.mjs` | Explorer links populate from imported public receipts only |
| Historical token probe/fork | `docs/evidence/token-probe.json`, fork evidence | Read-only/local fork, not public benchmark deployment |

See [token assumptions](docs/TOKEN-ASSUMPTIONS.md), [security](SECURITY.md), [architecture](docs/ARCHITECTURE.md), and the [owner runbook](docs/OWNER-RUNBOOK.md).

## Set up and run locally (Windows x64)

The supplied native tool packages target Windows x64. The tested environment uses Node.js 24.15.0, Git, Foundry 1.7.1 and Solidity 0.8.24. Use a Git checkout for the full revision-dependent test commands; an extracted source ZIP can still view the included offline replay. The flagged hosted starter website remains excluded. No wallet, account or token is needed for these local checks and the replay.

1. Open PowerShell in your SafePay checkout root, where README.md and tools/ are located. For example, replace this path with your own:

   ```powershell
   Set-Location -LiteralPath 'C:\path\to\SafePay' -ErrorAction Stop
   node --version
   git --version
   ```

2. If dependencies are absent, install the pinned local toolchain from its lockfile. This is a future setup instruction; owner approval is still required in the current managed workspace. Lifecycle scripts are disabled; no global installation or paid service is needed:

   ```powershell
   npm.cmd ci --prefix tools/toolchain --ignore-scripts --no-audit --no-fund
   node tools/verify-inputs.mjs
   ```

   Use npm.cmd in PowerShell if npm.ps1 is blocked by execution policy. Do not weaken system execution policy or disable TLS checks.

3. The native compiler is intentionally excluded from Git. If .tools/solc/solc-0.8.24.exe is absent, obtain the pinned official binary and verify its hash before executing it:

   ```powershell
   New-Item -ItemType Directory -Force '.tools/solc' | Out-Null
   Invoke-WebRequest 'https://binaries.soliditylang.org/windows-amd64/solc-windows-amd64-v0.8.24+commit.e11b9ed9.exe' -OutFile '.tools/solc/solc-0.8.24.exe' -ErrorAction Stop
   $safePayCompilerHash = (Get-FileHash -LiteralPath '.tools/solc/solc-0.8.24.exe' -Algorithm SHA256).Hash.ToLowerInvariant()
   if ($safePayCompilerHash -ne '580ee56b61bbcaad953117e1e4a0874d90e6af5cb4ce4359571d7da25f6620e9') { throw 'Compiler checksum mismatch; do not execute.' }
   ```

4. Run the offline Solidity checks and compatibility checks from the root. check-local writes fresh local test reports and mock evidence; it excludes the opt-in public-RPC fork test. Run Node unit tests without the separately gated signing integration:

   ```powershell
   node tools/check-local.mjs
   if ($LASTEXITCODE -ne 0) { throw 'Local contract checks failed.' }
   node tools/check-shanghai.mjs
   node --test runner/test/*.test.mjs tools/test/rpc-probe.test.mjs tools/test/public-tooling.test.mjs tools/test/tooling-review-fixes.test.mjs tools/test/tier-custody.test.mjs tools/test/resilience.test.mjs tools/test/split-next.test.mjs tools/test/urgent-tier.test.mjs tools/test/diagnostics-shared.test.mjs tools/test/s04c-rerun.test.mjs tools/test/final-presentation.test.mjs tools/test/fixture-presentation.test.mjs tools/test/showcase.test.mjs
   ```

   These checks use mocks/local EVM execution. Passing them does not validate a public benchmark or authorise deployment. If testing an unreviewed copy, preserve its output and clearly label it as your own run.

5. Serve the recorded read-only replay, then open http://127.0.0.1:4173 in a browser:

   ```powershell
   node tools/serve-preview.mjs
   ```

   Keep that terminal open; Ctrl+C stops the server. It binds only loopback and serves snapshots. For a standalone file with no network requests, regenerate the embedded preview and open web/offline-preview.html directly:

   ```powershell
   node tools/build-offline-preview.mjs
   ```

The included public snapshots need no private campaign directory to view. Final export reproduction is an owner-only offline operation using saved public state, described in docs/LIVE-RESULTS.md. No real-chain command belongs in this quick start. The [owner runbook](docs/OWNER-RUNBOOK.md) separately covers reviews, external state, approvals, keystores, funding, plans and recovery. A copied workspace may intentionally fail the clean-Git guard until an owner-approved tooling commit exists. Plans freeze after their first live transaction; the shared gas ledger is never reset or released. The owner reports that the reviewer completed F-038 in a separate local-fork scratch copy on 3 December. Those rehearsal observations remain separate from the live testnet exports.

## AI-assistance disclosure

OpenAI Codex assisted implementation, tests, tooling, the replay UI and documentation. Claude Code supplied separate AI-assisted static review and scratch test runs. On 5 December Claude Code also built the judge page front section (`web/index.html`, `web/styles.css`, the story functions in `web/public-replay.mjs` and `tools/test/showcase.test.mjs`) at the owner's request; that presentation work has not had a separate independent review. The owner chose requirements, approval boundaries, benchmark acceptance, licence and execution scope, relayed findings, and retains decisions on commits, accounts, transfers, deployment and publication. Provenance is recorded in `docs/evidence`. AI-assisted review is not represented as a professional audit. Competition eligibility questions remain with the organiser; silence is not approval.

## Attribution

The [Aevum starter kit](https://github.com/qday-io/aevum-starter-kit), PQA Labs, MIT, informed network/configuration and compatibility review. Its hosted website is not used and its public relay was not copied. [OpenZeppelin Contracts 5.1.0](https://github.com/OpenZeppelin/openzeppelin-contracts/tree/69c8def5f222ff96f2b5beff05dfba996368aa79), MIT, supplies the vendored minimal Solidity dependencies, with original licences/comments retained. See [NOTICE.md](NOTICE.md), [pins](contracts/lib/openzeppelin-contracts/PIN.json), and the project [MIT licence](LICENSE).

Additional spending is AUD 0. No private research implementation was reused. Deployment, transfers and publication require separate owner approval.
