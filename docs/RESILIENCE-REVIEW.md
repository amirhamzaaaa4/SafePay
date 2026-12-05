# F-027 through F-030 — build-for-review handoff

27 November 2026, Brisbane. HEAD remains `15e501c4037a14f79ce2fe093e960a88541bcde8`. The owner relayed an independent 156-pass review of the preceding candidate, with TAP hash prefix `a206997b`; the raw independent TAP/full hash was not supplied. That result does not cover this new diff. A local-only parent source snapshot supports the delta. No public execution is approved.

**Author verification: 177 tests passed, 0 failed, 0 skipped** (156 regressions, 20 new resilience tests and one real offline viem test). The owner-installed dependency check matched 23/23 entries. This candidate awaits independent diff review.

## F-027: retries, recovery and gas ceilings

**RPC reads:** `approvedRpc` now retries transient fetch/timeouts and HTTP 429/5xx, up to three attempts. Each attempt is at most 30 seconds; the whole logical request has a 65-second deadline including backoff. Remaining time limits the last attempt. Response-ID/JSON-RPC errors and simulation reverts are not retried. `eth_sendRawTransaction` always has exactly one attempt, including timeout/connection failure. Provider payloads are not printed. Every test uses mock RPC; no public RPC ran.

**Durable run state:** a tier checkpoint is written and fsynced before invoking each driver step. It binds exact plan SHA-256, source commit, canonical run directory, shared ledger directory, fixture keys, intended transaction, nonce and gas/price ceilings. An exclusive run lock prevents concurrent execution. Locks are never automatically broken. Atomic file updates and fsync are used; protected local storage and ordinary filesystem durability remain assumptions, not an authenticated/tamper-proof storage claim.

The phases distinguish checking-only work, an invoked transaction step, and completed evidence. Resume requires a new owner confirmation, matching commit/plan/run identity and the same external state root. Existing completed fixture evidence is hash-checked and its transactions are reconciled against chain data; it is not silently overwritten. A missing final file can be reconstructed only from matching checkpoint evidence after transaction revalidation. Historical setup-verification blocks are checked at their pinned hashes, rather than incorrectly requiring an already-paid invoice to look unspent at latest.

**No resend path:** `LocalCoordinator.reconcile` cannot call prepare/broadcast and refuses missing or unbroadcast records. Setup/public adapters expose that path separately. The production tier recovery helper checks the durable record, intended sender/to/data/value/nonce, commit, actual legacy transaction, fee ceilings, canonical receipt and two confirmations. Deployment recovery also derives the contract address/time from its creation receipt and rechecks runtime, owner and token. A pending or unprovable record stops. Even an invoked step known not to have broadcast is conservatively refused instead of automatically signed again. A checking-only step that never invoked a driver can proceed. Every new step receives a new signing permit; a consumed/expired permit is never reset or reused by resume.

**Visible failures:** policy is STOP_FIRST_FAILURE. Each failure writes the fixture/step to the checkpoint and a separate failure record; later fixtures stay explicitly not started. Earlier completions remain visible. Failure history remains attached after a successful resume. Unknown, pending, reorged, stale, corrupt or expired state is never relabelled successful, and no failure is removed from a denominator silently. Results remain null until validated.

**Whole-tier preflight:** before the first new transaction/deployment, reserve ceilings for the whole tier at twice the current gas quote, including existing cumulative reservations. Deployment ceiling is at least 4,000,000 gas or the conservative local estimate plus 25%, whichever is larger; setup is 300,000 and each scored payment 350,000. These hashed plan values are budget limits, not measured costs. If the resulting ledger would exceed 0.5 tQDAY, stop before any deployment.

Each actual transaction binds to its existing ceiling by sender/nonce, with no double counting or reuse for a different transaction. Signing checks nonce, gas and price ceilings too. Reservations are monotone and never automatically released. Resume reprices conservatively at the current quote when new work is needed; it may refuse after a price increase. Fully completed runs can be revalidated without new gas reservations. Per-action readiness still precedes transaction allocation/signing; the up-front tier budget reservation is not a payment or a consumed chain nonce.

## F-028: installed library and real offline test

