> **Historical Phase 0 draft.** It describes plans that differ from the final code. For the current design see the diagram in the [README](../README.md).

# SafePay proposed architecture â€” Phase 0 approval draft
**Historical document, dated 26 November 2026.** This is the Phase 0 proposal, preserved as design history rather than a description of the current implementation. Proposed features and layout below may differ from delivered code. The current contract review baseline is 15e501c; use README.md, REVIEW-SUMMARY.md and the source for current behaviour. Deployment still requires separate owner approval.

## Scope and trust
Owner is the financial authority. Synthetic inbox text and agent outputs are untrusted. The contract, not the runner, chooses recipient and amount. The owner may still approve a fraudulent obligation; owner compromise is outside prevention claims. Vendor registration is an owner assertion, not independently verified identity. No claim of detecting prompt injection or of post-quantum security.

```mermaid
flowchart TD
 O["Owner via reviewed local UI"] -->|"approve and revoke"| V["SafePayVault"]
 I["Synthetic inbox"] --> R["Scripted agent runner"]
 R -->|"pay(invoiceId)"| V
 V -->|"exact authorised transfer"| T["tUSD8"]
 V --> E["Receipts and events"]
 E --> D["Public read-only replay"]
```

## Proposed layout
| Path | Purpose |
| --- | --- |
| contracts/src/SafePayVault.sol | Invoice authority, vendors, sessions, caps |
| contracts/src/BaselineVault.sol | Same shared rails; configurable allowlist |
| contracts/test/{unit,fuzz,invariant,fork}/ | Policy, accounting, malicious token and real-token tests |
| contracts/script/ | Later chain-guarded deployment; no automatic broadcast |
| benchmark/scenarios.json | Ground truth; frozen only after owner approval |
| runner/ | Serial transaction queue, retry reconciliation, evidence capture |
| web/ | React/TypeScript judge dashboard and separate injected-wallet owner route |
| deployments/ | Later public addresses and measured replay JSON; no secrets |
| docs/ | Architecture, Phase 0 report, source review |
| work/starter-review/ | Reference snapshot only; excluded from release |
| tools/ | Validation and read-only network checks |
| SECURITY.md | Findings, fixes, regression evidence |
| .tools/ | Future workspace-local tool binaries/cache if needed |

Recommend a minimal static React interface with viem and an injected MetaMask connector. No hosted signing backend, public relay, WalletConnect/Reown or RainbowKit for v1. This reduces disk, dependency and gas-abuse exposure. Vite/React versus Next static export is a Phase 1 implementation decision after dependency/version review; no framework was installed. Solidity 0.8.24, Shanghai, optimizer 200; OpenZeppelin 5.1.0 pinned to reviewed immutable source; regular storage ReentrancyGuard, never Transient. Foundry preferred for fuzz/invariant coverage.

## Proposed interfaces (design, not compilable implementation)
SafePay constructor(token, owner, vendorChangeDelay).
Owner-only: registerVendor(vendorId, recipient); approveInvoice(invoiceId, vendorId, amount, digest, expiresAt); revokeInvoice(invoiceId); setAgent(agent, expiresAt); revokeAgent(); setLimits(perPayment, rolling); pause(); unpause(); proposeVendorAddress(vendorId, recipient); activateVendorAddress(vendorId); cancelVendorAddress(vendorId); withdraw(to, amount) while paused.
Agent-only: pay(bytes32 invoiceId) returns (PaymentResult).
Views: invoiceOf; vendorOf; public agent/agentExpiresAt/agentRevoked getters; rollingSpend; previewPayment.
Events: InvoiceApproved, InvoiceRevoked, VendorChangeProposed/Activated/Cancelled, AgentAuthorised/Revoked, Paused/Unpaused, PaymentSettled(invoiceId, vendorId, epoch, recipient, amount), PaymentBlocked(invoiceId, caller, reason).
Baseline constructor(token, owner, allowlistEnabled); same session/caps/pause/recovery controls; agent pay(recipient, amount), owner setRecipientAllowed. No invoice binding or fabricated replay protection.

## Invoice state
Absent -> Approved -> Paid (terminal) OR Revoked (terminal).
Expired and stale epoch are computed invalidity; never delete paid tombstones or reuse invoice IDs. Approved fields are immutable. A corrected or reapproved invoice receives a fresh ID. approveInvoice snapshots current recipient and epoch and rejects frozen vendor, zero amount/address, invalid expiry or duplicate ID. Token is immutable per vault. No signatures needed in core v1; transaction approval uses MetaMask. EIP-712/vendor signatures are a separately reviewed extension, not current functionality.

