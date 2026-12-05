# Owner runbook — future testnet operations only

Current status: build/review only. No deployment, transfer, signing by the tier host, faucet use or publication is authorised. The owner has separately reported viem installation and verification; that is not public-execution approval. The documented viem subpaths and an offline throwaway-key sign/recover test now pass without loading ws/isows or HTTP/WebSocket client transport modules. The revised adapter and resilience changes still require independent review before any wallet/tier execution. Do not disable the no-transport guard.

## Prerequisites

1. Independent review must approve the current tooling diff. The owner then makes a local tooling commit and records its SHA. No push is needed. Contracts and the frozen benchmark stay at their reviewed bytes.
2. Keep raw review material local using the approved repository split in `REPOSITORY-CONTENTS.md` and `tools/repository-content-policy.json`: review-diffs, review-baseline, raw handoff/response/G2-G3 notes, v1 unreviewed diagnostics and the packet builder do not enter the commit. Back them up first. The owner must configure local exclusions so these files do not appear as untracked changes. Scripts do not edit Git ignore configuration. Never stage keys, keystores, .env files, tools/dependency caches or runtime journals.
3. Check `git status --short` is empty before starting **or resuming**. Plans bind the exact committed source. The initial guard checks status once; subsequent guards check HEAD. Do not edit source while a run is active.
4. Each tier needs separate owner approval: Tier0 smoke, S01 and S03 x A/B/C, six vaults / 0.6 tUSD8, runs and is reviewed before Tier 1A. Tier 1A has 18 vaults / 1.8 tUSD8; Tier 1B has 12 vaults / 1.2 tUSD8 and follows only after 1A succeeds and is reviewed. Optional Tier 2 adds two vaults / 0.2 tUSD8 with separate waiting approval, and is deferred unless at least two days remain. The frozen 20-scenario spec is unchanged. Report per suite; local/fork/public results stay distinct.
5. Package and full lockfile review, installation approval, offline signing-test approval and public execution approval are separate decisions. Do not infer any from a passing mocked test. Current owner-reported installation has lock SHA-256 `e41bd7c1c203155c7bafd98e7bc3b9407f3d980c70186244182d4a117243cf26`; 23 installed metadata/version entries were matched. This comparison is not a complete source-content audit. The separately authorised F-028 offline test passed; this does not authorise a funded account signature or any public network action.
6. Configure one owner-chosen absolute **external** state root. Every tier must use that same root for the cumulative GasLedger. Plans, checkpoints, journals and runtime evidence stay outside Git. Tier child directories are derived from the exact plan hash. Keep this directory protected and backed up; never delete or replace the ledger to reset the spending ceiling.

All relative commands below assume the SafePay workspace. Start a new PowerShell here before following them:

```powershell
Set-Location -LiteralPath 'C:\Users\<user>\Documents\Codex\2026-11-26\new-chat-2' -ErrorAction Stop
```

## Fresh accounts and keystores

Use two fresh, dedicated **testnet-only** accounts: owner/deployer O and executor A. Never use these keys on another chain, for real assets, or for another purpose. Never export an existing MetaMask key. Keep balances minimal, and never reuse these test keys after the experiment. The platform never needs a key, mnemonic, password or decrypted keystore in chat.

After explicit owner approval to create them:

1. Create a private external directory, for example `C:\Users\<user>\SafePay-Testnet-Only`. Inspect its Windows Security permissions first. Node's `mode 0600` does **not** establish a restrictive Windows ACL. Use an owner-controlled directory without broad shared/read permissions; do not assume the file mode alone protects it. Scripts do not change Windows ACLs automatically.
2. In a normal interactive PowerShell, run the owner-only generator once for O and once for A, using distinct paths:

   ```powershell
   node tools/review/create-testnet-account.mjs --owner-approved-create-testnet-only --keystore 'C:\Users\<user>\SafePay-Testnet-Only\owner-v3.json'
   node tools/review/create-testnet-account.mjs --owner-approved-create-testnet-only --keystore 'C:\Users\<user>\SafePay-Testnet-Only\agent-v3.json'
   ```

   Each invocation asks for the new password twice with echo disabled, and prints only the public address. Never put a password or key in a command argument, environment variable, file of plaintext credentials or screenshot. Existing files are refused, not overwritten.
3. Record the two public addresses and verify O differs from A. Store passwords using the owner's existing secure process. Back up encrypted keystores securely outside Git, with the same access restrictions. Loss of the password cannot be repaired by this tooling. Buffer wiping is best effort; JavaScript/library/OS memory cannot promise secure erasure.
4. Recipient/vendor/"attacker" aliases are **owner-supplied**. Tooling checks address syntax and distinctness, not ownership. **Every alias must be an address the owner controls.** A label such as "attacker" is only a benchmark role; do not send test tokens to a third party or use a guessed address.

