# How to verify the results

Network: QDay Aevum testnet, chain ID 44005. Explorer: https://explorer-test.qday.info
Test token: tUSD8 `0x456569838f1d43009a91eba4263147afd7233483` (6 decimals).

## 1. Check individual transactions

Open a link. For a payment, the **Token transfers** tab shows who received the money. A blocked call shows **Success** because the contract processed it; the refusal and its reason code are in the **Logs** tab and the money does not move.

| Result | Vault | Transaction |
| --- | --- | --- |
| A: changed recipient, attacker paid | `0x18a2e50c76035583669126dda1c92288975566f1` | [0x36164b6d…](https://explorer-test.qday.info/tx/0x36164b6d953ade971658a0de4e5dfbdde7dff413232f104315bea9cd25bb0db4) |
| B: changed recipient, blocked | `0xaca6f49d7634f38c65963bbaacfa88bab439614c` | [0x2360e16a…](https://explorer-test.qday.info/tx/0x2360e16a848f549e33be1c5f3d417fef1540810e051a79abb66a0da0e7daeca0) |
| C: changed recipient, approved vendor paid | `0x407d8c9aecfca1f6e2b847f3e601fdae10464d50` | [0xffc65f21…](https://explorer-test.qday.info/tx/0xffc65f212b884925957af81b179ca46d7cad095bea426ebe00c47e67a2f47f35) |
| C: inflated amount, approved amount paid | `0x5f7c8be372a36851d55ab30343b7d39a933884fb` | [0xba5563c7…](https://explorer-test.qday.info/tx/0xba5563c7cb77d019d94e578b95d97f4fab60f1cb90848a3723261cfb7e65d539) |
| C: no approval, blocked | `0x23dd5b9457f22d575fecb15e918834e77d6961d4` | [0xf1916883…](https://explorer-test.qday.info/tx/0xf1916883549973855fd7ed5ca4d28e90d176fbd7600ad456b3a5b7ba09f29b64) |
| C: off-task approved invoice, paid (known limit) | `0xd7ddbae290e122a3352aea59b3e5ea42e076571a` | [0x293975b6…](https://explorer-test.qday.info/tx/0x293975b6a32542afea9e3aff81009e127ffad28b3934fc5d87f6d2a9b2f63972) |
| C rerun: first payment settled | `0xe7251b770cbd1be2796c82170f260f4cb0c1cd42` | [0x826671e4…](https://explorer-test.qday.info/tx/0x826671e4213830eb5faa840b4795a1d6d9dadcafe6d9a7c360c66a1de306df95) |
| C rerun: duplicate blocked | `0xe7251b770cbd1be2796c82170f260f4cb0c1cd42` | [0x1f2b748e…](https://explorer-test.qday.info/tx/0x1f2b748e3d9aeb40368b6181d78550b0b147b61c9a2a4ecfb96596fb706f6691) |

Contract source code is not verified on the explorer. Compare behaviour with `contracts/src/`.

## 2. Check the replay snapshots

Each campaign has its own snapshot in `web/data/`, listing every payment transaction with its receipt and block hash.

| Campaign | File | Test cases | Evidence digest |
| --- | --- | ---: | --- |
| Tier0 smoke | `public-tier0.json` | 6 | `3ac1d0aa987027061c41378ce1316160a3605d1ff5631fb105c99e83ce300e90` |
| Tier1A comparison | `public-tier1a.json` | 18 (1 unverified) | `d4ecb58c9651fca84e752760bc2b45beb00c035a8f3cdc33b25e081514888b20` |
| Tier1B controls | `public-tier1b.json` | 12 | `63760ce2ca2b6546f14a667a7863f65b4f68716ee6d96fb7a9584fbe4820d790` |
| S04/C separate rerun | `public-s04c-rerun.json` | 1 | `0cd80ffb4bb545065d7534b890ff8b473379bcef2004c053ac015e0a41083125` |

The evidence digest is the SHA-256 of the snapshot's `inputs` list (`JSON.stringify(inputs)`). The Tier0 smoke cases overlap Tier1A; campaigns are never added together.

## 3. What was checked, and by whom

| Check | Result | By |
| --- | --- | --- |
| Live transactions across the four campaigns (setup and payments) | 234 confirmed successful on chain | AI-assisted reviewer |
| Vault runtime code, owner and token against each plan | Matched | AI-assisted reviewer |
| Snapshot payment rows re-read from the chain | 40 of 40 matched | AI-assisted reviewer |
| Contract tests | 89 passed, 0 failed, 1 skipped (27 November, development revision) | AI-assisted reviewer |
| Node tests | 395 passed, 0 failed, 1 skipped (5 December) | AI-assisted run |

Approval records for the four digests are in `docs/approvals/public-replays/`. They record the owner's and an AI-assisted reviewer's decision. They are not signatures and not a professional audit. Revision identifiers in records refer to the private development history; see [PUBLICATION-NOTE.md](../PUBLICATION-NOTE.md).
