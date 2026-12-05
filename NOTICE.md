# Third-party code and development tools

SafePay core contracts and tests were developed independently for this competition with AI assistance.
No private-project or competitor implementation was used.

OpenZeppelin Contracts v5.1.0: vendored minimal transitive Solidity sources at
commit 69c8def5f222ff96f2b5beff05dfba996368aa79, MIT. Original source comments and
contracts/lib/openzeppelin-contracts/LICENSE retained. Source:
https://github.com/OpenZeppelin/openzeppelin-contracts/tree/69c8def5f222ff96f2b5beff05dfba996368aa79

Aevum Starter Kit, PQA Labs, MIT: reviewed configuration and compatibility/logging patterns informed
the design. Its reference snapshot remains in work/starter-review and is excluded from release.
The checkout and public relay were not copied into SafePay. Original licence retained with snapshot.

Local development tools: Solidity 0.8.24 (GPL-3.0; separately distributed compiler), Foundry Forge
1.7.1 (MIT OR Apache-2.0), solc-js 0.8.24 (MIT wrapper, compiler component GPL-3.0).
Exact npm tool dependencies/integrities are in tools/toolchain/package-lock.json;
their original licence files remain in the installation. No tools are bundled in a published app.

Independent AI-assisted review is pending and must not be represented as a professional audit.