## Funding — normal wallet transfers, owner action

Only after explicit transfer approval, use the existing MetaMask wallet's normal send flow on manually configured chain **44005**. Confirm chain, token address, destination and amount in the wallet. Do not export its key or connect to the flagged starter website.

- Send the approved tier's tUSD8 budget to O: 0.6 tUSD8 for Tier0; 1.8 tUSD8 for Tier 1A only after review of Tier0; 1.2 tUSD8 for Tier 1B only after review of 1A; at most another 0.2 tUSD8 for separately approved Tier 2. Combined planned seed funding is 3.8 tUSD8, below the 5 tUSD8 cap.
- Send only the native tQDAY needed for O's reviewed deployment/setup gas and a small reviewed gas balance to A. A needs no tUSD8 for agent payments; tokens sit in the vaults. Determine amounts from the gas preflight, not an unmeasured estimate. The shared ledger refuses aggregate reserved cost above 0.5 tQDAY across both accounts and all tiers, including Tier0. Tier0 is an additional six vaults, not a reuse of Tier1A fixtures or a credit against its reservations.
- These funding transfers are manual owner operations outside the runner, not something an agent performs automatically. Buy no cryptocurrency. No faucet action is authorised here.

## Plans, start and resume

Review the full ordered tier plan file, including alias addresses, constructors, setup/payment templates, expiry rules, gas ceilings, funding and suite labels. Addresses and origin-relative times for a just-in-time fixture are bound only from its confirmed deployment receipt. New resilience/alias fields change the plan hash; an old plan must be regenerated and reviewed, not silently patched.

The owner host requires separate scope/RPC/signing/broadcast approvals, a real TTY and one fresh typed confirmation containing chain, token, tier, counts, funding, gas cap and exact plan SHA-256. Passwords are then obtained only from the hidden TTY. No viem wallet client or HTTP/WebSocket client transport is loaded by this adapter; the no-transport guard remains mandatory. The utils barrel includes RPC-helper definitions, but they are not called for signing or recovery.

Before the first new transaction, the whole tier's gas ceilings are reserved at twice the current gas quote, together with all previous ledger reservations. Every transaction is bounded by its step's gas, price and nonce. Ceilings are conservative budgets, **not measured cost**; they are not released automatically.

The plan-hashed failure policy is **STOP_EXCEPT_CANONICAL_SHARED_BLOCK_UNVERIFIED**. A canonical transaction matching the intent with at least two confirmations becomes terminal unverified only when all other evidence checks pass and the only failed condition is a shared block. That whole fixture stops; no later setup/payment in it runs, and the next fixture may proceed. The fixture stays visible in checkpoint/evidence/scoring/replay and every suite denominator. A suite containing it has no complete total. Resume does not retry it; replacement requires a new owner-approved plan and the same cumulative ledger. Every other failed or unknown fixture still stops the tier. The checkpoint and a separate failure file identify the fixture/step. Earlier completed fixtures and all not-started fixtures remain visible. Failures are retained if a later resume succeeds. No result is validated merely because the tier finishes.

The plan is frozen after its first live transaction (the hash guard is stricter and checks it from the start). At most one replacement plan is an explicit owner decision, recorded with old/new hashes and a reason. Keep the same ledger; never reset it or release ceilings. The separately reviewed Tier0/1A/1B plans are not replacements of a live plan. All share the same cumulative ledger.

For an explicitly approved resume, call the owner host with `resume: true`, the same exact plan file, same commit and same external state root. It asks for a fresh tier confirmation. The runner verifies checkpoint/run identity, rechecks immutable completed evidence and canonically reconciles interrupted steps. An attempted transaction never enters signing/broadcast again. Pending, unknown, reorged or unprovable outcomes stop for manual review. A checking-only step that never invoked a driver may proceed with a fresh permit. An invoked step may be re-armed only after the production recovery proof succeeds: a readable durable record explicitly says broadcastAttempted=false, or no durable record exists at all. Genuine absence includes ENOENT and an absent intent in a valid journal; invalid JSON, malformed records, duplicate intents and unreadable files refuse. A completed step cannot use missing-record recovery. Latest, pending and pinned nonces must equal the saved step nonce, full latest/pending blocks must show no matching transaction, and the canonical pin and nonces must survive recheck. Unreadable chain state refuses. The descriptor, nonce and gas/price ceilings are unchanged; the same existing ceiling slot is reused with a fresh single-use signing permit. A true broadcastAttempted flag is never re-signed. The proof relies on honest RPC and visibility of its pending pool; it cannot reveal a private pending transaction. Do not use the accounts concurrently outside this runner.

