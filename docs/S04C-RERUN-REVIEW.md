# S04/C one-fixture rerun candidate - 5 December 2026

Review baseline: 3c5cda0d694262c76b9f9213088b3db52b135677. Uncommitted build for reviewer check only. The owner lifted the repository hold for this task alone. F-040 stays deferred. No new live result is claimed.

## What changed

Added one fixed tier name, `Tier1A-S04C-Rerun`, containing exactly `S04/C` and only model C. It uses the same frozen-spec fixture builder, setup sequence, payment intents, failure policy, typed tier confirmation, single-use signing permits, fresh deployment binding, checkpoint/resume engine and public host. It is not a general scenario/model selector. Normal tier serialization is unchanged, including a regression hash for a synthetic Tier1A plan produced by 3c5cda0.

The offline generator is `tools/review/generate-s04c-rerun.mjs`. It reads the original plan, completed-with-unverified checkpoint and immutable S04/C fixture evidence, requiring original commit 3c5cda0, shared-block unverified funding at setup-0, no payment step/observation, matching hashes and matching deployment binding. It derives the same owner/agent/recipient aliases from the original plan, not new configuration. The new C creation/runtime bytecode hashes must equal the original C template. Original files are opened for reading only.

The new plan records hashes and paths for the original plan/checkpoint/fixture, the original commit, the reason and the original ledger root. It explicitly preserves the original rather than superseding it. Execution rechecks those references and rejects changed evidence/authority/bytecode. The run directory is separate: `Tier1A-S04C-Rerun-<new-plan-SHA256>` beneath the same external state root. Old Tier1A checkpoints and evidence are never resumed, overwritten or relabelled by this mode. Repeated generation at the same source revision yields the same execution identity, so changing the generated plan file location alone does not create another run.

## Transaction and reservation envelope

| Planned operation | Transactions | Sum of gas ceilings |
| --- | ---: | ---: |
| Fresh SafePayVault deployment | 1 | 4000000 |
| fund, setLimits, setAgent, registerVendor, approveInvoice | 5 | 1500000 |
| Two payment attempts on the same invoice | 2 | 700000 |
| Total | **8** | **6200000** |

Seed funding: **100000 units = 0.1 tUSD8**, into the fresh vault. The local pinned compiler check confirmed the C deployment fits the existing 4000000-gas plan floor. These are planned ceilings, not measured public gas costs. Guards may stop a run before all eight transactions occur; another shared block retains the same terminal-unverified behaviour.

The owner reports **0.4095 tQDAY already reserved**, leaving **0.0905** under the unchanged **0.5 total**. The actual live ledger was not accessed in this task because its owner-configured path was not supplied. Production generation/execution requires the original ledger root and at least 409500000000000000 wei of prior reservations; a missing, empty, reduced or different ledger fails. No old ceiling is released, reset or repurposed. New plan slots are added to all prior reservations.

For an owner-supplied gas quote q in wei/gas, the existing doubled-price policy reserves `6200000 * (2*q)` additional wei. At an **illustrative**, not live-observed, quote of 1000000000 wei (1 gwei), this adds **0.0124 tQDAY**, making the cumulative reserved ceiling **0.4219**. With exactly 0.4095 already reserved, the maximum whole-wei quote fitting this envelope is 7298387096 wei/gas; the next wei is refused. Higher existing reservations reduce this headroom. The live whole-plan preflight still reads the current quote and atomically enforces the cap before the first deployment; an offline quote is not permission to spend or a promise that live preflight will pass.

## Two commits and public replay

Original live evidence remains bound to **3c5cda0**. The new generator defaults to the existing clean-tree/recorded-HEAD guard, so it is intentionally unavailable while this candidate is uncommitted. After independent review and a separately owner-approved tooling commit, generate the rerun plan against that **new** source revision. Nothing in this task approves or performs that commit.

The existing public replay builder accepts **one plan and run per snapshot**. It verifies checkpoint.commit against plan.commit and writes sourceCommit from that plan, not from the tool's current HEAD. Therefore it can read the original 3c5cda0 plan/run and separately read the new rerun plan/run without rewriting either commit. Tests demonstrate two snapshots with distinct sourceCommit and planSHA256 values, with the original S04/C still unverified.

