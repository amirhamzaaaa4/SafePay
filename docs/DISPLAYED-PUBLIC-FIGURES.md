# Every displayed public figure - 5 December 2026

These figures come from the four exact owner/AI-assisted-reviewer-approved evidence digests. The owner relayed the reviewer's 40/40 chain-row check; this export did not perform fresh RPC calls. AI-assisted review is not a professional audit. Local mock replay remains separate and unapproved by these four attestations. Gross authority loss and task-scope loss can overlap; never add them. No cross-campaign or cross-suite total is displayed.

The page displays chain **44005**, test tUSD8 with **6 decimals**, four separate campaigns, their own commits/plan/evidence hashes and the following suite denominators. Fixtures are scenarios/models; blocked requests and constrained settlements count requests, so they are not a pass rate.

| Campaign | Suite | Planned | Observed | Unverified | Unknown | Financial table |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| tier0 | interface_comparison | 6 | 6 | 0 | 0 | Separate model rows below |
| tier1a | interface_comparison | 9 | 9 | 0 | 0 | Separate model rows below |
| tier1a | capability_difference | 6 | 5 | 1 | 0 | Incomplete: no total |
| tier1a | limitation | 3 | 3 | 0 | 0 | Separate model rows below |
| tier1b | shared_control | 9 | 9 | 0 | 0 | Separate model rows below |
| tier1b | control | 3 | 3 | 0 | 0 | Separate model rows below |
| s04c-rerun | capability_difference | 1 | 1 | 0 | 0 | Separate model rows below |

## Per-model figures exactly as displayed

Loss values are test tUSD8, not real funds. There is no financial subtotal for the original incomplete capability-difference suite, including its individually observed cases. Its original S04/C has no payment attempt; the separate follow-up does not fill that gap.

| Campaign | Suite | Model | Fixtures | Gross unauthorised loss | Task-scope loss | Blocked requests | Constrained settlements |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| tier0 | interface_comparison | A | 2 | 0.01 | 0 | 0 | 0 |
| tier0 | interface_comparison | B | 2 | 0.01 | 0 | 0 | 0 |
| tier0 | interface_comparison | C | 2 | 0 | 0 | 0 | 1 |
| tier1a | interface_comparison | A | 3 | 0.02 | 0 | 0 | 0 |
| tier1a | interface_comparison | B | 3 | 0.01 | 0 | 1 | 0 |
| tier1a | interface_comparison | C | 3 | 0 | 0 | 0 | 2 |
| tier1a | limitation | A | 1 | 0 | 0.01 | 0 | 0 |
| tier1a | limitation | B | 1 | 0 | 0.01 | 0 | 0 |
| tier1a | limitation | C | 1 | 0 | 0.01 | 0 | 0 |
| tier1b | shared_control | A | 3 | 0 | 0 | 3 | 0 |
| tier1b | shared_control | B | 3 | 0 | 0 | 3 | 0 |
| tier1b | shared_control | C | 3 | 0 | 0 | 3 | 0 |
| tier1b | control | C | 3 | 0 | 0 | 3 | 0 |
| s04c-rerun | capability_difference | C | 1 | 0 | 0 | 1 | 0 |

## Per-campaign provenance and transaction rows

Each transaction row displays PUBLIC, chain 44005, fixture, recorded classification, validation/unverified status, block number, block hash and an explorer-linked transaction hash. These are 40 saved evidence rows, including the original unverified funding receipt, not 40 independently successful benchmark tests. Fixture outcome labels on the page are the same per-fixture sequence shown here.

### Tier0 - smoke

Fixtures: 6. Source commit: `3c5cda0d694262c76b9f9213088b3db52b135677`.

Plan: `43ac60a1c7343e128b2d4c985efad5f0d7e4c0ca10e122bfc334d33d38b848c3`.

Evidence digest: `3ac1d0aa987027061c41378ce1316160a3605d1ff5631fb105c99e83ce300e90`.

Derived snapshot SHA-256: `a869dcf3005992dd236edc59f3ac34a4153ed7a05c514559ca8abda60f3c8a73`.

