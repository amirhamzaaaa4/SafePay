# F-023 / F-024 / F-026 — new review candidate

27 November 2026 (Brisbane). Committed baseline remains `15e501c4037a14f79ce2fe093e960a88541bcde8`. No commit, signing or public execution is authorised. These additions are **not covered by the independent 130-test review**. That owner-relayed review is recorded separately in `docs/evidence/independent-tooling-review-20261127.json`; its full TAP was not supplied, so its reported hash prefix is not represented as a verified full hash.

## F-023: readiness and dependencies

The reviewer's downgrade to Low is retained: the earlier gas estimate already rejected premature activation. The new `tools/review/readiness.mjs` makes readiness explicit and testable. It reads a canonical header and typed contract state, simulates the exact sender/to/data/value at `latest`, and rechecks the header. Checks include pending vendor state; activation at readyAt plus two seconds; cancellation/proposal state; approval and agent expiries more than 120 seconds ahead; live seed session and approved, unexpired C invoice; and owner funding balance.

Every setup action now has `dependsOn` and nullable `notBefore`. The executor rechecks previous action receipts, canonical block hash and two confirmations. It rejects dependency/time/readiness failures before calling the nonce coordinator. It repeats readiness and simulation inside prepare before gas reservation and external signing. A previously broadcast action is reconciled, not re-simulated or resent. Existing per-action confirmations remain a conservative standalone API; the tier host supplies one hash-bound tier permit instead.

## F-024: one tier confirmation and just-in-time fixtures

`tools/review/tier.mjs` builds the complete ordered template plan from the frozen spec and locally built A/B/C deployment templates. The file contains all job order, constructor bytecode/runtime hashes, setup calls, requested payments, limits, funding and receipt-binding rules. Future vault addresses and origin-relative expiries cannot be literal constants before deployment: the plan explicitly identifies them as templates. Runtime can only bind the confirmed creation receipt address and block timestamp, then rebuild the same frozen-spec calls. No other substitution is allowed.

The owner reviews that file outside Git. One typed confirmation binds chain 44005, token, tier name, vault count, transaction count, total funding units, cumulative gas cap and the SHA-256 of the exact plan file. The hash is checked before dispatch and at the signing boundary. Only the current step can sign, once; changing the file or passing different calldata aborts. Fresh offline builds must match deployment templates before network use.

The default executor performs **deploy -> confirmed creation receipt -> exact runtime verification -> setup -> verifyCampaignState -> payments**, then starts the next vault. It checks at least 900 seconds remain before invoice expiry at pipeline entry and again before actions, and records origin, expiry and elapsed time. Tier 2 waits for actual vendor readyAt plus two seconds; no time warp. Waits and receipt polling are bounded. Pending outcomes reconcile; ambiguous outcomes stop for manual recovery. There is no automatic resend or automatic restart of an existing run directory.

One `GasLedger` instance, at the owner-configured external campaign root, is passed to deployments, setup and payments. Tier-specific journals/evidence are in child directories, allowing Tier 1 and Tier 2 to share the same cumulative 0.5 tQDAY ceiling. Reusing an existing tier run directory refuses before any deployment. All results remain null until validated.

| Proposed scope, still awaiting owner approval | Vaults | Planned transactions | Funding |
| --- | ---: | ---: | ---: |
| Tier 1: S01/S02/S03/S04/S05/S17/S11/S12/S20 x A/B/C; C-only S07/S16/S18 | 30 | 196 | 3.0 tUSD8 |
| Tier 2: C-only S08/S19, separate waiting approval | 2 | 19 | 0.2 tUSD8 |
| Combined proposed tiers | 32 | 215 | 3.2 tUSD8 |

These are template counts, not measured gas costs or throughput. Suite names come directly from the unchanged spec: interface_comparison, capability_difference, limitation, shared_control and control. Report denominators per suite; never pool baseline failures. The tier plan labels S06/S09/S10/S13/S14/S15 local-only. S06 has no public mined-revert claim: its owner-only call fails estimation before signing. Generic historical campaign generation is not silently rewritten; this reduced execution scope is a separately proposed tier policy.

## F-026: custody implementation for review, signing blocked

The proposed accounts are fresh, dedicated testnet-only owner O and agent A. The existing MetaMask wallet would fund them through normal owner-operated transfers; this tooling does not export an existing key, connect to MetaMask or perform those funding actions.

