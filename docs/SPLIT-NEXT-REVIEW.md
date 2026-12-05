# Split tiers, F-031/F-032 and judge replay — review candidate

30 November 2026 (Brisbane). Committed baseline remains `15e501c4037a14f79ce2fe093e960a88541bcde8`. The owner relayed an independent 177-pass review (TAP prefix `4d3d2058`) and closure of F-028/F-029/F-030. The full independent TAP was not supplied. That result applies to the preceding candidate, not these new changes. A local-only source snapshot supports the delta.

**Verification: 193 passed, 0 failed, 1 skipped** across 194 tests. Seventeen new tests were added; the real signing test was deliberately skipped. The first full run exposed an obsolete error-message assertion; a later run caught a preview-handler extraction syntax error. Both were corrected and their debug TAP files retained locally. The final suite passed.

## Scope and plan hashes

Tier1A is S01/S02/S03/S04/S05/S17 x A/B/C: 18 vaults and 1,800,000 tUSD8 units. Tier1B is S11/S12/S20 x A/B/C plus S07/S16/S18 C-only: 12 vaults and 1,200,000 units. Tier2 remains separately approved S08/S19 C-only. LOCAL_ONLY is unchanged. The old aggregate `Tier1` value is rejected by strict plan validation; there is no silent conversion of an approved old plan. New split plan hashes must be reviewed. The generated plans contain 111 transactions for Tier1A and 85 for Tier1B; these are plan counts, not measured gas costs. Tier1B follows owner/reviewer acceptance of Tier1A; the owner host still needs separate scope/execution approval for each tier.

The frozen benchmark and contracts have not changed. Optional Tier2 is deferred unless at least two days remain and waiting is separately approved. Those timing/scope decisions are operator policy, not an automatic publication or scheduling service.

## F-031: a narrowly proven unbroadcast retry

`unbroadcast-proof.mjs` reads the durable record and chain state. It requires broadcastAttempted to be **exactly false**, the same commit, from/to/data/value/nonce, and consistent saved descriptor/ceiling fields. The recorded latest and pending nonce values must still match. This implementation is stricter when an older queued nonce existed: latest, pending and the target nonce must all be equal.

The proof checks chain 44005, a canonical full latest block, latest/pending/pinned account nonces, a readable full pending block, matching sender/nonce transactions in the visible head/pending blocks, and any recorded prepared transaction hash. The canonical header and nonce reads are rechecked. The monotonic EVM account nonce excludes a previously mined transaction at that target nonce. This relies on honest/readable RPC and protected state; it does not claim visibility into private mempools. Unreadable blocks, moved nonces, missing/corrupt records or a found transaction refuse the retry.

Only an invoked, proven-unbroadcast step can re-arm. Its exact original descriptor, nonce, gas ceiling and price ceiling are retained. The existing ceiling slot must exist and is reused; the retry does not call a new whole-tier reservation. A fresh, single-use permit is created and later invalidated. A true broadcast flag can only reconcile, never re-sign.

Public journal retries repeat the proof while holding their journal lock. Deployment evidence-store retries require the equivalent read-only proof before replacing a false-flag reservation; standalone callers without that proof are refused. No raw signed transaction is persisted in the checkpoint, journal or evidence store; retry calls the signer again under the fresh permit. No automatic retry is allowed for an invoked step lacking the required durable record. These rules apply to both setup/payments and deployments.

## F-032: no release operation

The owner runbook freezes a plan after its first live transaction (the existing hash guard checks even earlier). At most one replacement is an explicit owner decision, with old/new hashes and reason retained. The same ledger is never reset. No release tool was added.

`spend-report.mjs` is a separately approved read-only RPC command. It finds deployment/journal transaction hashes in the run directory, deduplicates them, and reads canonical receipts with two confirmations. Actual spend is gasUsed times effectiveGasPrice, including reverted transactions. An explicitly labelled legacy transaction gasPrice fallback is available. Pending, missing, unreadable or reorged evidence stays unknown; the known subtotal is separate from a complete total. It reports run and campaign reserved ceilings, writes nothing to the ledger and offers no releasable amount. It was tested with mocks, not executed against a public run.

