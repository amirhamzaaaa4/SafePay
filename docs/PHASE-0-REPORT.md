# SafePay Phase 0 report
2026-11-26, Australia/Brisbane. Status: planning artifacts complete; technical readiness CONDITIONAL. Stop at Phase 0 approval gate.

## Outcome
V4 requirements reviewed, source snapshot and static review completed, benchmark and architecture drafted. No SafePay implementation, install, deployment, transfer, website wallet connection or publication occurred. Additional spending AUD 0. No private-project files accessed.

## Environment evidence
Workspace: C:\Users\<user>\Documents\Codex\2026-11-26\new-chat-2
Initial inventory: empty outputs/ and work/ directories; no project files or .git repository. Windows NT 10.0.26200.0; PowerShell 7.6.0. CIM product-name query denied, so exact Windows edition unverified.
C: free 3,444,334,592 bytes (~3.21 GiB), before artifacts. No cleanup or moves performed. Avoid full Next.js monorepo/dependency caches until space measured. Prefer >=8 GiB headroom for builds as a planning recommendation, not a measured minimum.
Git 2.55.0.windows.5; Node v24.15.0; npm 11.12.1; Python 3.12.10.
pnpm/yarn/forge/cast/anvil/solc/make not found on PATH. Corepack exists but not invoked to download anything. Git Bash executable exists; invocation failed without diagnostic output, so it is NOT verified usable. WSL list returned E_ACCESSDENIED. Recommend Windows-native workflow, workspace-local reviewed Foundry binaries if available; native Node/PowerShell fallback with Hardhat only if Foundry cannot run. No WSL/admin workaround.
rg unavailable; used scoped PowerShell file enumeration and Select-String. No files outside this project were inspected except explicit installed-tool metadata and filesystem free-space counters.

## Access and live verification
git ls-remote failed DNS resolution for github.com. Connected GitHub reader succeeded; retrieved 54 text blobs pinned to commit e87bcff10fbaffcc920df658b2fdf79b4586b277.
Read-only POST to https://rpc-test.qday.info failed DNS resolution. Thus chain ID, token code/decimals/symbol/domain, owner balance, gas price, current block, CORS, WebSocket and verifier availability were NOT independently measured.
Handover reports owner 0xA6b4B9BF22328137CB8fB57CF012D9e85c0362Bf funded with 1 tQDAY and 5 tUSD8. Treat balances as reported historical observations, not current verified funds.
Required pre-deployment probes: eth_chainId==0xabe5; eth_getCode token nonempty; decimals()==6; symbol; balanceOf(owner); native balance; block/gas price; token transfer behavior on pinned fork; source verification or bytecode fallback. Capture responses/block hashes after connectivity returns.
V4 confirms chain 44005, token 0x456569838f1d43009A91ebA4263147Afd7233483 and 6 token decimals. Native tQDAY uses 18 decimals in source/wiki. Shanghai is supported by starter config, not explicitly stated in V4.
Do not conflate token decimals (6) and gas-token decimals (18).

## Authoritative requirements
Source: attached Aevum Builder Challenge #1 Starter Guide - V4.pdf, pages 1–8.
Deadline 11 Dec 2026 08:00 UTC = 18:00 Brisbane. Kickoff 16 Nov 06:00 UTC = 16:00 Brisbane. V4 calls 15 Dec 06:00 UTC the winners-announced time; handover calls this Demo Day. Confirm live presentation scheduling separately; do not assume an individual finalist slot.
Solo permitted; Invoice Payments track listed. All code during build window; all smart contracts on Aevum testnet with test tokens. Public clean GitHub, QDay integration evidence, functional demo/prototype or Docker access, documentation, logged-out-accessible video. Top five present 3–5 minutes by video call. 2–3 minute submission video comes from handover's Discord report, not explicit V4 duration; retain evidence/confirm.
V4 p7 mentions Sepolia as generic tooling example; p6 eligibility and pre-submit checklist require Aevum. Use Aevum only for public demo settlement.
No need to revisit registration/wallet/faucet. AI tools, deterministic agent eligibility, update permission and prize residency/identity conditions remain unresolved. Source reuse is encouraged by kit README, but organiser interpretation of build-window rule remains pending. Do not treat silence as permission or claim complete eligibility.

