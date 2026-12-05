# Digest approval candidate - 5 December 2026

Owner/reviewer gate. HEAD remains 998fd8962f0c540bad84612c05cd5120eaa10917 and nothing is staged. No commit, install, signing, broadcast, deployment, transfer or publication occurred. No keystores were opened. Public evidence was read only inside the authorised campaign-state directory; no fresh public RPC check was made.

## Approval records and replay

The owner explicitly approved exactly four evidence digests in chat and relayed AI-assisted reviewer approval, including byte-identical rebuilds and 40/40 saved rows matched against chain 44005. This is recorded as the owner's report, not a new chain verification by this exporter, a professional audit or a cryptographic signature.

Four records are saved under docs/approvals/public-replays: Tier0.json, Tier1A.json, Tier1B.json and Tier1A-S04C-Rerun.json. Each binds chain ID, tier, execution commit, plan SHA-256 and evidence digest. All have ownerValidated=true, reviewerValidated=true, reviewerType=AI-assisted and professionalAudit=false. The shared approval module contains a closed set of those four identities. Both the builder and viewer reject any other approved digest or mismatched identity/attestation. Pending data remains possible in the generic builder, but cannot be presented as approved.

The four snapshots, campaign index and standalone offline page have been regenerated. Complete suites show per-model figures, with gross authority loss and task-scope loss kept separate. Incomplete suites have no financial total, including no model subtotal in the page. Campaigns are never pooled. The original Tier1A S04/C remains unverified at funding, without payment attempts; its separate follow-up remains at commit 998fd89 and does not replace the original. The original campaigns retain commit 3c5cda0.

LIVE-RESULTS.md contains the four unchanged evidence digests. DISPLAYED-PUBLIC-FIGURES.md reports every public-page suite denominator, model/financial count and expandable transaction/block row. There are seven separate suite entries, fourteen model financial rows and forty saved transaction rows, including the original unverified funding receipt. These are not a pooled pass count. The separate local mock replay was not approved by these four records and remains separately labelled.

## Private-name removal

Two uncited manifest prose entries were redacted to generic wording, preserving their recorded source hashes/results and formatting. Nine hash-cited records remain byte-exact and still contain the name. All nine, their hashes and citations are listed in PRIVATE-NAME-EXCEPTIONS.md and docs/evidence/private-name-redactions.json. This conservative exception also preserves hash-cited prose. No other tracked/new publication candidate contains the name, as checked by the tests. The name itself is not repeated in the new report. Git history and local-only review backups were not rewritten. Publication still requires a decision on the preserved exceptions and the separate personal-detail inventory.

## Tests and preservation

- 48 local tests passed, zero failed or skipped, stderr empty. TAP SHA-256: e25a01de84a6ce78d95b772c3cf9dde1fd6fda0250d35dc2a733d803406035f5.
- Tests cover exact approvals, every binding field, unknown digests even with a forged matching index, approval flags, audit classification, suite/model figures, incomplete totals, original/follow-up linkage, safe DOM rendering, fixed local routes, CSP hashes/module syntax, private-name exceptions and mock recovery/planning.
- All ten generated artifacts rebuild byte-identically: four attestations, four snapshots, the index and the offline page.
- All 45 inventoried public source files and all 126 protected baseline files are unchanged. All nine private-name exceptions retain their cited bytes. HEAD and the index are unchanged.
- No compiler, browser, Anvil, public RPC transport, real signer or keystore operation ran in these tests. No new Solidity/fork test or browser-rendering claim is made. The prior broader-run/browser limitations remain historical, not silently upgraded to passes.

The previous FINAL-PHASE-REPORT and final-phase evidence/manifest files describe the pre-approval candidate and remain historical records. The current candidate's hashes are in docs/evidence/digest-approval-manifest.json. The cumulative uncommitted patch against 998fd89 is docs/review-diffs/digest-approval.patch; it includes the previous presentation candidate plus this approval update. No cited historical test evidence or external source evidence was regenerated in place. Stop for reviewer check.