## Offline plan command

`generate-tier-plans.mjs` takes an external public-address-only config, external state directory and owner-supplied gas price. It builds A/B/C locally, writes Tier1A and Tier1B proposal files and prints exact SHA-256, vault/transaction counts, funding units and conservative gas ceilings at twice that supplied quote. There is no RPC, key loader or ledger write. The normal clean-commit guard applies; no real owner-address plan was generated in the current dirty candidate. Tests use explicit mock builds/addresses.

## Public judge replay and documentation

`build-public-replay.mjs` is an offline artifact builder. It binds the plan hash, source commit, checkpoint fixture order and completed-file hashes. It also supports completed public payment rows from partial runs, with incomplete financial cases remaining unknown. Rows carry chain 44005, block/hash, transaction hash, receipt and fixed explorer links. Scoring comes from the public scoring module, grouped strictly by suite without the local harness schema or pooled totals.

Results remain null until an external owner/reviewer attestation binds the exact evidence digest and plan hash. Changed evidence invalidates that attestation; incomplete financial evidence cannot be marked validated. It is a recorded review decision, not a cryptographic identity proof or fresh chain query.

`web/data/public-replay.json` is a separate empty pending snapshot. The new judge section labels public rows and keeps numerical figures withheld while pending. Local replay rows remain explicitly LOCAL / chain 31337 / transaction not broadcast. No wallet, signing or public RPC is used in judge mode. DOM text is rendered with textContent and explorer URLs are rebuilt from validated hashes. The localhost static route handler supports separate files and rejects mutating requests.

README now describes invoice/epoch authority, evidence environments, suite boundaries, S17, owner/vendor/token trust, constrained settlement, scripted-agent limitations, AI assistance and attribution. Its Aevum integration table leaves public transaction links pending rather than inventing them. The runbook covers split scope, F-031, spend reports, local exclusions, shape probing, plan freeze and the owner order: commit -> keystores -> approved manual funding -> offline plan review -> approved Tier1A -> evidence review -> approved Tier1B.

## Checks, probe outcome and limits

Counts and exact hashes are in `docs/evidence/split-tests.json` and the new manifest. New tests cover the required nonce/transaction/flag/permit/ceiling cases, deployments and setup, offline plan output, spend-report immutability including reverted receipts, public replay approval/tamper handling and in-process static routes. Older tests were updated to the explicit scope change and the new proof-required refusal message; the refusal itself was not weakened. The real viem signing test is deliberately skipped today under the no-signing instruction.

The owner authorised the shape probe now. One read-only RPC request was attempted, with a global 180-second/25-request ceiling and no retries; it failed before any shapes were collected. The external failure record was copied into a workspace evidence summary. No cause such as a QDay outage is inferred. The CLI has also been tightened to count actual requests, one attempt per read, with the global abort budget. No transaction was sent.

A loopback HTTP smoke attempt was blocked by socket permissions (WinError 10013); its child server was terminated. Route and renderer logic was then tested in-process without sockets. No browser visual review is claimed.

Nothing was signed, broadcast, publicly deployed or transferred. No funded keys were loaded, no account generator/owner tier host ran, and no dependency install, faucet, stage, commit, push or publication occurred. Contracts, frozen spec and the owner-installed package/lock bytes are unchanged. Unit constructor simulations and mock chain operations are local only. Additional spending AUD 0; no private-project access.

The organiser Discord post and `.git/info/exclude` edits were assigned to the owner in the supplied plan; no messages or Git configuration changes were made here. This workspace exposes `.git` read-only. The Dec 4 submission/Dec 6 fallback remain owner decisions, with local/public evidence labelled honestly and no publication approval inferred. Stop here for independent diff review and the next explicit approvals.
