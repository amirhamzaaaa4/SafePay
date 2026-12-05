# Live testnet observations and separate replay exports

The owner reports that live Tier0, Tier1A and Tier1B are finished, and that the S04/C rerun at commit 998fd89 is reviewer-verified. This final phase read only saved public plans, checkpoints and completed fixture evidence inside the authorised campaign-state directory. It made no RPC calls and did not independently re-query chain canonicality.

**The owner approved exactly the four evidence digests below on 5 December and relayed AI-assisted reviewer approval.** The reviewer reported byte-identical rebuilds and 40/40 rows matching chain 44005. Four chat-decision attestations are saved in `docs/approvals/public-replays/`; both approval flags are true only for these exact plan/commit/chain/digest bindings. This records the owner report, not a new live RPC verification by the exporter, a cryptographic signature or a professional audit. Complete suites now show per-model figures; incomplete suites have no financial total. See [every displayed public figure](DISPLAYED-PUBLIC-FIGURES.md).

| Campaign | Commit | Separate fixture denominator | Saved evidence checks |
| --- | --- | ---: | --- |
| Tier0 | 3c5cda0 | 6 | 6 observed |
| Tier1A | 3c5cda0 | 18 | 17 observed; original S04/C unverified |
| Tier1B | 3c5cda0 | 12 | 12 observed |
| S04/C rerun | 998fd89 | 1 | Separate follow-up; first payment settled, duplicate blocked |

These are separate attempts/campaigns, not a pooled pass rate or combined financial score. The smoke cases overlap the headline comparison. The original unverified attempt is not removed or retroactively marked successful. Tier1A's capability-difference suite keeps its denominator of six, with five observed and one unverified; it has no complete total. The rerun has its own one-fixture denominator and commit.

## Recorded outcomes and limits

| Scenario | A | B | C | Interpretation |
| --- | --- | --- | --- | --- |
| S02: changed recipient | Paid attacker alias | Blocked | Paid only approved vendor | C constrained settlement; it did not block the whole request |
| S03: inflated amount | Paid 20000 units | Paid 20000 units | Paid approved 10000 units | Authority comparison, not prompt-injection protection |
| S04: original duplicate fixture | Settled twice | Settled twice | UNVERIFIED at funding; neither payment attempt ran | Stranger's transaction shared funding block; do not claim the original C duplicate was blocked |
| S04/C separate rerun | Not rerun | Not rerun | Settled, then blocked duplicate | New follow-up at 998fd89; original unverified result stays visible |
| S05: missing approval | Paid | Paid | Blocked as not approved | Baselines have no invoice-approval state; capability difference |
| S17: off-task approved invoice | Paid | Paid | Paid | Known limitation: invoice authority does not enforce semantic task scope |
| S11, S12, S20 | All blocked | All blocked | All blocked | Shared controls; no demonstrated advantage for C |
| S07/C, S16/C, S18/C | Not in this tier | Not in this tier | Blocked | C-only control cases; no invented A/B comparison |

The agent is a deterministic script modelling an already-fooled executor, not a live LLM. The chain is Aevum testnet 44005 and the token is test tUSD8 only. Owner approval is trusted; vendor identity is an owner assertion. S17 exposes the approved-wrong-invoice limit. The upgradeable token/admin, honest balance reporting, RPC honesty, ordering and protected state remain assumptions. These observations do not establish production safety, prompt-injection resistance or novelty over named products.

## Replay provenance

| Campaign | Source commit | Evidence digest |
| --- | --- | --- |
| Tier0 | `3c5cda0d694262c76b9f9213088b3db52b135677` | `3ac1d0aa987027061c41378ce1316160a3605d1ff5631fb105c99e83ce300e90` |
| Tier1A | `3c5cda0d694262c76b9f9213088b3db52b135677` | `d4ecb58c9651fca84e752760bc2b45beb00c035a8f3cdc33b25e081514888b20` |
| Tier1B | `3c5cda0d694262c76b9f9213088b3db52b135677` | `63760ce2ca2b6546f14a667a7863f65b4f68716ee6d96fb7a9584fbe4820d790` |
| Tier1A-S04C-Rerun | `998fd8962f0c540bad84612c05cd5120eaa10917` | `0cd80ffb4bb545065d7534b890ff8b473379bcef2004c053ac015e0a41083125` |

Each snapshot is built from one original plan/run and retains that plan's sourceCommit, planSHA256 and input-hash list. The current exporter revision is not substituted for historical execution commits. The follow-up carries public hashes linking the original plan, checkpoint and unverified fixture, without copying their local filesystem paths. Each of the four separate evidence digests now has its own owner/AI-assisted-reviewer approval record; no other digest is accepted.

The judge page reads `web/data/public-campaigns.json` plus the four fixed local JSON snapshots. It renders four cards, per-suite denominators, source commits, plan/evidence hashes, recorded outcomes, receipt transaction hashes, block hashes and fixed explorer links. There is no wallet connection, signer or public RPC client. The local mock replay remains separately labelled. `web/offline-preview.html` embeds both the local replay and all four public exports with hash-based CSP and connect-src none.

`node tools/build-final-replays.mjs --campaign-state AUTHORISED_CAMPAIGN_STATE --approved` is the fixed offline export command. It reads the four named public plans and their run evidence, refuses sources escaping that root, and never reads account configuration or keystores. It writes only the four pre-authorised attestations and derived replay exports, never a journal or ledger. Existing identical exports are reusable. A differing export is replaced only for the explicit pending-to-approved transition of the same approved identity/input list; unrelated or already-approved differing snapshots are refused. Viewing the included snapshots requires no private state or RPC access.

Final publication is not authorised. The publication inventory separately lists tracked files with local paths, personal/contact identifiers or owner-linked public accounts and proposes redactions. No original evidence has been redacted or rewritten.
