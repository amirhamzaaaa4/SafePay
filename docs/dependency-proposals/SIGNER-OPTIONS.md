# Signer options — proposal only, no installation authorised

27 November 2026, Brisbane. The owner explicitly chose Option A: review one pinned-library proposal only, with the package and full lockfile approved separately. Option B is retained below for comparison. No dependency has been approved for execution, installed or added to the actual toolchain manifests.

## Option A: review one pinned library

The single candidate is **viem 2.58.6**, from the npm package `viem`, MIT licensed. Pin exactly `2.58.6`, with no caret, tilde, Git URL or floating tag. Its transaction parsing and `recoverTransactionAddress` API can replace the external recovery placeholder and independently bind a serialized legacy transaction to the expected signer. This is a proposal, not a claim that the library or a wallet bridge has been audited or integrated. Owner-held wallet/keystore handling remains outside this repo. Never pass passwords or keys through the runner.

Primary sources inspected:

- https://www.npmjs.com/package/viem?activeTab=versions
- https://github.com/wevm/viem/blob/viem%402.58.6/src/package.json
- https://viem.sh/docs/utilities/recoverTransactionAddress

`viem-2.58.6-source.json` preserves the upstream package source manifest and its Git blob ID. That source manifest has **no lifecycle scripts**. The private monorepo root does have preinstall/postinstall/prepare scripts; do not install the Git repository. Published tarball equivalence and all transitive lifecycle scripts are **unverified**, because registry DNS returned ENOTFOUND here. The source manifest alone does not establish tarball integrity.

Direct dependencies declared upstream are pinned to @noble/curves 1.9.1, @noble/hashes 1.8.0, @scure/bip32 1.7.0, @scure/bip39 1.6.0, abitype 1.2.3, isows 1.0.7, ox 0.14.67 and ws 8.21.0. Optional peer dependencies also exist. A complete transitive dependency review is still required.

`viem-2.58.6-manifest-proposal.diff` shows the proposed top-level manifest edit only. **A complete integrity-resolved lockfile diff could not be obtained.** The real `tools/toolchain/package-lock.json` is unchanged. No resolved URLs, integrity values or transitive lock entries have been invented. This option is blocked for approval/installation until registry metadata is available and the full proposed lockfile diff, artifact hashes and dependency lifecycle report have been independently reviewed. A later metadata-only npm attempt ran in an external scratch folder with --package-lock-only, --ignore-scripts, --no-audit and --no-fund; it failed ENOTFOUND. No packages were installed. See lock-resolution-attempt-20261127.json. The original source-manifest proposal itself did not run a package manager.

After that review and explicit owner approval, installation would require the approved lockfile, exact pin and `--ignore-scripts --no-audit --no-fund`, with the cache under the approved SafePay workspace. No installation is authorised now.

## Option B: preflight and verification only

Keep the present dependencies unchanged. Use the offline constructor/build plans and, only after separate owner approval, the read-only verifier and node response-shape probe. Leave signing/broadcast entry points disconnected. The owner would later need a separately reviewed wallet workflow. This option does not make public benchmark execution ready.

## Decision gate

The reviewer must review the complete dependency packet for Option A, and the owner must explicitly approve any install and wallet integration. Neither an option choice nor review approval authorises signing, deployment, transfers or publication. Current runtime flags remain disabled by default.
