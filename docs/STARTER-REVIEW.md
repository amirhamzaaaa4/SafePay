# Starter source review
Date: 2026-11-26. Static triage, not a professional audit or security clearance.

Incident addendum: the owner reports a pinned clarification by QDay support PQA-Morris, describing the hosted-site warning as an automated-scan false positive reported to MetaMask, awaiting review. Organiser-acknowledged; independent verification pending. Official resource ownership is confirmed according to that report; the pinned message was not independently retrieved here. The hosted site remains excluded. See SECURITY.md for the current incident record; this static source review does not validate hosted deployment contents.

## Provenance and scope
Repository: https://github.com/qday-io/aevum-starter-kit
Commit retrieved via GitHub API: e87bcff10fbaffcc920df658b2fdf79b4586b277 (2026-11-19T20:37:20Z).
54 tracked text blobs fetched at that immutable commit; Solidity dependency submodules were NOT fetched or audited. Git tree listing preserved in evidence. Source snapshot is work/starter-review; no source, install scripts, make targets or app were executed.
V4 PDF names the qday-io organisation and hosted template; repository is in that organisation and carries MIT copyright PQA Labs. That supports provenance, but is not proof the flagged deployed site matches this source. No wallet connected.
MIT LICENSE and NOTICE.md must accompany any substantial reused portions; third-party licences must be retained. Independent SafePay core preferred.

## Findings
| ID | Severity / scope | Evidence | Decision / future regression |
| --- | --- | --- | --- |
| SR-01 | High if reused as invoice authority | contracts/src/Checkout.sol pay/_record accept arbitrary amount and first payer; README Known limits acknowledges order squatting | Do not reuse checkout core. Only owner creates payable invoice; test unauthorized creation and underpayment |
| SR-02 | Medium relayer gas exposure | web/src/app/api/relay/route.ts uses process-local hits/inFlight/sentToday. Daily check then awaited simulation then increment permits concurrency overshoot; counters reset per instance | Exclude public relayer. If added later, atomic durable reservations and fixed gas budget required |
| SR-03 | Medium accidental wrong-chain writes | examples/src/env.ts connect falls back to localAnvil metadata with arbitrary chain ID; Deploy.s.sol accepts any chain with code at tUSD8 address rather than enforcing 44005 | Replace with strict chain-ID and RPC checks; test wrong-chain rejection before signing |
| SR-04 | Medium dependency review pending | pnpm-lock.yaml includes zod 3.22.4 and decode-uri-component 0.2.2; README reports upstream advisories | Presence verified, current advisory applicability not independently audited. Remove WalletConnect stack for v1; audit final exact lock before installation/release |
| SR-05 | Low/medium receipt interpretation | checkout/page.tsx onPay relies on receipt status; receipts page checks order/amount and matching event but does not establish business invoice authority | SafePay must verify settlement event plus transfer and state; successful blocked transaction must never show paid |
| SR-06 | Low CI evidence gap | .github/workflows/ci.yml fork tests continue-on-error true; Foundry stable and actions tags mutable | Pin toolchain/action SHAs later; mandatory release fork check, report unavailable RPC as blocked |
| SR-07 | Policy conflict | examples require plaintext BUYER_KEY/RELAYER_KEY; hosted relay uses RELAYER_PRIVATE_KEY | Do not reuse key flow. Owner stays in MetaMask; separate agent signer only after explicit safe local mechanism |
| SR-08 | Compatibility unverified | chain.ts says no WebSocket; V4 and wiki list WebSocket. README says verifier unavailable; wiki lists verifier API | HTTP polling, <=1000-block chunks, legacy proposed; verify live behavior before deployment |

Positive controls: SafeERC20; effects recorded before external transfer with revert rollback; EIP-3009 receive authorization binds receiving contract and order nonce; exact frontend allowance; script guards mock deployment to local chain; public test keys rejected by hosted relay on nonlocal chains; JS direct versions mostly pinned; pnpm onlyBuiltDependencies limits explicit allowed build scripts to esbuild.
No preinstall/postinstall hook was found in the four first-party package manifests. No obvious obfuscated exfiltration/dynamic execution found in first-party application entrypoints inspected. These observations do NOT clear transitive packages, submodules, runtime hosting or the MetaMask warning.
The 54-file snapshot includes docs/CSS/configs as well as code; detailed manual attention covered contract, deployment, relay, signing, config, receipts, logging, package manifests, Makefile and CI. Lockfile presence and selected patterns inspected, not a full vulnerability or license analysis.
Known unlocked impersonation/mint commands in Makefile are local-fork utilities, not evidence of malicious behavior. Never run them against public RPC.

