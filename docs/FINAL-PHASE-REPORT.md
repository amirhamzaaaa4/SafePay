# Final replay and documentation candidate - 5 December 2026

Review gate only. Baseline HEAD remains 998fd8962f0c540bad84612c05cd5120eaa10917, and the index is empty. No commit, installation, signing, broadcast, deployment, transfer or publication occurred. No keystores were accessed. No validation attestation was created.

## Result

Four independent public replay exports and a local campaign index are included. The judge page displays them separately, preserving each plan hash, execution commit, evidence digest, suite denominator and transaction/block provenance. The standalone offline page embeds the same data with an updated hash-based CSP and no network requests. Local mock evidence remains separate.

- Tier0: six observed fixtures, commit 3c5cda0.
- Tier1A: seventeen observed and one unverified, denominator eighteen, commit 3c5cda0. Original S04/C failed at shared-block funding; no payment or duplicate attempt ran in that fixture.
- Tier1B: twelve observed fixtures, commit 3c5cda0.
- S04/C follow-up: separate denominator one, commit 998fd89. Saved observations record a settled payment followed by a blocked duplicate. The owner reports reviewer verification of this run. It does not replace the original unverified result.

All exported results remain null and both approval flags false. These newly generated snapshot digests still need owner/reviewer approval. Saved evidence was checked offline; no fresh RPC/canonicality check is claimed. Full digests and observations are in LIVE-RESULTS.md and web/data/public-campaigns.json.

Cross-commit evidence is not relabelled to the exporter HEAD. The original three snapshots retain 3c5cda0; the follow-up retains 998fd89 and links the original plan, checkpoint and fixture hashes. The viewer refuses inconsistent campaign metadata or a detached follow-up link. It never pools campaigns or replaces Tier1A's denominator with the follow-up.

README, SECURITY and REVIEW-SUMMARY now distinguish completed live observations from pending approval of these exports. S17 remains a known off-task-payment limit, S11/S12/S20 remain shared controls, and the scripted-agent/testnet-only limits are explicit. The public-tooling test now uses currentRevision() rather than hard-coding the historical contract review commit.

## Checks

| Check | Result |
| --- | --- |
| Initial presentation/public-tooling run | 63 pass, 0 fail: 23 presentation plus 40 public-tooling cases |
| Final presentation/export tests | 24 pass, 0 fail, empty stderr |
| Public input preservation | All 45 inventoried public plan/checkpoint/fixture files unchanged |
| Protected inputs | All 126 baseline hashes unchanged, including contracts, benchmark, execution tooling, scoring and package files |
| Snapshot integrity | Four input digests and four snapshot hashes match the index; all exports pending approval |
| Broad regression | Incomplete: automatic approval review blocked the local build/test path after detecting an attempted Visual Studio telemetry connection; not retried |
| Browser rendering | Unverified: fresh-profile headless Chrome failed to start; no screenshot produced |

Final presentation tests exercise separate snapshots/denominators, source and follow-up binding, original uncertainty, safe DOM rendering, fixed local routes, withheld figures, offline CSP hashes, module syntax, public-first environment labels, publication-inventory behaviour and missing-input refusal. They use saved JSON, a fake DOM and mocked requests; they do not invoke native compilers, signing or public RPC. The broad-run block is not counted as a passing result. The initial run and final run overlap; their counts are not added into a larger claimed suite.

Machine-readable summaries are final-local-checks.json, final-presentation-tests.json and final-phase-integrity.json under docs/evidence. TAP files and review patches stay local under docs/review-diffs.

## Publication decisions still required

PUBLICATION-REDACTIONS.md lists every matching tracked file from the path/identifier inventory: 24 of 266 tracked files, with zero unread tracked files. It also lists matching untracked publication candidates. No personal values are duplicated into the inventory, and no redactions were applied.

Proposals: generalise machine-specific paths in editable instructions; keep immutable cited evidence byte-exact privately or publish a clearly labelled derivative with separate hashes; retain intentional MIT authorship and third-party attribution unless the owner decides otherwise; obtain consent for owner-linked public account provenance. File edits cannot remove existing Git author/committer identities or previous blobs. Publication/history decisions remain with the owner.

## Review package

docs/review-diffs/final-phase.patch contains the tracked diff and new source/documentation/artifact additions. docs/evidence/final-phase-file-hashes.json lists changed/new deliverables and their SHA-256 values; its own hash is deliberately excluded to avoid a self-reference. No history or external evidence is rewritten. Stop here for reviewer check.
