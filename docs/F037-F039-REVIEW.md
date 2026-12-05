# SafePay presentation, F-037 and F-039 review candidate - 3 December 2026

Baseline: 15e501c4037a14f79ce2fe093e960a88541bcde8. These are uncommitted edits relative to the captured parent candidate, not a replacement contract review. Independent diff review remains required. No F-038 rehearsal is claimed.

## Requested small corrections

- Repaired the Windows-1252-decoded UTF-8 sequences in web/index.html (dash, middot, ellipsis and arrows). Rebuilt web/offline-preview.html from source. The generator now embeds both existing replay modules and snapshots; the previously external public module would otherwise fail the standalone CSP. It normalises line endings before hashing and permits only the exact inline script/data/style hashes, with connect-src none. No wallet or RPC is introduced.
- SECURITY.md lead status and the REVIEW-SUMMARY F-013 row now say closed on 15e501c, with the independently reported 89-pass/0-fail/1-skipped offline run. Historical raw evidence and replay provenance were not rewritten or retroactively committed.
- ARCHITECTURE.md is explicitly labelled a historical Phase 0 proposal, not current implementation documentation.
- TOKEN-ASSUMPTIONS.md contains the owner's exact reviewer-reported 3 December eth_getCode observation for the admin at block 4161683 and latest. It is explicitly attributed, not represented as a new RPC read by this session.
- README has Windows x64 prerequisites and step-by-step source-root, pinned npm install, compiler download/hash, offline Solidity/Node checks and browser/standalone preview instructions. They do not invoke the live tier or require a wallet. Installation/download instructions were not executed here. Tier0 and the new unverified-fixture reporting rule are described.

## F-037: safe diagnostics

The pre-fix seven-test reproduction failed all seven cases. It included swallowed recovery codes, loss of diagnostic context and unknown shared-block handling. Preserved raw TAP: docs/review-diffs/f037-f039-red.tap.

A fixed allowlist in tools/review/safe-errors.mjs admits the existing recovery codes and explicit preflight, RPC read/broadcast, token pin, runtime, readiness, simulation, gas cap/ceiling, signer, wallet unlock, revert, reorg, timeout, unknown-evidence and plan/HEAD codes. Fixed-message throw sites on the tier path attach these codes; arbitrary messages/payloads are never copied. Unknown errors become UNCLASSIFIED.

Failure files and CLI stderr carry code, tier, fixture, step, phase, plan SHA-256, broadcastAttempted (true/false/unknown) and resumeAllowed. The broadcast flag is read from durable records; missing evidence before any signer reservation is false, corrupt/unreadable evidence unknown. Recovery eligibility still requires the existing plan/commit/nonce/chain-proof gates and fresh permits; resumeAllowed is not owner permission and never allows rebroadcast.

Only failure objects created by this module are trusted for output context (WeakMap ownership); an injected provider object cannot smuggle a secret into an apparently valid hash/context field. Journal preparation/reconciliation records safe failureCode values and never external error text. The public printer ignores provider-supplied failure objects and raw messages.

## F-039: terminal unverified fixtures

Plans now bind failurePolicy=STOP_EXCEPT_CANONICAL_SHARED_BLOCK_UNVERIFIED, also present in typed confirmation. Old plan hashes are invalid: regenerate/review before a first run. Never edit a plan already used for a live transaction or reset the shared ledger.

Payment and amount-bearing setup collectors mark terminal_unverified only when a matching transaction/receipt is canonical with at least two confirmations, the transaction hash is present in the shared block, and all other existing evidence checks pass. Payment event/Transfer/balance/invoice checks and funding Transfer/balance checks are still required. Any missing, pending, reorged, mismatched or inconsistent evidence remains unknown and stops the tier. A terminal result is never labelled settled, blocked or reverted.

The journal records terminal_unverified. The engine stops all remaining actions in that fixture, saves immutable unverified evidence, retains its checkpoint entry and proceeds to the next fixture. Resume validates the immutable file and skips that fixture without signing or resending; an interrupted final file write can restore the identical saved bytes. Run status distinguishes completed_with_unverified. Replacement requires a new owner-approved plan, with the same cumulative ledger and no released ceiling slots.

Scoring keeps unverified losses null. Public replay coverage includes every planned fixture, including not-started/missing ones that the old builder omitted. Every suite has its complete denominator and observed/unverified/unknown counts; any unverified or unknown case forces completeTotal=null. Owner/reviewer attestation may validate recorded partial evidence, but it cannot turn uncertainty into a complete suite total. Results remain null until the existing dual evidence-bound attestation; the page displays UNVERIFIED and keeps such fixtures visible. Local and public replay remain separate.

## Checks actually performed

- Final Node suite: **292 passed, 0 failed, 1 skipped**, 293 total, including **40 new tests**. Real viem signing test deliberately disabled. Tests use mock RPC and ephemeral local fixtures, not a live node. Test file list, command and hashes are in docs/evidence/f037-f039-tests.json. Empty stderr.
- New tests exercise allowlisted code/context retention and secret exclusion; malformed signer output; forged failure objects; all three durable broadcast states; shared payment and funding through the real collectors and journal; whole-fixture skip, later-fixture progress and resume; scoring/replay denominators; pending, reorg and inconsistent-delta stops.
- Both HTML files passed UTF-8/mojibake checks. Independently recomputed CSP hashes match every inline script/data/style block in the offline page. Embedded JSON parsed; both executable module bodies passed node --check; no external script or fetch call remained. No browser visual test was run.
- README's six PowerShell blocks passed parser-only syntax checks. Pinned inputs check passed for 14 vendored OpenZeppelin blobs and frozen benchmark v2. Fresh-install/clone/download commands were not run.
- Contract/spec bytes match committed Git blobs; owner-installed package hashes match the supplied Anvil-era values. HEAD unchanged, index empty. No package, contract or benchmark edits.

## Not run / limits

No public RPC, live shape probe, F-038 fork rehearsal, real account signing, broadcast, deployment, transfer, faucet, install, commit, stage or publication. No user keystore or private-project file accessed. No Solidity/fork suite rerun. AUD 0 additional spending. Passing mocked tests do not establish real-node compatibility or close these findings independently; review the diffs before owner execution decisions.
