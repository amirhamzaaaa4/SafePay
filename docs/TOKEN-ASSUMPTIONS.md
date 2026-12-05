# F-008 - upgradeable tUSD8 trust assumption

## Reviewer read-only update - 3 December 2026

Reviewer read-only check, 3 December 2026: eth_getCode of admin 0x6032e6e660d5c05846b7f305f8a186fa59c6fb88 returned 0x at block 4161683 and at latest.

This is the reviewer observation relayed by the owner, not an RPC check repeated in this implementation session. No code at those observation points supports the recorded single-EOA-admin trust assumption; it does not establish who controls the address or guarantee future behaviour. F-013 is closed on contract review baseline 15e501c. Token-upgrade/reporting trust remains. Earlier statuses below are historical and do not reopen F-013.

## Historical disposition - 27 November 2026

The owner relayed the independent reviewer marking F-008 **mitigated**, with token upgrade/admin trust retained. That disposition concerns the evidence and source at parent commit b44a1f0, not a guarantee about future token behavior. F-013 now adds owner-approved exact debit/credit checks in all three models; those changes are local and uncommitted. The earlier agent readiness read failed DNS (ENOTFOUND), but the owner subsequently passed the modified-source pinned fork through the revised wrapper. All ten source hashes and four pre/post header reads were checked offline; independent F-013/wrapper review remains pending. See docs/evidence/f013-fork-audit.json. Historical owner-run fork artifacts are also preserved byte-for-byte in docs/evidence/f013/parent-fork. See F013-EXACT-TRANSFERS.md.

Historical statuses below describe evidence at capture time. The reviewer did not execute the fork in this review: the owner ran it in PowerShell and Codex inspected the artifacts. Existing raw source_commit:null fields remain unchanged; later source correspondence is in revision-b44a1f0.json and does not retroactively bind an execution.

## Historical successful owner-run probe

The owner reran the sequential probe successfully: 15 reads, 15 first-attempt successes, no failures; final chain/block pin rechecked. Raw artifact SHA-256: e847333b9522cb518278cdc9b93f8659d0164dbc99a5d13af92f47dae71416b7. A byte-identical copy is preserved under token-probe-history. Offline inspection checked request/response IDs, source hashes, slot/getter agreement, raw bytecode hashes and metadata; this is not an independent RPC re-execution by the agent terminal.

| Item at block 4161683 | Recorded evidence |
| --- | --- |
| Block hash | 0xb6e7a3ad93541e0a0c10f39ea3d2a9db0393692248adf0ca979d7e4d817f061a |
| Implementation (slot and getter agree) | 0xd6be708f41b07b2f4a7b48889b8e16626e317597 |
| Admin (slot and getter agree) | 0x6032e6e660d5c05846b7f305f8a186fa59c6fb88 |
| Proxy runtime Keccak-256 | 0x8ca3f6515f44e17a06beb2b30237e8437b0f4e49df2a82553b2531b5e7866ee8 |
| Implementation runtime Keccak-256 | 0x4502bbaa17e9d02985ef04ecf150b2d1ff330b907efd9f312e76ca2743ec5dc2 |
| Metadata and historical owner balances | tUSD8, decimals 6; 1 tQDAY, 5 tUSD8, nonce 0 |

These are pinned observations, not a claim that the addresses or token behavior are immutable or trustworthy. The owner-run local pinned fork passed for the parent source. At capture time F-008 awaited independent review; the newer mitigated disposition and F-013 follow-up are recorded above. Historical artifact source commits and validated benchmark results remain null.

The fork test binds the recorded proxy/implementation code hashes, ZeppelinOS slot addresses and getter values. tools/check-fork.mjs validates the saved probe, verifies the compiler checksum, rechecks the pinned header before/after the simulation and records exact source hashes. It invokes only forge test, not a signer/deployment/broadcast command. The current wrapper keeps the 180-second Forge limit and uses sequential chain/header verification before and after it: 30-second request attempts, at most three attempts, 45 seconds per logical read and 60 seconds per pin phase. Configured network/process work is at most 300 seconds plus local overhead. All pin checks must pass; there is no bypass. Earlier owner runs used the former 10-second single-request preflight.

## Successful owner-run pinned fork, 26 November 2026

The owner executed `node tools/check-fork.mjs`. The saved raw Forge result contains one successful `testPinnedRealTokenBalanceDeltas()` test, with exit code 0 and no stderr. The wrapper recorded matching block 4161683 hashes before/after, unchanged source hashes, and no signing, broadcast or public transfers. The test asserts proxy/implementation code hashes, storage/getter identities, decimals and exact local funder/vault/vendor balance deltas for funding and settlement. This is a local simulation against historical token state, not an on-chain transaction or a comprehensive token audit.

