# Repository contents - owner-approved split

On 26 November 2026 Brisbane, the owner chose to keep raw review working material on disk and out of the first commit. The canonical prospective path list is tools/repository-content-policy.json. Exclusion uses explicit Git pathspecs: no reviewed source, .gitignore or .git/info/exclude is changed for exclusion. Using a later broad `git add .` would override this intended split, so use the documented command and staged checker every time.

## Local working material, excluded from the planned commit

- `docs/review-diffs`
- `docs/review-baseline`
- `docs/REVIEW-HANDOFF.md`
- `docs/REVIEW-RESPONSE.md`
- `docs/REVIEW-G2-G3.md`
- `benchmark/runs/v1-local-unreviewed`
- `tools/build-review-packet.py`

The packet generator is a local review-maintenance utility. Public build/test/probe/replay commands do not depend on it or on the other excluded paths. These paths are listed here as exclusions, not as public links or required files.

## Included

Project source and build/check tools; test/probe/fork/scan evidence; benchmark version archives, accepted freeze and changelog; owner decisions, token trust assumptions, MIT decision, security record and other project documentation. REVIEW-SUMMARY.md preserves concise findings and review limits. Outputs are regenerated locally by the benchmark harness rather than included through the staging command.

The public pre-commit hash inventory includes only files in this prospective split, apart from its own self-hash. It embeds the original historical review inventory and its digest rather than pointing at an unavailable local file. A preserved full inventory remains in local working material. This split does not claim independent review has passed, or make unvalidated historical results official.

## Checks and backup

`node tools/check-repository-contents.mjs` previews the plan without staging. `node tools/check-repository-contents.mjs --staged` validates the actual index and fails on excluded paths or an empty index. Use secret-scan separately; path checks are not secret detection. Saved preview evidence is docs/evidence/repository-contents-check.json.

The implementation session verified a temporary outside-repo backup of 62 pre-change files; temporary storage may be cleared. Sandbox restrictions blocked creating the proposed permanent outside-repo directory. Before staging, run `node tools/backup-local-review.mjs` in your ordinary PowerShell. It copies the current excluded material and review inventory into the sibling directory SafePay-review-backup-20261126, verifies every SHA-256, and refuses to overwrite an existing directory. No original is removed. This persistent copy is on the same computer; it does not protect against device loss. A separate-device copy remains the owner's choice.

No staging, commit, deletion, rewrite or publication has occurred. See OWNER-COMMIT.md for the staging-only handoff.