## Judging deliverables
| Official category | Points | Proposed evidence |
| --- | ---: | --- |
| Innovation/originality | 20 | Invoice-authority boundary, epoch/cancellation design, honest measured comparison; no world-first claim |
| Technical integration | 15 | Shanghai build, pinned token fork tests, Aevum receipts, retry/idempotency handling |
| Real-world utility/market | 15 | Accounts-payable workflow, explicit audience, proposed pricing/distribution; customer demand unvalidated |
| Safety/trust/controls | 15 | Owner approval, short-lived agent, caps, revoke/pause, invariant tests, review record |
| UX/presentation | 15 | Read-only judge mode, responsive replay, clear blocked/unknown/snapshot labels |
| Demo | 10 | Repeatable legitimate and adversarial workflow, pinned evidence, RPC-failure fallback |
| Documentation | 10 | Setup, architecture, integration/API details, assumptions, limitations and AI disclosure |
| Total | 100 | Feature breadth does not substitute for evidence |

## Funding plan (not executed)
All amounts are test tokens. Conditional on fresh balance/gas verification.
| Allocation | tQDAY | tUSD8 |
| --- | ---: | ---: |
| Planned deployment/setup gas envelope | 0.20 | 0 |
| Controlled runner gas envelope | 0.20 | 0 |
| Owner approval/recovery gas envelope | 0.10 | 0 |
| Untouched gas contingency | 0.50 | 0 |
| Three model fixtures, 0.10 each | 0 | 0.30 |
| Additional fixture allowance ceiling | 0 | 0.70 |
| Untouched stablecoin reserve | 0 | 4.00 |
Total max allocation 1 tQDAY / 5 tUSD8. No additional funded accounts unless necessary; controlled payee addresses can receive ERC20 without gas funding. Reuse funds via later owner-approved recovery, documented separately from gross loss.
Gas envelope is NOT an estimate: actual gas unavailable. Estimate deployment and full replay locally, query current gas, add buffer, stop if aggregate exceeds 0.50 tQDAY planned spend or funds. Example arithmetic only: 20 million gas at 1 gwei=0.02 tQDAY; not a measured network price.
Each model gets equal 0.10 tUSD8 seed, 0.03 per-payment cap and 0.05 rolling cap. Payment 0.01; inflated 0.02. Small units preserve experiment ratios. No public time-warp or faucet-limit bypass.

## Benchmark and decisions
benchmark/scenarios.json defines 20 cases with explicit default fixtures, setup operations, requests, ground truth, predictions and evidence requirements. Results=null. Comparison suite S01–S05; shared controls S09–S12/S20; SafePay state controls separate; local failure token and timeout tests separately labelled.
S17 intentionally demonstrates approved-wrong-invoice limitation. Do not count N/A baseline controls as baseline failures. Redirect/inflation may lead to constrained exact settlement in C, not a full block.
Spec is a review candidate, not yet frozen. Approval produces immutable hash; later edits create new version/hash and rerun affected benchmarks. No claims of LLM robustness from scripted attacks.
See ARCHITECTURE.md for interface, transition and cancellation decisions.

## Source review conclusion
See STARTER-REVIEW.md and SECURITY.md. Reuse chain/config/logging concepts with attribution; do not adopt Checkout authority or public relay. No obvious first-party exfiltration found in scoped static triage. Transitive dependencies, submodules and deployed hosted site are NOT cleared. Hosted MetaMask warning remains unresolved.
Official wiki currently claims live ERC-4337/paymaster/x402 while old plan asserts absent; no runtime validation done. These are excluded by scope regardless. Do not repeat older unsupported platform-absence claims.
Sources: https://wiki.qday.info/Knowledge/technical/developer-guide/getting-started/ and network-configuration/; starter immutable snapshot.

## Blockers and recommended next decisions
1. Environment blocker: DNS prevents terminal dependency retrieval/RPC. Restore ordinary approved connectivity before tool installation/live checks; no bypass attempted.
2. Toolchain blocker: Foundry unavailable; Git Bash unverified and WSL denied. Prefer reviewed portable native Foundry inside workspace; install only after source/binary provenance/version checks.
3. Resource blocker: final free-space check fell to 1,269,489,664 bytes (~1.18 GiB), from ~3.21 GiB initially. Cause not investigated outside the authorised workspace. Our reference snapshot is ~353 KB; do not attribute the drop to SafePay without evidence. Defer dependency installation until adequate headroom is available. No unrelated file cleanup performed.
4. Eligibility uncertainty: AI-assisted development and deterministic execution; submit/update/prize conditions pending organiser answer.
5. Hosted-site warning: unresolved, excluded from workflow.
6. Source dependency review incomplete by design: no submodule/transitive installation audit; final selected dependencies must be reviewed before execution.
Phase 0 analysis artifacts are ready for approval; environment and live-network readiness are NOT complete. Approving architecture does not authorize deployment, token movement, public repository or Phase 1 implicitly: user must explicitly approve Phase 1.

