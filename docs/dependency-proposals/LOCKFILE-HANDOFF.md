# Metadata-only viem lockfile proposal

The 27 November scratch resolution attempt failed `ENOTFOUND registry.npmjs.org`. No complete new lockfile exists. No packages or lifecycle scripts ran; the actual toolchain manifest and lockfile are unchanged. See `lock-resolution-attempt-20261127.json` for the recorded attempt.

`tools/review/propose-signer-lock.mjs` is supplied for source review. Its default preparation mode copies the two actual manifests into a fresh OS temporary directory and adds exactly viem 2.58.6 to that scratch manifest. It never installs packages.

After reading the script, the owner can use a normal PowerShell with working registry DNS:

```powershell
node 'C:\Users\<user>\Documents\Codex\2026-11-26\new-chat-2\tools\review\propose-signer-lock.mjs' --resolve-metadata-only
```

This is metadata resolution only, not installation approval. It runs npm with `--package-lock-only --ignore-scripts --no-audit --no-fund`, zero retries, bounded timeout, a scratch cache, empty npmrc files and a filtered environment. It refuses any node_modules directory, verifies the real manifests did not change, and requires exact viem version, registry URLs and integrity entries. On success it writes proposal copies and a full lockfile diff into `docs/dependency-proposals/viem-2.58.6-resolved/`, refusing an existing destination. On failure it prints only a bounded status, not raw provider/configuration payloads.

Only `--prepare-only` was tested here; the helper's network-resolution branch was not run. The earlier equivalent scratch npm attempt is the recorded DNS failure. A resolved lockfile and hasInstallScript flags are still not a complete lifecycle/source audit. Send the full proposed lock and diff to the reviewer before requesting separate package/lockfile and install approvals. Do not run npm install/ci to install packages yet.
