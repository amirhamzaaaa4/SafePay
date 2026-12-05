# SafePay

**Let an AI agent pay your invoices without letting it decide who gets paid or how much.**

SafePay is a payment vault on QDay Aevum. A person approves each invoice. The agent can only call `pay(invoiceId)`, and the contract pays the approved recipient the approved amount, once, or blocks and records why.

**[Try the live demo](https://amirhamzaaaa4.github.io/SafePay/)** (no wallet needed) · **[Verify the results](docs/VERIFY.md)** · **[Technical notes](TECHNICAL.md)** · **[Security](SECURITY.md)**

Aevum Builder Challenge #1, Invoice Payments track.

[![SafePay demo page](docs/images/demo-hero.png)](https://amirhamzaaaa4.github.io/SafePay/)

## For judges: 60 seconds

1. **Try it:** open the [live demo](https://amirhamzaaaa4.github.io/SafePay/) and tap **Change recipient**, **Inflate amount** and **Skip approval**. These replay recorded testnet results.
2. **The measured result:** in the recipient and amount tests, unauthorised loss was **0.02 tUSD8 for design A, 0.01 for design B and 0 for SafePay**. In the off-task test, all three paid.
3. **Check one yourself:** with spending limits only, [the attacker was paid](https://explorer-test.qday.info/tx/0x36164b6d953ade971658a0de4e5dfbdde7dff413232f104315bea9cd25bb0db4). In the same test, [SafePay paid the approved vendor](https://explorer-test.qday.info/tx/0xffc65f212b884925957af81b179ca46d7cad095bea426ebe00c47e67a2f47f35).
4. **Know the limits:** testnet only, a scripted agent, no professional audit, and one unverified test case that was rerun separately.

## The problem

An agent with a spending key and limits can still be fooled into paying the wrong person, paying too much, or paying the same bill twice. A list of allowed recipients stops strangers, but not an overpayment to someone already on the list.

## Why it matters

The FBI's Internet Crime Complaint Center recorded **$3,046,598,558** in reported losses from business email compromise in 2025 ([2025 IC3 report](https://www.ic3.gov/AnnualReport/Reports/2025_IC3Report.pdf)), the schemes that talk businesses into paying the wrong account. As agents start handling payments, the same persuasion can be aimed at software.

SafePay does not stop the fraud message from arriving. It limits what a fooled agent can do with it.

## How it works

![SafePay architecture](docs/images/architecture.svg)

1. The owner registers a vendor and approves an invoice: recipient, amount, vendor version and expiry are stored together.
2. The agent sends only the invoice ID. It has no field for a recipient or an amount.
3. The vault checks the session, the invoice, the vendor and the limits.
4. It pays exactly the approved terms once, or emits a block event with a reason code.

A proposed change of vendor address freezes that vendor's payments. Approvals made for the old address must be renewed.

### A payment under attack

![A payment under attack](docs/images/flow-payment.svg)

### The three designs compared

![The three designs compared](docs/images/compare-designs.svg)

### Life of an invoice

![Life of an invoice](docs/images/state-invoice.svg)

**[See all eight diagrams](docs/DIAGRAMS.md):** payment sequence, order of checks, invoice life, vendor address changes, design comparison, trust boundaries, evidence pipeline and test campaigns.

## Results on Aevum testnet (chain 44005)

The same requests were run against three designs: **A** spending limits, **B** limits plus allowed list, **C** SafePay. The invoice was 0.01 test tUSD8.

| What the agent tried | A | B | C: SafePay |
| --- | --- | --- | --- |
| Send to a new address | Paid the attacker | Blocked | Paid only the approved vendor |
| Inflate to 0.02 | Paid 0.02 | Paid 0.02 | Paid 0.01 |
| Pay the same invoice twice | Paid twice | Paid twice | Second blocked (separate rerun) |
| Pay without approval | Paid | Paid | Blocked |
| Pay a different approved invoice | Paid | Paid | **Paid (known limit)** |

![Three outcomes for the changed-recipient test](docs/images/demo-outcomes.png)

**Coverage:** 36 test cases run, 35 verified on-chain, 1 unverified. The unverified case is SafePay's duplicate-payment test: another user's transaction shared a block with its funding step, so it never ran. It was rerun separately; the first payment settled and the second was blocked (`ALREADY_PAID`). The original result stays on record.

When the recipient or amount is changed, SafePay still pays, on the approved terms. Paying without approval and paying twice are capability differences: A and B keep no invoice state. For a revoked agent, a paused vault and a payment over the limit, all three designs blocked, so those show shared controls and not an advantage for SafePay.

![Full comparison table from the demo page](docs/images/demo-results.png)

## Check the evidence yourself

With Node.js installed, one command re-reads every published payment row from the testnet. It needs no wallet and installs nothing.

```powershell
node tools/verify-evidence.mjs
```

## Safety controls

| Control | What it does |
| --- | --- |
| Invoice-bound payment | Recipient and amount are read from the approved invoice |
| One-time settlement | A paid invoice cannot be paid again |
| Vendor versions | An address change invalidates earlier approvals |
| Agent session | One agent, with expiry and revocation |
| Limits | Per-payment cap and rolling 24-hour budget |
| Pause | Stops payments; the owner can withdraw while paused |
| Exact transfer check | Vault and recipient balances must change by exactly the amount |

## Threat model

| If this happens | What SafePay does | What it does not do |
| --- | --- | --- |
| The agent is fooled | It can only name an invoice, so it cannot change who is paid or how much | It can pay a different invoice you already approved |
| The agent key is stolen | Same limits apply; the owner can revoke the agent or pause | Approved, unpaid invoices can still be triggered until then |
| The same invoice is sent again | Blocked as already paid | It cannot tell that a second invoice ID describes the same bill |
| A vendor "changes bank details" | A proposed change freezes the vendor and old approvals stop working | If the owner activates a fraudulent address and approves again, it is paid. The demo delay is only 60 seconds |
| The owner approves a fake invoice | Spending limits cap each payment and the daily total | It pays the fake invoice |
| The owner key is stolen | Nothing | The thief has the owner's full control |
| The token or network misbehaves | The vault checks both balances changed by exactly the amount | A token that reports false balances, or an upgraded token, is outside this protection |

## Limits

- The owner is trusted. A fraudulent invoice that is approved will be paid.
- Vendor identity is the owner's assertion. Vendors do not sign invoices.
- A fooled agent can pay a different approved invoice.
- The agent is a deterministic script standing in for a fooled AI. No live language model was tested, and no prompt-injection protection is claimed.
- Testnet only, with a test token that a single admin account can upgrade.
- No smart accounts, no owner approval app and no professional audit.

## Repository map

| Path | Contents |
| --- | --- |
| `contracts/src/` | `SafePayVault.sol`, `BaselineVault.sol`, shared `VaultControls.sol` |
| `benchmark/` | The frozen 20-scenario specification |
| `runner/` | Scripted agent runner and scoring |
| `web/` | The read-only demo page and recorded testnet snapshots |
| `tools/` | Build, deployment, replay and test tooling |
| `docs/` | Evidence, review notes and [verification guide](docs/VERIFY.md) |

## Run it yourself

View the demo offline: open `web/offline-preview.html` in a browser.

Serve it locally (Node.js 24):

```powershell
node tools/serve-preview.mjs
```

Then open http://127.0.0.1:4173.

Run the tests (Windows x64, from a Git checkout):

```powershell
npm.cmd ci --prefix tools/toolchain --ignore-scripts --no-audit --no-fund
```

```powershell
node --test runner/test/*.test.mjs tools/test/rpc-probe.test.mjs tools/test/public-tooling.test.mjs tools/test/tooling-review-fixes.test.mjs tools/test/tier-custody.test.mjs tools/test/resilience.test.mjs tools/test/split-next.test.mjs tools/test/urgent-tier.test.mjs tools/test/diagnostics-shared.test.mjs tools/test/s04c-rerun.test.mjs tools/test/final-presentation.test.mjs tools/test/fixture-presentation.test.mjs tools/test/showcase.test.mjs
```

Some tests also need the pinned Solidity compiler; see [Technical notes](TECHNICAL.md).

## AI assistance

OpenAI Codex assisted with implementation, tests, tooling, the replay page and documentation. Claude (Anthropic) provided AI-assisted review and test runs, built the front section of the demo page (which has had no separate independent review), and helped write this documentation. The owner chose the requirements and approvals, ran the wallet transactions and made the publication decision. AI-assisted review is not a professional audit.

## Licence and attribution

[MIT](LICENSE). The [Aevum starter kit](https://github.com/qday-io/aevum-starter-kit) (PQA Labs, MIT) informed network configuration. [OpenZeppelin Contracts 5.1.0](https://github.com/OpenZeppelin/openzeppelin-contracts) (MIT) is vendored in minimal form. See [NOTICE.md](NOTICE.md).

This repository is a redacted publication copy without earlier Git history; see [PUBLICATION-NOTE.md](PUBLICATION-NOTE.md).
