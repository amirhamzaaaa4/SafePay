# Owner staging handoff - stop before committing

The owner accepted exact benchmark v2 and root MIT LICENSE, and chose the repository split in REPOSITORY-CONTENTS.md. F-010 remains open until the first owner commit. The implementation session cannot write the Git index; it has not staged or committed anything. No push or publication is authorised.

## Back up the local working material

Run from ordinary PowerShell. The backup is outside the repo in a persistent sibling directory and verifies each copied file. It refuses an existing destination; investigate an existing backup rather than overwriting it. Stop on any error.

```powershell
Set-Location -LiteralPath 'C:\Users\<user>\Documents\Codex\2026-11-26\new-chat-2' -ErrorAction Stop
node tools/backup-local-review.mjs
if ($LASTEXITCODE -ne 0) { throw 'Backup incomplete; stop before staging.' }
```

## Preview, stage and inspect

This block has no commit command. Explicit exclusions preserve the raw review files on disk. Do not replace it with a broad git add command.

```powershell
node tools/check-repository-contents.mjs
if ($LASTEXITCODE -ne 0) { throw 'Content preview requires review; stop.' }
node tools/secret-scan.mjs
if ($LASTEXITCODE -ne 0) { throw 'Secret scan failed; do not stage.' }
git add -- .gitattributes .gitignore NOTICE.md README.md SECURITY.md LICENSE benchmark contracts docs runner tools web ':(top,exclude)docs/review-diffs' ':(top,exclude)docs/review-baseline' ':(top,exclude)docs/REVIEW-HANDOFF.md' ':(top,exclude)docs/REVIEW-RESPONSE.md' ':(top,exclude)docs/REVIEW-G2-G3.md' ':(top,exclude)benchmark/runs/v1-local-unreviewed' ':(top,exclude)tools/build-review-packet.py'
if ($LASTEXITCODE -ne 0) { throw 'Staging failed; stop.' }
node tools/check-repository-contents.mjs --staged
if ($LASTEXITCODE -ne 0) { throw 'Staged files violate the agreed split; stop.' }
node tools/secret-scan.mjs
if ($LASTEXITCODE -ne 0) { throw 'Staged secret scan failed; stop.' }
git add -- docs/evidence/secret-scan.json
if ($LASTEXITCODE -ne 0) { throw 'Cannot stage updated scan report; stop.' }
node tools/secret-scan.mjs --check-only
if ($LASTEXITCODE -ne 0) { throw 'Final staged scan failed; stop.' }
git diff --cached --name-status
if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect staged paths; stop.' }
git diff --cached --stat
if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect staged summary; stop.' }
git var GIT_AUTHOR_IDENT
if ($LASTEXITCODE -ne 0) { throw 'Cannot confirm author identity; stop.' }
```

STOP. Inspect the staged list, scan output and author identity, then send the staged list to the reviewer. Wait for that re-verification before committing. No .env files, keys, tool binaries, node_modules, outputs or excluded review files should appear. No commit command is supplied in this handoff.

The staged scan report is refreshed before the final read-only check. The scanner is pattern-based triage, not proof of absence of secrets. It inspects actual index/history plus prospective working files and prints no secret values. It still scans local review working files: excluding them from Git does not hide them from the local scan.

The pre-commit inventory is historical; staging scans may change the current scan-report hash. Preserve it rather than pretending it was produced after the commit. Once a commit exists, verify the committed Git blobs against reviewed source hashes and create a separate revision-binding record. A file inside a commit cannot contain that same commit's final SHA. Earlier observations remain unbound to a later commit; validated benchmarks must use committed sources after their separate gates.