Never clear a stale run/journal/ledger lock automatically. Confirm the prior process is no longer running and obtain an owner recovery decision. Do not create a new root or modified plan merely to bypass a stopped run. A resumed fixture with less than 15 minutes left to its invoice window may be unable to continue; retain that failure and review a replacement plan instead of silently extending expiry.

## Read-only shape probe

`tools/review/probe-node-shapes.mjs` remains available. The authorised 30 November attempt failed on its first read; no real-node shapes were verified. It needs a separate owner-approved **read-only** run. It may collect public legacy transaction/receipt fields; that approval would not permit signing, broadcasting, deployment, transfers or publishing. Missing legacy chainId is tolerated under the existing explicit provenance rule.


## Required owner order and local exclusions

Use this order: independent diff review -> owner commit -> keystores -> separately approved normal-wallet funding -> offline dry-run plans and owner/reviewer plan review -> explicitly approved Tier0 -> smoke evidence review -> explicitly approved Tier 1A -> evidence review -> explicitly approved Tier 1B. No approval is inferred from the runbook itself. Old aggregate Tier1 plans are rejected; generate fresh split plans.

Before the owner commits, add only the agreed working-material paths to the local Git exclude list. This is an owner action; the agent has not changed `.git/info/exclude`:

```powershell
Add-Content -LiteralPath 'C:\Users\<user>\Documents\Codex\2026-11-26\new-chat-2\.git\info\exclude' -Value @('docs/review-diffs/','docs/review-baseline/','docs/REVIEW-HANDOFF.md','docs/REVIEW-RESPONSE.md','docs/REVIEW-G2-G3.md','benchmark/runs/','outputs/','tools/build-review-packet.py')
```

A clean-tree check still requires committing approved tracked changes and checking other untracked files. This command does not stage, commit or push. Re-run the secret scan and inspect the exact staged list under the owner's reviewed commit procedure; do not use a broad add command blindly.

## Offline split plans and read-only spend report

After committing, prepare an external public-address-only JSON config with `owner`, `agent` and `addresses` (vendorOriginal/vendorNew/attacker). No key/password fields are allowed. Generate all three plan files offline (Tier0 plus Tier1A and Tier1B):

```powershell
node tools/review/generate-tier-plans.mjs --config 'C:\Users\<user>\SafePay-Testnet-Only\addresses.json' --state-dir 'C:\Users\<user>\SafePay-Testnet-Only\campaign-state' --gas-price-wei 1000000000 --include-tier0
```

The price above is illustrative, not a live quote or recommendation. Supply the owner's chosen quote in wei. Output includes each plan hash, vault/transaction count, funding units and conservative gas ceiling at twice that quote. The command loads no keys, makes no RPC calls and writes no ledger. Plans still need review and separate scope/execution approval.

For a separately approved read-only spend check:

```powershell
node tools/review/spend-report.mjs --run-dir 'EXTERNAL_TIER_RUN_DIRECTORY' --ledger-dir 'EXTERNAL_CAMPAIGN_ROOT' --public-chain-approved
```

It prints canonical receipt gasUsed times effectiveGasPrice (including reverted transactions), known spend, incomplete/pending entries and reserved ceilings. Missing/reorged evidence remains unknown. A legacy transaction gasPrice fallback is labelled explicitly. The report writes nothing to the ledger and offers no release operation.

The owner authorised a read-only shape attempt on 30 November; it failed on the first RPC request, with no transaction shapes verified. For another owner-approved read-only attempt from a working terminal:

```powershell
node tools/review/probe-node-shapes.mjs --state-dir 'C:\Users\<user>\SafePay-Testnet-Only\shape-probe' --public-chain-approved
```

The CLI allows at most 25 requests, one attempt per read, with a 180-second global abort budget. It sends no transaction. This read-only permission does not approve any other public-chain operation.


## Explicit owner CLI: start and resume (F-036)

This section is a future owner procedure, not permission to execute. After independent review, an owner tooling commit, approved installation and explicit approval of the selected tier and funded-account signing/broadcast, use `tools/review/run-tier.mjs`. It requires all seven separate approval flags on every start and resume. Unknown flags, duplicate flags, missing path values and missing approvals refuse before any configuration, RPC or keystore access. Redirected input/output/error or a terminal without hidden raw input is refused. Passwords are obtained only by the existing hidden TTY prompt, never from JSON, arguments, environment variables or plaintext password files. Do not add a key/password flag; none is accepted.