Keep the original Tier1A snapshot and its 18-fixture denominator intact. Export a separately named rerun snapshot (one-fixture denominator) through the unchanged builder. Each snapshot needs its own evidence-digest-bound owner/reviewer validation. Do not merge the two raw runs into a single sourceCommit, substitute the new commit into old observations, add the rerun as a new scenario in the old denominator, remove the original unverified attempt, or claim the old suite now has a complete total. Report a separately identified follow-up attempt. The current judge page reads one snapshot; leave the original displayed and retain the rerun as a separately named linked/downloadable snapshot after presentation/publication approval. Multi-snapshot UI work and F-040 are not part of this task.

**Original S04/C remains unverified. New rerun: [PENDING]. Its duplicate attempt has not run in this task. No testnet duplicate-block claim is made.**

## Future owner procedure (not executed; reviewer gate first)

After review, a separately approved tooling commit, and plan/scope/execution approval, use the actual original public plan/run paths and the SAME existing campaign state root. Do not supply a keystore or runner-config file to this offline generator.

```powershell
node tools/review/generate-s04c-rerun.mjs --original-plan 'ABSOLUTE_ORIGINAL_TIER1A_PLAN.json' --original-run-dir 'ABSOLUTE_ORIGINAL_TIER1A_RUN_DIRECTORY' --state-dir 'ABSOLUTE_EXISTING_SHARED_STATE_ROOT' --gas-price-wei 1000000000
```

Replace the example quote with the owner's chosen quote. Generation prints the new plan path, hash, expected counts, original-evidence references and budget envelope; it writes only a new plan directory and local build cache, not the ledger or original run. It reads no key/password, calls no RPC and signs nothing. Budget or provenance failures stop generation.

The existing owner `run-tier.mjs` CLI already runs this plan without another execution path. For future separately authorised execution, pass the generated plan, the existing owner runner config and the original state root, with all seven existing scope/RPC/broadcast/signing/package/lockfile/install flags. Review the full new plan and type its exact confirmation. Resume uses the same plan/root/commit and `--resume`. No live CLI invocation is authorised by this document; none was run here.

For later replay export, use the existing `tools/build-public-replay.mjs --plan NEW_PLAN --run-dir NEW_RUN --out NEW_UNIQUE_RERUN_SNAPSHOT.json` (optionally its separate validated attestation). Require the output path not to exist and keep it distinct from every original snapshot/evidence path. Do not write into the original Tier1A run directory or replace web/data/public-replay.json. No real snapshot was generated in this task.

## Tests and non-actions

Final selected regression suite: **187 passed, 0 failed, 0 skipped**, including **23 new tests**. Test command/list, TAP SHA and empty-stderr SHA are recorded in `docs/evidence/s04c-rerun-tests.json`. The initial targeted suite passed 21/21; boundary and bytecode-drift checks were then added. Tests use synthetic original evidence, mock RPC and signing-policy assertions; they do not create real signatures or access keystores. A pinned local compiler/EVM construction check verifies the gas floor, not a public or fork deployment.

Coverage includes exact fixed scope/template compatibility, no original-file or ledger writes during generation, provenance mismatches and no-payment condition, duplicate plan identity, wrong/reduced ledger roots, quote boundaries, runtime cap/reused reservations, current host approval/confirmation/HEAD checks, fresh single-use permits and resume without another deployment, and distinct old/new replay commits and denominators. Original evidence hashes remain unchanged in those tests.

All 97 captured files under contracts/, benchmark/, the scoring modules and package manifests match their pre-task hashes. Existing real live evidence and ledger were not read or modified; byte-preservation tests used synthetic copies. No commit, staging, install, public RPC, signing, broadcasting, token transfer, user keystore access or publication occurred. No real rerun plan was generated. AUD 0 additional spending. The Solidity benchmark suite and F-038 rehearsal were not rerun. Stop here for independent reviewer check; repository edit permission does not extend to unrelated tasks.