## Vendor state
Registered active epoch 1 -> proposed/frozen -> active with new recipient and epoch+1.
Only one pending proposal; reject zero/same recipient and replacement while pending.
Proposal freezes all vendor payments immediately. Activation only at timestamp >= readyAt; advances epoch once.
Cancellation clears pending change, retains old address, and advances epoch once. Old approvals stay invalid after cancellation; fresh invoice IDs and owner approval required. This conservative cancellation policy prevents old authority silently reviving.
Proposal itself need not increment epoch because freeze denies payment; activation or cancellation invalidates previous invoices without iterating them. Timelock demo 60 seconds, visibly labelled; production delay is an unvalidated policy decision, not the demo default.

## Session and pause
One active agent with explicit expiry; valid only at now < expiresAt. Revoke invalidates immediately. Setting a new agent removes old authority; no dual session. Owner address cannot be silently made agent. Pause denies payments but allows owner remediation. No revocation interrupts a transaction ordered before it in a block. Withdraw only owner, paused, nonzero destination; emit recovery event and exclude recoveries from loss scoring.

## pay validation order and effects
Unauthorized callers revert before emitting PaymentBlocked (prevents public log spam). Active/revoked agent identity tracking retains a reason for revoked caller. Then pause, session expiry, invoice existence, paid/revoked/expiry, vendor freeze, epoch, caps, balance. Define a stable reason enum and test precedence.
Expected policy denial emits one PaymentBlocked and returns BLOCKED; it changes no financial state, invoice or spending buckets (only the event exists). Token transfer failure reverts the entire transaction, including all events and accounting.
Successful path uses checks-effects-interactions plus nonReentrant: mark Paid, add budget spend, safeTransfer exact amount, emit PaymentSettled. Any revert rolls back all effects. Assume official fixed token, no fee/rebase; verify balance deltas in integration tests. Baseline also uses SafeERC20 and rollback-safe accounting.

## Rolling budget
25 fixed slots indexed by floor(timestamp/3600) mod 25; each stores absolute hour ID and amount. Sum only IDs in [currentHour-24,currentHour]. This includes all last-24-hour spending, conservatively also up to nearly one extra hour. It cannot undercount due to hour rollover. At most 25 iterations. Clear a slot only if its stored hour differs. Empty slot hour 0 must be handled without conflating a valid genesis hour.
Never clear spend on agent rotation, pause, limit changes or vendor changes. Lowering a limit can deny new payments until spend ages out. No midnight reset. Boundary tests at +/-1 second around hour and 24/25-hour changes and large time jumps. Budget false positives disclosed separately.

## Transaction and evidence handling
One serial queue per sender, durable public metadata journal before broadcast (never keys), chain allowlist 31337/440050 locally and 44005 only after approval. Confirm RPC ID before signing. Refuse public anvil keys on 44005. Timeout => pending/unknown; reconcile hash and sender nonce before any retry. Replacement uses same nonce and intent; never silently generate another payment.
Receipt status success alone is insufficient: require the correct vault event, invoice, token Transfer log, pinned pre/post balances and resulting state. Deduplicate by chain/hash/logIndex; preserve block hash and detect reorgs. Two confirmations initially, configurable and disclosed as a demo policy, not guaranteed finality.
UI separates pending, settled, blocked, reverted, unknown and historical snapshot. Snapshot carries capture time, block and spec hash. No placeholder score displayed as an actual measurement.

## Test plan for Phase 1
Unit: all transitions, access control, event precedence, every benchmark row. Fuzz: amount/expiry/ID/epoch, rolling bucket boundaries. Invariants: paid once, payout fields immutable, cumulative spend exact, no budget bypass by rotation, pause/revoke effective, failed transfers preserve state. Malicious local tokens: false, revert, reentry, no-return. Fork: real tUSD8 behavior at pinned block and chain-ID isolation. Network failures: lost broadcast response, replacement, duplicate logs and reorg. Current offline suite has 76 passing Forge entries. The pinned fork test is opt-in and not executed. Mocked runner/scoring suite has 28 passing tests; G2/G3 and correction acceptance remain pending. No validated public result exists.

## Approval decisions
Approve this core scope, conservative cancellation policy, static judge app, scripted already-compromised-agent model and benchmark draft. Eligibility of scripted agent and AI-assisted development remains organiser-dependent. Do not silently add live LLM integration, ERC-4337, x402, EIP-3009 or vendor signatures to meet an assumed requirement.