The owner confirmed installation; this agent installed nothing. The actual lock SHA-256 is:

`e41bd7c1c203155c7bafd98e7bc3b9407f3d980c70186244182d4a117243cf26`

All **23 of 23** package-lock entries matched installed lock metadata and package versions. This verifies those entries, not every installed source byte or a complete supply-chain audit. The actual package/lock files were not edited by this agent; they differ from 15e501c because of the owner-performed installation. Their owner-installed fingerprints are recorded separately from protected contract/spec hashes.

The adapter now loads the documented `viem/accounts` and `viem/utils` subpaths. It imports no private `_esm` leaf paths. The utilities barrel does **not** export `recoverTransactionAddress`. The adapter therefore composes documented `parseTransaction`, `serializeTransaction`, `keccak256` and `recoverAddress` primitives following viem's own MIT-licensed unsigned-payload recovery procedure. It restricts recovery to protected legacy chain 44005. No stub recovery is used by the owner host.

The first integration attempt failed on the absent export. An initial attribution to the transport guard was incorrect and was corrected explicitly; the initial failure TAP and corrected compatibility record remain available. Module-resolution tracing showed both documented entry points load without forbidden modules. The utils barrel contains RPC-helper definitions; those helpers are not called for signing/recovery. The guard rejects ws/isows and HTTP/WebSocket **client transport modules**, and live module-cache checks run after signing too.

After the owner authorised real-library F-028 work, the offline integration test generated an ephemeral in-memory key, signed a zero-value self-addressed legacy transaction with chainId 44005, recovered the same sender, and checked EIP-155 v is 88045 or 88046 and the parsed legacy type. It asserted no ws/isows or HTTP/WebSocket client transport module was loaded. No key or raw signature was written or printed. The test used no RPC and broadcast nothing. Its non-secret result is in `docs/evidence/viem-real-sign-recover.json`.

The integration test is skipped by default. An explicit non-secret approval marker outside the repo and opt-in flag are required; the marker binds the approved lock hash and separate package/lock/install/offline-test approvals. No password/private key is read from an environment variable. This offline permission is not a funded-account, public signing or deployment permission.

## F-029 and F-030

The plan and validator explicitly state that recipient/vendor/"attacker" aliases are owner-supplied; syntax/distinctness checks do not validate ownership. Every alias must be controlled by the owner. No key proof is requested.

`OWNER-RUNBOOK.md` now covers the Windows ACL caveat, fresh testnet-only O/A accounts, minimal balances, never reusing those keys, two external encrypted keystores, hidden TTY passwords, secure backup and owner-only normal MetaMask funding transfers. It also lists the local tooling commit/exclusion/clean-tree prerequisites, reduced-scope/wait approvals, separate dependency/install decisions, one shared ledger root, fresh tier confirmations, resume/failure rules and the unexecuted read-only shape probe. Its commands are future owner operations, not actions performed here.

## Validation and limits

Current counts, commands, SHA-256 evidence and protected-input checks are in `docs/evidence/resilience-tests.json` and the new manifest. Tests cover read deadlines/retries and no write retry; interruption after deployment/before setup, after setup/before payment, timeout after a mocked broadcast, pending broadcast and refused resend; completed evidence tampering, commit/plan/run identity, fresh permits, whole-tier refusal before deployment, persistent gas ceilings and malformed ledger state. The real viem test is offline; all chain operations in other tests are mocks. New default recovery helpers also have direct read-only fixture tests. A successful mock resume is not a live recovery claim.

No public RPC, node-shape probe, fork, dedicated account creation, owner keystore unlock/CLI, owner tier host, funded-account signature, broadcast, public deployment, token transfer, faucet, dependency install by this agent, staging, commit, push or publication. Only separately authorised offline ephemeral signatures occurred. No private-project access. Additional spending AUD 0. Contracts, ExactTransfer test and frozen benchmark bytes remain unchanged.

Stop here for independent diff review. Source changes remain uncommitted. Public execution, scope and waiting approvals remain separate. The raw delta stays local; the manifest lists changed/new files with SHA-256 values and identifies the parent source snapshot.
