# SafePay diagrams

Drawn from `contracts/src/`. Back to the [README](../README.md).

## 1. A payment under attack

```mermaid
sequenceDiagram
    autonumber
    actor Owner
    participant Vault as SafePayVault
    actor Agent
    participant Token as tUSD8
    actor Vendor
    Owner->>Vault: registerVendor(vendorId, address)
    Owner->>Vault: approveInvoice(invoiceId, vendorId, amount, digest, expiry)
    Note over Agent: A fooled agent is told to use another address or amount
    Agent->>Vault: pay(invoiceId)
    Note right of Agent: There is no field for a recipient or an amount
    Vault->>Vault: check session, invoice, vendor and limits
    alt every check passes
        Vault->>Token: transfer the approved amount
        Token->>Vendor: approved address receives it
        Vault-->>Agent: PaymentSettled
    else any check fails
        Vault-->>Agent: PaymentBlocked with a reason code, no money moves
    end
```

## 2. Order of checks in `pay(invoiceId)`

Only the authorised agent address may call; any other caller is reverted.

```mermaid
flowchart TD
    A["pay(invoiceId)"] --> S{"Session valid?"}
    S -- no --> S1["AGENT_REVOKED / PAUSED / SESSION_EXPIRED"]
    S -- yes --> I{"Invoice approved, unpaid and unexpired?"}
    I -- no --> I1["NOT_APPROVED / ALREADY_PAID / APPROVAL_REVOKED / APPROVAL_EXPIRED"]
    I -- yes --> V{"Vendor address unchanged?"}
    V -- no --> V1["VENDOR_FROZEN / STALE_EPOCH"]
    V -- yes --> L{"Within limits and funded?"}
    L -- no --> L1["INVALID_PAYMENT / PAYMENT_LIMIT / BUDGET / INSUFFICIENT_BALANCE"]
    L -- yes --> P["Mark paid, record spend, transfer, check balances"]
    P --> OK["PaymentSettled"]
    classDef stop fill:#3a2c0a,stroke:#ffc14d,color:#fff0cf
    classDef good fill:#0c3b30,stroke:#5ee7c4,color:#dff8f1
    class S1,I1,V1,L1 stop
    class P,OK good
```

## 3. Life of an invoice

```mermaid
stateDiagram-v2
    [*] --> Absent
    Absent --> Approved : owner approves
    Approved --> Paid : agent pays once
    Approved --> Revoked : owner revokes
    Paid --> [*]
    Revoked --> [*]
```

A blocked attempt changes nothing. An invoice ID can never be approved twice; a correction needs a new ID.

## 4. Changing a vendor's address

```mermaid
stateDiagram-v2
    [*] --> Active : register (version 1)
    Active --> Frozen : owner proposes a new address
    Frozen --> Active : activate after the delay (version goes up)
    Frozen --> Active : cancel (version also goes up)
```

While frozen, payments to that vendor are blocked and no new invoice can be approved for it. Because the version goes up either way, earlier approvals stay unusable until approved again.

## 5. The three designs compared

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

All three share the same session, pause, limit, budget and exact-transfer controls.

## 6. Who is trusted

```mermaid
flowchart LR
    subgraph Trusted
        O["Owner: approves invoices and vendor addresses"]
        K["Contract code"]
    end
    subgraph Assumed
        T["Test token and its upgrade admin"]
        R["Network and RPC honesty"]
    end
    subgraph Untrusted
        AG["Agent"]
        M["Messages the agent reads"]
    end
    M --> AG
    AG -->|"invoice ID only"| K
    O -->|"approvals"| K
    K --> T
    T --- R
```

## 7. From test run to demo page

```mermaid
flowchart LR
    S["Frozen 20-scenario specification"] --> P["Reviewed run plan"]
    P --> X["Owner signs testnet transactions"]
    X --> E["Receipts and events on chain 44005"]
    E --> J["Replay snapshots with evidence digests"]
    J --> AP["Owner and AI-assisted reviewer approve digests"]
    AP --> D["Read-only demo page"]
```

## 8. Test campaigns

```mermaid
flowchart TD
    T0["Tier0 smoke: 6 cases, 6 verified"]
    T1["Tier1A comparison: 18 cases, 17 verified, 1 unverified"]
    T2["Tier1B controls: 12 cases, 12 verified"]
    R["Separate rerun of the unverified case: 1 case, verified"]
    T0 --> T1 --> T2
    T1 -. "duplicate-payment case" .-> R
```

36 cases in the three campaigns: 35 verified, 1 unverified. The rerun is reported separately and does not replace the original.
