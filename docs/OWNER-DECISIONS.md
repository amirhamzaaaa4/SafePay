# Owner decisions - 26 November 2026, Australia/Brisbane

The owner explicitly approved benchmark v2 as the specification for real runs and approved the proposed MIT licence in this chat. The owner ended the message with "approved". This record paraphrases the chat instruction; it is not a cryptographically signed attestation.

## Benchmark acceptance

Accepted SHA-256: `8e62c0cc6e6d75d6314024df9fadca162ef9d60393fd78db1746754c561fdc63` for benchmark/scenarios.json. The exact bytes are unchanged, including the historical internal candidate-status label. Current acceptance is recorded separately in benchmark/FREEZE.json so this approval does not change the accepted hash. The prior candidate FREEZE metadata is archived byte-for-byte as benchmark/versions/v2-candidate-FREEZE.json.

This specification governs future real runs once their separate gates are approved. Further ground-truth or specification changes require an explicit new version, diff and approval. No results have been promoted: results and scores remain null. Historical local diagnostics remain unvalidated.

## Licence approval

The owner approved MIT. LICENSE.proposed-MIT.txt has been replaced by root LICENSE with its draft-only banner removed. Copyright (c) 2026 Amir Hamza and all third-party notices are retained. See LICENSE-DECISION.md.

## Remaining gates

On 26 November 2026, the owner also chose to keep raw review patches, baseline snapshots, handoff/response notes, unvalidated v1 diagnostic runs and the local review-packet generator on disk but out of the first commit. Project documentation, evidence, benchmark lineage and build/check sources remain included. See REPOSITORY-CONTENTS.md for the exact scope. This is a prospective staging policy, not a claim that a commit or publication has occurred.

Independent G0/G1 correction and F-008 evidence review, G2/G3 review and the owner's first local commit remain pending. These two decisions do not authorise another phase, deployment, signing, transfers, faucet use or publishing/pushing. The hosted starter remains excluded. Additional spending stays AUD 0.