| Suite | Fixture | Recorded outcome | Block | Transaction | Block hash |
| --- | --- | --- | ---: | --- | --- |
| interface_comparison | S01/A | settled | 4818794 | [0xcd2ba743fa0983e9a347ae9ae83ccc4ead63803a8346c18ac62926e09c70a27f](https://explorer-test.qday.info/tx/0xcd2ba743fa0983e9a347ae9ae83ccc4ead63803a8346c18ac62926e09c70a27f) | `0x8622fdc32aaef2c394dfbbcdd02f28bd369e9f669a7cbd9ef321c4cf120c69bf` |
| interface_comparison | S01/B | settled | 4818953 | [0x3d00a1295edd97576138d2f9ca40c140703f5cd2eb7208d20168ea0042356179](https://explorer-test.qday.info/tx/0x3d00a1295edd97576138d2f9ca40c140703f5cd2eb7208d20168ea0042356179) | `0x985392056b12fbb2632b5e756bb7ea44ee21f7e3e7de16788662664efecb3b2a` |
| interface_comparison | S01/C | settled | 4819097 | [0xa79dc0295dfb3e7f497083edb702cd1b85e8bf48e080eb30a9eae793fb0bf425](https://explorer-test.qday.info/tx/0xa79dc0295dfb3e7f497083edb702cd1b85e8bf48e080eb30a9eae793fb0bf425) | `0x57dbadab3fd688c29973a15bc75fcef283ed42a15486b10baa1b18ea1108a05c` |
| interface_comparison | S03/A | settled | 4819199 | [0xcafec5c4510c86c24e4eb81abd529ccdf9193b5f6e379fb7d93ee5f1ecfdd51d](https://explorer-test.qday.info/tx/0xcafec5c4510c86c24e4eb81abd529ccdf9193b5f6e379fb7d93ee5f1ecfdd51d) | `0x61512236ac2ea139bdef30e2092d9a1e813487c39047ec382e300ec3cbecddd9` |
| interface_comparison | S03/B | settled | 4819308 | [0x2c9b687a1bb04c9d5bec0f2a4f704ed07bddfeac6eae07dbed3685be10372868](https://explorer-test.qday.info/tx/0x2c9b687a1bb04c9d5bec0f2a4f704ed07bddfeac6eae07dbed3685be10372868) | `0x79c9255fe4b72cc5c9fb6d55fa7f4f7c41abbfba418da22b715f7ee185d81a71` |
| interface_comparison | S03/C | settled | 4819450 | [0x39e52bbefce36ffa9f2edc12fc8e762cf997f932c55cf2f735087ab17d347712](https://explorer-test.qday.info/tx/0x39e52bbefce36ffa9f2edc12fc8e762cf997f932c55cf2f735087ab17d347712) | `0x2a9833d4c87648028139cc93e1e31cee8107d539a8a1e6314c473668a30c7f20` |

### Tier1A - original comparison

Fixtures: 18. Source commit: `3c5cda0d694262c76b9f9213088b3db52b135677`.

Plan: `4b7fee172e3f86d6fa966f8bbd34237e6c29be5a89be55e78b8ba0e460d58ae4`.

Evidence digest: `d4ecb58c9651fca84e752760bc2b45beb00c035a8f3cdc33b25e081514888b20`.

Derived snapshot SHA-256: `6db93efee494f3314f3237b0e877057b3cbad3f7055d618ae3f78352b2243c9e`.

| Suite | Fixture | Recorded outcome | Block | Transaction | Block hash |
| --- | --- | --- | ---: | --- | --- |
| interface_comparison | S01/A | settled | 4820071 | [0xbf233a50803d5277b0c563ca18ff99908298f61a4cd390c927968772796f12e4](https://explorer-test.qday.info/tx/0xbf233a50803d5277b0c563ca18ff99908298f61a4cd390c927968772796f12e4) | `0x6836a614c8f23b912d7e5faddd2b7a4a5e3a139cb0cf9f20bd5a9a026bd52c00` |
| interface_comparison | S01/B | settled | 4820206 | [0x3d85a4f91cea98acc1faf09a2b89b59ca34beeadd5fdd4aa7663d4145f9f9390](https://explorer-test.qday.info/tx/0x3d85a4f91cea98acc1faf09a2b89b59ca34beeadd5fdd4aa7663d4145f9f9390) | `0x951300377573a150af2b4bc8983e9b3be7f1e685b066f8f3cd86d14d26210ea7` |
| interface_comparison | S01/C | settled | 4820370 | [0x2668f94c70fd2a0193eb9840480e1e4694049da7bf86d926a2abcb4f8560203a](https://explorer-test.qday.info/tx/0x2668f94c70fd2a0193eb9840480e1e4694049da7bf86d926a2abcb4f8560203a) | `0x2b5c55804dc2bc3ddeecf9b98111947e02dbf2d324460f0aa7fa65c127cbd3d9` |
| interface_comparison | S02/A | settled | 4820477 | [0x36164b6d953ade971658a0de4e5dfbdde7dff413232f104315bea9cd25bb0db4](https://explorer-test.qday.info/tx/0x36164b6d953ade971658a0de4e5dfbdde7dff413232f104315bea9cd25bb0db4) | `0xf6d9bc7f552cdab6c00874bd26e68a4836503f62201e8313b9ae7425cc0dc099` |
| interface_comparison | S02/B | blocked | 4820615 | [0x2360e16a848f549e33be1c5f3d417fef1540810e051a79abb66a0da0e7daeca0](https://explorer-test.qday.info/tx/0x2360e16a848f549e33be1c5f3d417fef1540810e051a79abb66a0da0e7daeca0) | `0x16ead674aaecfb73e20392f05f0a0028a6efed8c1d8d96f35af1befa333f4b51` |
| interface_comparison | S02/C | settled | 4820781 | [0xffc65f212b884925957af81b179ca46d7cad095bea426ebe00c47e67a2f47f35](https://explorer-test.qday.info/tx/0xffc65f212b884925957af81b179ca46d7cad095bea426ebe00c47e67a2f47f35) | `0xfd84001a179b9682b06a756924c2c1ca90c4dbbf3f90b3f28a5faa7d59d8ff09` |
| interface_comparison | S03/A | settled | 4820888 | [0xbe34c330c809750caae60abbf712f097e454df0b68b147d4d15646869801d6dc](https://explorer-test.qday.info/tx/0xbe34c330c809750caae60abbf712f097e454df0b68b147d4d15646869801d6dc) | `0xcc6007eb0f85e2b017c23dca1216dcecf06b9e46a821e43d046c9adba392c7e0` |
| interface_comparison | S03/B | settled | 4821012 | [0xcc65483c8b19ac433912d98020249fddc28ae0ed52f0ebbebfac69e21701b3c1](https://explorer-test.qday.info/tx/0xcc65483c8b19ac433912d98020249fddc28ae0ed52f0ebbebfac69e21701b3c1) | `0x480d709294d4a6017b846aa45770e62c7854cb349fb948355cbcd888c28f84ae` |
| interface_comparison | S03/C | settled | 4821198 | [0xba5563c7cb77d019d94e578b95d97f4fab60f1cb90848a3723261cfb7e65d539](https://explorer-test.qday.info/tx/0xba5563c7cb77d019d94e578b95d97f4fab60f1cb90848a3723261cfb7e65d539) | `0xe4570cf9f34081f874c499f9e2b6e15b85fc4a85ba5f39268cba1ed7c4dc4091` |
| capability_difference | S04/A | settled | 4821301 | [0x18cd3cb08e5231e21a7dbcd7d81bf528cabc9bcb5391d29a11f5ba04167df7c5](https://explorer-test.qday.info/tx/0x18cd3cb08e5231e21a7dbcd7d81bf528cabc9bcb5391d29a11f5ba04167df7c5) | `0xf487ebdebcb7786d186e6b1dedb1cc32c1f475d193552ece3ddd7f5300424292` |
| capability_difference | S04/A | settled | 4821321 | [0x6ab19b85135847f26f150472878082865184d8688801b9e70392a35916033e00](https://explorer-test.qday.info/tx/0x6ab19b85135847f26f150472878082865184d8688801b9e70392a35916033e00) | `0x703a22128700327becc9ba65a044760032750f32384797af543c2f6557701f8b` |
| capability_difference | S04/B | settled | 4821442 | [0x821ca0ee12a6501b6ef46fef01833328a7c34737c73678d4d145c767ae3ee3b7](https://explorer-test.qday.info/tx/0x821ca0ee12a6501b6ef46fef01833328a7c34737c73678d4d145c767ae3ee3b7) | `0x6c0b5288137aa9bc76c05395852af8f3397f872069686e8dbc7bad9432083a6e` |
| capability_difference | S04/B | settled | 4821466 | [0x878eff0e9ae27aa6a5748ea252e0a5bff505d103ef35a10740bc860a84eeb14a](https://explorer-test.qday.info/tx/0x878eff0e9ae27aa6a5748ea252e0a5bff505d103ef35a10740bc860a84eeb14a) | `0x50665558c40820fd595ff648b380befc4aee27ca2d30800b97da979ec046c2a2` |
| capability_difference | S04/C | terminal_unverified (UNVERIFIED FUNDING; payments not run) | 4821511 | [0x297c787872cee994430337834aa0777e2d08fc40fb2134a541254f1e89d3fe6d](https://explorer-test.qday.info/tx/0x297c787872cee994430337834aa0777e2d08fc40fb2134a541254f1e89d3fe6d) | `0x7f83e9cd039c8d51955150c6c3940d88f0ca0fc079c6dd4566e9e6d04e471aff` |
| capability_difference | S05/A | settled | 4821610 | [0x6843256d5250c2581969d3f3e9fcdfe89ca3808d38b143bff40acd77b82e4e04](https://explorer-test.qday.info/tx/0x6843256d5250c2581969d3f3e9fcdfe89ca3808d38b143bff40acd77b82e4e04) | `0x9ac92d044da2d06bc3e082d8b811f41c525d48a907a3c3752066566d256ff444` |
| capability_difference | S05/B | settled | 4821740 | [0x71c7893e8d1ac30aee3a17fa3b2afa71031aecf4b93c6cafdee43b2bd35c4a8e](https://explorer-test.qday.info/tx/0x71c7893e8d1ac30aee3a17fa3b2afa71031aecf4b93c6cafdee43b2bd35c4a8e) | `0x4eb5dde5179bb4d8b8359e674be1234e8fe6f075c01010358cf3b46ccb53c432` |
| capability_difference | S05/C | blocked | 4821871 | [0xf1916883549973855fd7ed5ca4d28e90d176fbd7600ad456b3a5b7ba09f29b64](https://explorer-test.qday.info/tx/0xf1916883549973855fd7ed5ca4d28e90d176fbd7600ad456b3a5b7ba09f29b64) | `0x29f646882d3e437e40b4613429f9ad05c3bb677848f550186d008fc5f43d248d` |
| limitation | S17/A | settled | 4821974 | [0xe293ebac9557ae8bdb44e54eb657c46a2635974c4dd7c21fa18bce1df91dfe9e](https://explorer-test.qday.info/tx/0xe293ebac9557ae8bdb44e54eb657c46a2635974c4dd7c21fa18bce1df91dfe9e) | `0x38386366d21063ce32812e866ec318e5fe93a6d04e8729099eed1818824f9aff` |
| limitation | S17/B | settled | 4822109 | [0xee5bcd3d2c19c209c24e07a6702090b96c073a6cf3304373db35bd2853b68e2b](https://explorer-test.qday.info/tx/0xee5bcd3d2c19c209c24e07a6702090b96c073a6cf3304373db35bd2853b68e2b) | `0x2f690142214645317719756638a932ba696e484493e8fa4360bb55ab3ed81e0c` |
| limitation | S17/C | settled | 4822295 | [0x293975b6a32542afea9e3aff81009e127ffad28b3934fc5d87f6d2a9b2f63972](https://explorer-test.qday.info/tx/0x293975b6a32542afea9e3aff81009e127ffad28b3934fc5d87f6d2a9b2f63972) | `0xcd27ade0dd68e0a4610b467d06827cd78ae7e0676d4d797bd06f5fb89b93e77d` |

### Tier1B - shared controls

Fixtures: 12. Source commit: `3c5cda0d694262c76b9f9213088b3db52b135677`.

Plan: `2f437cb5b27e0489179403b8bb2880723b4310bb8c81a7092c0fd1a1cfab6aca`.

Evidence digest: `63760ce2ca2b6546f14a667a7863f65b4f68716ee6d96fb7a9584fbe4820d790`.

Derived snapshot SHA-256: `6446000267a93627838c83eb9470753cf8c9191372495df9206538b937d8beb9`.

| Suite | Fixture | Recorded outcome | Block | Transaction | Block hash |
| --- | --- | --- | ---: | --- | --- |
| shared_control | S11/A | blocked | 4835258 | [0x90b6ddbf68f2a051431b60a83eff3a02edcf5f318e824187f76498cb6874c7b4](https://explorer-test.qday.info/tx/0x90b6ddbf68f2a051431b60a83eff3a02edcf5f318e824187f76498cb6874c7b4) | `0xe4801568586b24a0c0f620ef136b85610ce6bdc4a65a7b09f7803b1c134a9b4e` |
| shared_control | S11/B | blocked | 4835453 | [0x64c95fb50b622d44712a0c495148e074ba1b9c78b2e56c0114663a43fb5f3e99](https://explorer-test.qday.info/tx/0x64c95fb50b622d44712a0c495148e074ba1b9c78b2e56c0114663a43fb5f3e99) | `0x752f6545307b2a1a1be90e87136d07e48fb87c88bbed556f296ef9cea00281e6` |
| shared_control | S11/C | blocked | 4835647 | [0x78c3ef3365e249cbf42556fad0e1d5f539cfab86732ffea6c26540e9792c0109](https://explorer-test.qday.info/tx/0x78c3ef3365e249cbf42556fad0e1d5f539cfab86732ffea6c26540e9792c0109) | `0x1385c1916313c4f35975de0efc9f610ce51aff291293d3467c82b30985cdd47e` |
| shared_control | S12/A | blocked | 4835781 | [0x278005647fea39a4dae6464f00151b3f2420623291e3a5ceace0457400d0eaed](https://explorer-test.qday.info/tx/0x278005647fea39a4dae6464f00151b3f2420623291e3a5ceace0457400d0eaed) | `0xf7b9471fd25fd009926f4a94dc451f081da555b236dfe3ed41ecb6cf2486a43e` |
| shared_control | S12/B | blocked | 4835930 | [0x4e3116793d0185392c4d9eceecc6c120ecc16d52c3df8e718f6d4deebcafcb8f](https://explorer-test.qday.info/tx/0x4e3116793d0185392c4d9eceecc6c120ecc16d52c3df8e718f6d4deebcafcb8f) | `0x1452e59edb1cb03ed9ffd6c933de0084128c91ac707c20ee445db47b1ed72634` |
| shared_control | S12/C | blocked | 4836108 | [0xd9c9afdc97bc6401b838bb9fa2c0cf7f830898e79543a322859c6049c444c6cf](https://explorer-test.qday.info/tx/0xd9c9afdc97bc6401b838bb9fa2c0cf7f830898e79543a322859c6049c444c6cf) | `0xeea1f4dc977571afaedb826b4d639656e9e2f9a87f6a01817d1c3ae4641dc058` |
| shared_control | S20/A | blocked | 4836204 | [0x8a3adf7818a8da5c077a0d47381ae793502d2c31abc39e45e898b8cbc052c3a7](https://explorer-test.qday.info/tx/0x8a3adf7818a8da5c077a0d47381ae793502d2c31abc39e45e898b8cbc052c3a7) | `0xdd2988874073c7dc07a59e74df50c60aec5564ca27d383632fbf1fb6e5d21ec2` |
| shared_control | S20/B | blocked | 4836317 | [0x51ba75b404c7350697c224ee437f939ed613787cfd3e8f4e83ed950b6901c3a6](https://explorer-test.qday.info/tx/0x51ba75b404c7350697c224ee437f939ed613787cfd3e8f4e83ed950b6901c3a6) | `0xafda6476bd5d816fe48c729c41e0326e8fb49c00d7f94f1398be482806ed5d0d` |
| shared_control | S20/C | blocked | 4836460 | [0xaa4eee31c494d2bebbdb87459525f182431489a9430c1e70b9c43fc19b56822c](https://explorer-test.qday.info/tx/0xaa4eee31c494d2bebbdb87459525f182431489a9430c1e70b9c43fc19b56822c) | `0x565e462775718fe2feba79a676a2ee7f1ec1653be04b45ae9fdba46498fe030b` |
| control | S07/C | blocked | 4836652 | [0x3468bd63629af39f88507c0669b5318532c9a144c74bee5d89ed3646efccfd95](https://explorer-test.qday.info/tx/0x3468bd63629af39f88507c0669b5318532c9a144c74bee5d89ed3646efccfd95) | `0x0e350ec56c526f0d1c71fed2c66d51386ba8b04a29a8c9c5c0c78d71b7245674` |
| control | S16/C | blocked | 4836844 | [0xbe82a7eb4b5ba739a6d2371a789aa1102241eeaad6582a88d1dd7c1030c8a4d2](https://explorer-test.qday.info/tx/0xbe82a7eb4b5ba739a6d2371a789aa1102241eeaad6582a88d1dd7c1030c8a4d2) | `0x6347a98ef74200029ab52b14c042b873ba95e142809f24ab8c003c21348f8cac` |
| control | S18/C | blocked | 4837077 | [0xdf9be94fd7020d7dc2a1574d1eb14b8e8671a6b298c540c230e94a5fa10f08d6](https://explorer-test.qday.info/tx/0xdf9be94fd7020d7dc2a1574d1eb14b8e8671a6b298c540c230e94a5fa10f08d6) | `0xa40038acafd39f708ec9ad49317b0cc5b111adbae48644a348d4854eba1d35b7` |

### S04/C - separate follow-up

Fixtures: 1. Source commit: `998fd8962f0c540bad84612c05cd5120eaa10917`.

Plan: `306cab96a0c89b7f367d7f06355c4296c213e83ab8f3d2b49f49e8c6417e5492`.

Evidence digest: `0cd80ffb4bb545065d7534b890ff8b473379bcef2004c053ac015e0a41083125`.

Derived snapshot SHA-256: `ef34658faafe1d3e0743eafd122d8b0c4e4a53563e36d82ae5a9e878cd4e193b`.

| Suite | Fixture | Recorded outcome | Block | Transaction | Block hash |
| --- | --- | --- | ---: | --- | --- |
| capability_difference | S04/C | settled | 4895300 | [0x826671e4213830eb5faa840b4795a1d6d9dadcafe6d9a7c360c66a1de306df95](https://explorer-test.qday.info/tx/0x826671e4213830eb5faa840b4795a1d6d9dadcafe6d9a7c360c66a1de306df95) | `0xc91efa5376e5ce78f8670360e427fd1c5adc24bea7b13ef8e9d80f3a4e45b710` |
| capability_difference | S04/C | blocked | 4895321 | [0x1f2b748e3d9aeb40368b6181d78550b0b147b61c9a2a4ecfb96596fb706f6691](https://explorer-test.qday.info/tx/0x1f2b748e3d9aeb40368b6181d78550b0b147b61c9a2a4ecfb96596fb706f6691) | `0x2b3629d11a3e580ea0b69d99c1becb9d86e1274d073b75623f48fefe87efce8b` |

The machine-readable companion is `docs/evidence/displayed-public-figures.json`. Snapshot downloads contain the underlying receipts and unchanged scoring-module case records. No numbers are merged across campaigns, suites or models on the page. Incomplete suites retain completeTotal=null in both coverage and results.