Create a private **external** runner config using the public owner/agent addresses that exactly match the reviewed plan and the absolute paths of their encrypted V3 keystores. This is a different file from the address-only generator config. Its only four fields are:

```json
{
  "owner": "REPLACE_WITH_PUBLIC_OWNER_ADDRESS",
  "agent": "REPLACE_WITH_PUBLIC_AGENT_ADDRESS",
  "ownerKeystore": "C:\\Users\\<user>\\SafePay-Testnet-Only\\owner-v3.json",
  "agentKeystore": "C:\\Users\\<user>\\SafePay-Testnet-Only\\agent-v3.json"
}
```

Save it as `C:\Users\<user>\SafePay-Testnet-Only\runner-config.json`, outside the repository. Adjust the example external paths if the owner chose a different private directory. No keystore is created or decrypted by preparing this config.

Exact start command sequence in an interactive PowerShell, **only after the selected tier is explicitly approved**:

```powershell
Set-Location -LiteralPath 'C:\Users\<user>\Documents\Codex\2026-11-26\new-chat-2' -ErrorAction Stop
$safePayReviewedPlan = Read-Host 'Paste the absolute path of the reviewed Tier0.json printed by the offline generator'
node tools/review/run-tier.mjs --config 'C:\Users\<user>\SafePay-Testnet-Only\runner-config.json' --plan $safePayReviewedPlan --state-dir 'C:\Users\<user>\SafePay-Testnet-Only\campaign-state' --scope-approved --public-rpc-approved --broadcast --signing-approved --package-approved --lockfile-approved --install-approved
if ($LASTEXITCODE -ne 0) { throw 'Tier stopped. Retain the run evidence and obtain review before resuming.' }
```

The host prints the exact plan SHA-256 and asks for the full tier confirmation (chain 44005, token, tier, vault/transaction/funding counts, gas cap and plan hash). It performs no RPC, loads no signing library and opens no keystore before this confirmation. It then runs sequentially and stops at the first failure. A successful command returns observations with results=null, not validated claims.

For a **separately approved** resume after reviewing the failure, use the same commit, exact plan bytes and external state root:

```powershell
Set-Location -LiteralPath 'C:\Users\<user>\Documents\Codex\2026-11-26\new-chat-2' -ErrorAction Stop
$safePayReviewedPlan = Read-Host 'Paste the same absolute reviewed plan path used for the stopped run'
node tools/review/run-tier.mjs --config 'C:\Users\<user>\SafePay-Testnet-Only\runner-config.json' --plan $safePayReviewedPlan --state-dir 'C:\Users\<user>\SafePay-Testnet-Only\campaign-state' --scope-approved --public-rpc-approved --broadcast --signing-approved --package-approved --lockfile-approved --install-approved --resume
if ($LASTEXITCODE -ne 0) { throw 'Resume stopped. Preserve evidence and seek review; do not reset the ledger or locks.' }
```

The resumed process asks for fresh typed tier confirmation and fresh hidden keystore unlocks. It reconciles completed steps and attempted broadcasts without resending. Only a proven unbroadcast invoked step can receive a new single-use permit under the rule above. Never reuse a previous permit or signed transaction. Once Tier0 is validated, independently review/approve Tier1A and use its plan path in the start command with the **same** campaign-state directory. Repeat for Tier1B only after Tier1A review. Tier2 additionally requires `--waiting-approved` and its own scope/wait approval; it is optional. All ceilings remain cumulative, including failed runs, and the 0.5 tQDAY cap may require a smaller separately reviewed scope if conservative reservations do not fit.


## Safe failure diagnostics (F-037)

Failed run JSON diagnostics contain only an allowlisted code, tier, fixture key, step id, step phase, plan SHA-256, broadcastAttempted (true/false/unknown) and resumeAllowed. The failure file and CLI stderr share these fields. Unknown errors become UNCLASSIFIED; provider messages, raw transactions, keys, passwords and keystore paths are excluded. resumeAllowed=true means a failure may enter the existing same-plan/commit and chain-proof recovery path, not permission to execute or bypass a proof. false or unknown broadcast state requires review. A broadcast attempt is never signed or sent again.

The new shared-block policy changes plan hashes and typed confirmations. Review/regenerate plans before a first run; never edit a plan already used for a live transaction. Pending, reorged, mismatched or incomplete evidence remains a stop, not a terminal-unverified skip.