- Summary SHA-256: `7d189b4b705ca27fc39d2366714e2b56e052a3be691f9b641bc408f87ead59ad`
- Raw Forge result SHA-256: `bbc45df08fabf9ec2ed80d0484a6323052dbd577b6d1d3b865f8eb179e053b05`
- Offline artifact inspection: `docs/evidence/fork-evidence-audit.json`; all recorded source fingerprints match current files and the probe hash matches. This inspection did not independently re-execute RPC or provide independent security clearance.

The wrapper's original `OPEN_pending_pinned_fork_or_independent_review` label is retained verbatim in the raw summary. At that capture stage the disposition was **OPEN_pending_independent_review**; the later reviewer marked the parent assumption mitigated, as recorded above. A future implementation upgrade or token pause/blacklist/fee/rebase change remains a trust risk. No benchmark result is inferred from this single compatibility test.

## Historical partial evidence (superseded by the successful probe)

The owner supplied Claude Code's read-only observation at block 4161683: chain 44005, token code present, decimals 6, symbol tUSD8, owner 1 tQDAY/5 tUSD8 and nonce 0. This is reviewer-reported evidence. It has not been independently repeated by this implementation session.

Upgrade selectors are evidence of a possible proxy, not enough to identify its implementation/admin or controller. At that earlier stage implementation/admin identities were unknown; the successful probe above supersedes this gap. A later partial probe artifact in the shared workspace reports block hash 0xb6e7a3ad93541e0a0c10f39ea3d2a9db0393692248adf0ca979d7e4d817f061a at 4161683 and proxy runtime keccak256 0x8ca3f6515f44e17a06beb2b30237e8437b0f4e49df2a82553b2531b5e7866ee8 (1496 bytes; SHA-256 631d41fff4e5478a8f19ecdbbb60bd8bf3ed344ba21c85a1f1ee539cfcb8b3b8), followed by a timeout. This is partial evidence, not a completed identity/metadata verification. Exact raw partial artifact is preserved as docs/evidence/token-probe-partial-4161683.json. An admin may change implementation behavior after a pinned observation; a known proxy address does not make future token behavior immutable.

tools/probe-token.mjs performs only read-only calls at block 4161683. It checks chain ID and block hash, hashes proxy/implementation bytecode, probes both EIP-1967 and ZeppelinOS slot families, queries implementation()/admin(), and records raw responses and owner/token metadata. It does not sign, broadcast or invoke a faucet. It has no write-RPC method. This implementation terminal's attempt failed DNS (ENOTFOUND). The later partial artifact has successful initial reads followed by timeout, so F-008 stays open.

The ZeppelinOS slot family is supported as a probe hypothesis by Circle's primary source, not asserted as a match to this token:

- [Circle FiatTokenProxy](https://github.com/circlefin/stablecoin-evm/blob/master/contracts/v1/FiatTokenProxy.sol)
- [Circle AdminUpgradeabilityProxy](https://github.com/circlefin/stablecoin-evm/blob/master/contracts/upgradeability/AdminUpgradeabilityProxy.sol): keccak256("org.zeppelinos.proxy.admin")
- [Circle UpgradeabilityProxy](https://github.com/circlefin/stablecoin-evm/blob/master/contracts/upgradeability/UpgradeabilityProxy.sol): keccak256("org.zeppelinos.proxy.implementation")

contracts/test/fork/RealTokenFork.t.sol is an opt-in local simulation at the pinned block. It changes local chain ID to 440050, uses local impersonation without a key, and tests funding/settlement balance deltas on a fork. It cannot broadcast to testnet. It is excluded from offline checks; the later successful owner execution is recorded above. Any future execution must remain read-only at the RPC layer; no real funds move.

F-008 closes only after the identities, block/code hashes and successful pinned fork evidence are reviewed. An address identity does not identify a real-world owner or make that owner trustworthy. Source-verification/API availability and WebSocket behavior also remain unverified; V4 listing wss and starter saying none are conflicting documentation, not resolved runtime facts.

Connectivity follow-up: the owner confirmed execution of the incomplete report. The probe is now sequential, checkpointed and bounded (30-second attempts, 45-second logical-read cap, up to three attempts, 180-second overall request budget). It prioritises getters and runtime-referenced storage slots, retains failures and checks the pin again. Previous reports are archived, and --diagnostic leaves the owner's canonical report untouched. Nineteen offline tests validate this behavior, not the real token identity. See PROBE-CONNECTIVITY.md. F-008 is still OPEN.
