# F-008 RPC investigation â€” still open

## What the owner's saved report establishes

The report at docs/evidence/token-probe.json contains five successful responses: chain 44005, block 4161683, proxy bytecode, and two zero-valued EIP-1967 slots. It then reports a timeout. The old implementation launched four storage calls concurrently and only appended a read after receiving a response. Therefore the missing ZeppelinOS responses do not tell us exactly which request timed out or whether either one completed after the report was written.

The recorded proxy bytes contain PUSH32/SLOAD references to the ZeppelinOS implementation/admin slots. Offline tests verify these references and the saved bytecode's Keccak/SHA-256 self-consistency. This supports prioritising those reads; it does not identify the current implementation, admin or real-world controllers. It does not independently re-query the chain.

The implementation terminal has a separate failure: ENOTFOUND resolving the official RPC. That is recorded in token-probe-agent-connectivity.json without replacing the owner's report. No DNS, proxy, TLS, firewall or security setting was changed. Concurrent requests, RPC latency, rate limits and network path issues remain possible explanations for the owner-side timeout; a definitive cause is not claimed.

## Updated probe behavior

- Fixed official HTTPS RPC and block 4161683; no fallback to latest or another chain.
- One active request. No JSON-RPC batch or Promise.all request burst.
- 30 seconds per attempt; at most three attempts, with bounded backoff.
- 45 seconds maximum per logical read, so one failing read cannot consume the whole run; later attempts use remaining time.
- 180 seconds overall request budget; the earliest bound wins. Brief local checkpoint/cleanup work can follow that budget.
- Retries only for transient network/timeouts, HTTP 429/5xx or transient RPC errors. Invalid RPC IDs/envelopes and non-transient method errors are retained and not blindly retried.
- Public implementation()/admin() getters first, then the storage constants referenced by saved-on-run bytecode. Other slot families are recorded as skipped, not assumed zero.
- A failed independent read does not erase earlier values or prevent later reads while budget remains.
- Every attempt is checkpointed before network execution and after completion/failure, including request, response or failure, duration, HTTP status and attempt number.
- Source hashes and limits accompany the report. Earlier reports are preserved byte-for-byte under docs/evidence/token-probe-history/<SHA256>.json. A per-report lock prevents concurrent replacement; stale locks are not broken automatically.
- Identified addresses require unique storage candidates, getter agreement, nonempty implementation code and repeated chain/block-hash consistency. Getter-only or conflicting data stays incomplete.
- F-008 remains OPEN even after identity evidence is collected: pinned fork evidence and independent review are separate requirements. Validated results remain null.

## Re-run from ordinary PowerShell

From the SafePay workspace:

```powershell
node tools/probe-token.mjs
```

No installation or additional dependency is required. It prints each read's progress to stderr and saves checkpoints to docs/evidence/token-probe.json. Let it finish within its bounded request window. Do not run two probes simultaneously. If a previous interruption left a lock, investigate the active process/report before removing anything.

For an agent-terminal diagnostic that leaves the owner report untouched:

```powershell
node tools/probe-token.mjs --diagnostic
```

## Tests and review scope

```powershell
node tools/check-probe.mjs
```

Nineteen offline targeted tests cover retry bounds, timing budgets, sequential execution, failure/checkpoint records, malformed responses, wrong chains, reorgs, getter/storage conflicts and preserving later metadata reads. Synthetic addresses in tests are mock fixtures, not discovered identities. No signing, real transfers or live fork execution occurs in these tests. See probe-test-summary.json and probe-tests.tap.

The raw connectivity patch is retained as local review working material. Public source, probe tests and saved evidence remain included; no excluded review file is needed to run the probe checks. G0/G1 payment contracts, benchmark contents and runner/scoring behavior were not changed by this connectivity update. The owner has accepted benchmark v2 and MIT; first commit and independent review gates remain pending.

## Successful retry follow-up

The owner subsequently completed all 15 reads on the first attempt in about 6.2 seconds. Slot/getter values agree and the final pin is unchanged. The owner then completed one successful pinned local fork balance-delta test. This demonstrates those runs completed; it does not prove concurrency was the original cause of timeout. See TOKEN-ASSUMPTIONS.md for addresses, code hashes and fork evidence. F-008 is still open pending independent review.

## Fork-wrapper follow-up - 27 November 2026

The owner-run F-013 fork command reported zero tests. Its saved summary shows PIN_RECHECK_FAILED and a TimeoutError in the old 10-second preflight; Forge was never launched. This was a blocked network prerequisite, not an assertion failure or evidence that the guard is incompatible. Exact summary/raw/stderr copies are retained under fork-history by summary SHA-256. Earlier parent-source passing evidence remains separately preserved.

The wrapper now reuses the existing read-only RPC client through lib/fork-pin.mjs. It verifies chain 44005 and the exact block 4161683 hash sequentially, before and after the local fork. Limits: 30 seconds per attempt, at most three attempts, 45 seconds per logical read, 60 seconds per phase, plus a 180-second Forge process limit. Earliest limits win. It checkpoints attempts, prints progress, archives existing artifacts and takes an exclusive report lock. An interrupted stale lock must be investigated, not automatically broken. No signer, broadcast or mutable RPC method is introduced.

Thirty-one offline tests (12 fork-pin cases plus the existing 19 probe/client cases) passed, using mocked network responses. A separate isolated wrapper check confirms a wrong chain blocks before Forge, archives the prior raw files exactly and releases the lock. These are control-flow tests, not a real fork pass. Agent live preflight failed DNS after three attempts and left the owner's canonical report untouched. See fork-pin-tests.tap, fork-wrapper-offline-test.json and the fork-retry validation record under evidence. Contract/test source and the accepted benchmark were unchanged by this wrapper fix; the existing 89 offline contract passes remain historical evidence for those same source bytes.

The owner subsequently reran the revised wrapper successfully: four pre/post chain/header reads, all first-attempt successes, and one modified-source fork test passed. This demonstrates that run completed; it does not prove the longer timeout caused recovery or that RPC availability is reliable. See evidence/f013-fork-audit.json. Independent review remains pending.