`tools/review/keystore.mjs` implements a deliberately bounded Web3 Secret Storage v3 subset: scrypt, AES-128-CTR and Keccak MAC, using Node crypto plus the existing Keccak implementation. Default scrypt N is 32,768; N below 16,384 is refused. Memory/CPU bounds also reject excessive parameters. This is for newly generated dedicated keystores, not a general-purpose importer of existing wallets. Files are external, canonicalised against the repo boundary and created exclusively; existing files are never overwritten.

`create-testnet-account.mjs` is a separate owner-run script, not executed here. It requires an explicit generation flag and two matching TTY passwords. It prints the address, never a key/password. `tty-secret.mjs` disables echo, has no environment/CLI/file fallback, handles UTF-8 input and backspace, and restores terminal mode. Runtime unlock also uses this TTY path.

`keystore-wallet.mjs` requires separate package, lockfile, install and signing approvals. It refuses any installed version other than viem 2.58.6 and imports only the exact-version privateKeyToAccount and recovery ESM leaf utilities. No wallet client or HTTP/WebSocket transport is imported. The production tier host fixes the official RPC adapter and real recovery implementation; it does not expose the test-driver injection used by the unit tests.

Before signing it derives and matches the requested sender, checks chain 44005, legacy type 0, zero native value, nonce/gas constraints, the current approved plan step and its exact to/data. Known public test accounts remain denied. Signed transactions are returned only in memory; keys/passwords/raw signed transactions are never journalled. Buffers are wiped when possible, but JavaScript strings, library internals and GC cannot provide guaranteed secure erasure. Node's mode 0600 does not establish a restrictive Windows ACL; the owner must choose a suitably protected external directory. These are custody assumptions for independent review.

**No viem package was installed or loaded, and no real signature/recovery was performed.** The metadata-only lockfile attempt failed ENOTFOUND. Full resolved lockfile, dependency/lifecycle review and real viem interoperability remain blockers. Leaf-import source intent does not prove the installed transitive module graph excludes ws; that must be verified after the separately approved install. The code is a review candidate, not a claim that F-026 is closed.

Primary format/API references checked: [Ethereum Web3 Secret Storage](https://ethereum.org/developers/docs/data-structures-and-encoding/web3-secret-storage/), [Viem local signTransaction](https://viem.sh/docs/accounts/local/signTransaction), [Viem recoverTransactionAddress](https://viem.sh/docs/utilities/recoverTransactionAddress). No published example private keys were copied into this repo.

## Validation and evidence

**156 author-run offline/mock tests passed, 0 failed, 0 skipped:** the previous 130 plus 26 new tests in `tools/test/tier-custody.test.mjs`. They cover dependency ordering and no nonce/ledger reservation on refusal; activation margin, cancellation/proposal state, expiry, funding and simulation refusal; exact tier confirmation, template tampering, 15-minute boundary, sequential JIT order, shared ledger, single-use signing permits and rerun refusal; throwaway in-memory key encryption/decryption, wrong password/address, weak scrypt, modified ciphertext, external-only paths, sanitized errors, TTY no-echo/UTF-8, signer policy and offline-only lock preparation. These tests **do not create real signatures**. The tier orchestration tests use mock drivers, not a live deployment or full real-node integration.

Raw TAP, summary, protected-input hashes and a secret pattern scan are in `docs/evidence/tier-custody-*`. The old independent 130-pass result remains historical, not retroactively attached to this changed setup/tier/custody code. Contracts, frozen spec and actual package/lock files remain byte-identical to 15e501c; the 89-pass contract suite and earlier fork were not rerun.

The delta patch compares against the previously reviewed 130-test tooling candidate; its parent manifest SHA is recorded in the new inventory. Exact SHA-256 values cover each changed/new file. Earlier candidate snapshots are preserved. No raw patches or secret material are proposed for publication.

## What was not run / open gates

No public RPC, real response-shape probe, fork, dedicated account creation, keystore generator CLI, owner tier host, real signing/recovery, broadcast, deployment, token transfer, faucet, package install, stage, commit, push or publication. Public documentation was read; a registry metadata-only resolution attempt was made and failed DNS. Tests used existing dependencies and temporary fixtures outside the repo. No private-project access. Additional spending AUD 0.

Still required: independent review of this diff; explicit owner approval of the reduced tier scope and any waiting; the complete viem lockfile and lifecycle review followed by separate owner installation approval; review/testing of the actual signer and live legacy response shapes; and separate approval before public execution. No instruction here authorises those actions.
