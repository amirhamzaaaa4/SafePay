# SafePay diagrams

Drawn from `contracts/src/`. Back to the [README](../README.md).

## 1. A payment under attack

![A payment under attack](images/flow-payment.svg)

## 2. Order of checks in `pay(invoiceId)`

Only the authorised agent address may call; any other caller is reverted.

![Order of checks](images/flow-checks.svg)

## 3. Life of an invoice

![Life of an invoice](images/state-invoice.svg)

A blocked attempt changes nothing. An invoice ID can never be approved twice; a correction needs a new ID.

## 4. Changing a vendor's address

![Changing a vendor address](images/state-vendor.svg)

While frozen, payments to that vendor are blocked and no new invoice can be approved for it. Because the version goes up either way, earlier approvals stay unusable until approved again.

## 5. The three designs compared

![The three designs compared](images/compare-designs.svg)

All three share the same session, pause, limit, budget and exact-transfer controls.

## 6. Who is trusted

![Who is trusted](images/trust.svg)

## 7. From test run to demo page

![From test run to demo page](images/pipeline.svg)

## 8. Test campaigns

![Test campaigns](images/campaigns.svg)

36 cases in the three campaigns: 35 verified, 1 unverified. The rerun is reported separately and does not replace the original.
