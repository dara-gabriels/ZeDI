# Phase 0.5 — Tree Spend Attribution & Rewards Earning Triggers

**Status: done in this pass.** These were the two structural gaps flagged (not fixed) in
`07-FEATURE-VERIFICATION.md` — real functionality gaps, not just races, so they needed
decisions rather than mechanical fixes. Decisions made and rationale below.

## 1. Tree spend attribution

**Decision:** spending from the Tree expense now *requires* a `treeMemberId`. Spending from
any other expense forbids one. This is enforced at the service layer, not just suggested by
the API shape.

**Why required, not optional:** `TreeMember.spentKobo` / `remainingKobo` only mean anything if
every Tree spend is attributed to a member. An optional field that's usually left blank would
mean the per-member ledger silently degrades back to useless for most transactions. Making it
required forces every client (web, admin, future mobile) to build the "which member is this
for" picker rather than letting it be skipped.

**What changed:**
- `SpendInput.treeMemberId?: string` — required when `expenseId` is the user's
  `system-tree-${userId}` expense, rejected otherwise.
- `SpendService.initiateSpend` validates the member exists, belongs to the user, and isn't
  paused, then — **inside the same atomic reservation transaction** as the expense-level
  balance check — atomically checks and increments `TreeMember.spentKobo`:
  ```sql
  UPDATE tree_members
  SET spent_kobo = spent_kobo + $amount
  WHERE id = $memberId AND user_id = $userId AND allocated_kobo - spent_kobo >= $amount
  ```
  If this fails (member's remaining allocation is insufficient), the **whole transaction rolls
  back**, including the expense-level decrement — Prisma's interactive transaction guarantees
  this, so there's no risk of debiting Tree's aggregate balance while failing to attribute it.
- The provider-failure reversal path now symmetrically credits `TreeMember.spentKobo` back
  down, matching the existing expense-level reversal.
- `SpendController`'s DTO and `spend.controller.ts` pass `treeMemberId` through.

**What's NOT done yet:**
- **Frontend**: the web app's spend flow needs a member picker when the target expense is
  Tree — this is a Phase 1 frontend task, not covered here.
- `TreeService.recordIncomingAllocation` (money coming *in* from a loved one) still has no
  ledger entries and no idempotency key — flagged in the verification doc, not addressed in
  this pass. It's a different problem (an underspecified inbound-money path, likely a manual
  "record a gift" UI action rather than a webhook) and deserves its own decision about whether
  it needs webhook-grade idempotency or just the ledger-consistency fix.

## 2. Rewards earning triggers wired up

**Decision:** cashback and referral commission are triggered synchronously, right after a
payment's success is confirmed, wrapped in try/catch so a rewards bug can never fail or roll
back a payment that already succeeded with the provider. Not moved to the worker/queue —
the amounts and logic are simple enough that async processing would add operational
complexity (a new job type, retry semantics, eventual-consistency UI) without a clear benefit
at this stage. Revisit if rewards logic grows more complex or the volume genuinely needs it
off the request path.

**What changed:**
- `RewardsService.recordReferralCommission` now takes a `transactionId` parameter and actually
  stores it (previously always `null`) — this closes the idempotency gap flagged in
  verification: a retried call for the same transaction is now a safe no-op via the existing
  `@unique` constraint on `CashbackEvent.transactionId`, the same pattern
  `recordBillCashback` already used.
- `RewardsService.maybeRecordCommissionForTransaction(referredUserId, txAmountKobo, transactionId)`
  — new wrapper so callers don't need to know referral internals (whether the spender was
  referred, who their referrer is). Looks up `ReferralUse` internally and no-ops if none exists.
- `BillsService.payBill` — on `SUCCESS`, calls both `recordBillCashback` (5% cashback, bills
  only) and `maybeRecordCommissionForTransaction` (0.5% referral commission).
- `SpendService.initiateSpend` — on `SUCCESS`, calls `maybeRecordCommissionForTransaction` only
  (general spend doesn't earn cashback — that's bill-specific by design).
- `BillsModule` and `SpendModule` now import `RewardsModule`.

**What's NOT done yet:**
- **PENDING → SUCCESS transitions aren't covered.** If a bill payment or spend starts `PENDING`
  and is later confirmed via a webhook or the reconciliation job rather than synchronously,
  rewards won't be triggered for that path — only the direct synchronous-success branch calls
  `recordBillCashback`/`maybeRecordCommissionForTransaction`. Whichever code eventually
  resolves a `PENDING` transaction to `SUCCESS` (check `jobs/reconciliation.job.ts`) needs the
  same two calls added.
- `recordBillCashback`'s monthly-cap check still has the read-before-write race flagged in
  verification (small financial exposure, not fixed this pass).
- No frontend surfacing changes — cashback/commission now actually accrue, but whether the
  existing rewards screen refreshes correctly to show them wasn't verified (frontend, not
  backend, scope).

## Test coverage added

`spend.service.test.ts` gained a dedicated `SpendService.initiateSpend — Tree attribution`
describe block (required/forbidden `treeMemberId`, unknown/paused member, insufficient member
balance, successful attribution, reversal-on-failure) plus a referral-commission-triggered
test. `bills.service.test.ts` and `rewards.service.test.ts` gained coverage for the new
triggering and idempotency behavior.
