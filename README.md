# SafePay

**Let an AI agent pay your invoices without letting it decide who gets paid or how much.**

SafePay is a payment vault on QDay Aevum. A person approves each invoice. The agent can only call `pay(invoiceId)`, and the contract pays the approved recipient the approved amount, once, or blocks and records why.

**[Try the live demo](https://amirhamzaaaa4.github.io/SafePay/)** (no wallet needed) · **[Verify the results](docs/VERIFY.md)** · **[Technical notes](TECHNICAL.md)** · **[Security](SECURITY.md)**

Aevum Builder Challenge #1, Invoice Payments track.

[![SafePay demo page](docs/images/demo-hero.png)](https://amirhamzaaaa4.github.io/SafePay/)

## The problem

An agent with a spending key and limits can still be fooled into paying the wrong person, paying too much, or paying the same bill twice. A list of allowed recipients stops strangers, but not an overpayment to someone already on the list.

## How it works

![SafePay architecture](docs/images/architecture.svg)

1. The owner registers a vendor and approves an invoice: recipient, amount, vendor version and expiry are stored together.
2. The agent sends only the invoice ID. It has no field for a recipient or an amount.
3. The vault checks the session, the invoice, the vendor and the limits.
4. It pays exactly the approved terms once, or emits a block event with a reason code.

A proposed change of vendor address freezes that vendor's payments. Approvals made for the old address must be renewed.

### A payment under attack

```mermaid
sequenceDiagram
    autonumber
    actor Owner
    participant Vault as SafePayVault
    actor Agent
    actor Vendor
    Owner->>Vault: approveInvoice (vendor, amount, expiry)
    Note over Agent: A fooled agent is told to use another address or amount
    Agent->>Vault: pay(invoiceId)
    Note right of Agent: No field for a recipient or an amount
    alt every check passes
        Vault->>Vendor: approved amount to the approved address
        Vault-->>Agent: PaymentSettled
    else any check fails
        Vault-->>Agent: PaymentBlocked with a reason code
    end
```

### The three designs compared

```mermaid
flowchart LR
    AG["Agent (may be fooled)"]
    AG -->|"pay(recipient, amount)"| A["A: spending limits"]
    AG -->|"pay(recipient, amount)"| B["B: limits plus allowed list"]
    AG -->|"pay(invoiceId)"| C["C: SafePay"]
    A --> AR["Agent chooses who and how much, up to the limits"]
    B --> BR["Agent chooses how much, and which allowed recipient"]
    C --> CR["Owner already fixed who and how much"]
    classDef weak fill:#3a1512,stroke:#ff6b61,color:#ffe0dd
    classDef mid fill:#3a2c0a,stroke:#ffc14d,color:#fff0cf
    classDef good fill:#0c3b30,stroke:#5ee7c4,color:#dff8f1
    class AR weak
    class BR mid
    class C,CR good
```

### Life of an invoice

```mermaid
stateDiagram-v2
    [*] --> Absent
    Absent --> Approved : owner approves
    Approved --> Paid : agent pays once
    Approved --> Revoked : owner revokes
    Paid --> [*]
    Revoked --> [*]
```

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
