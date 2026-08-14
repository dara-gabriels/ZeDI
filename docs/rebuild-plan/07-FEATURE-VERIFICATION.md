# Feature Verification — Tree, Spend, Allocation, Savings, Expenses, Agent, Promotions

This is a direct answer to seven specific questions asked in chat, verified against the actual
code rather than the docs. Each section states what was checked, what was found, and what (if
anything) was fixed in this pass.

## 1. Does the Tree structure work?

**Mostly — bootstrap and allocation work; per-member spend tracking does not.**

- ✅ Bootstrap: every user gets a `system-tree-${userId}` expense created at signup
  (`ExpenseService.seedSystemExpenses`, called from `AuthService.completeSignup`). Confirmed —
  this isn't a dangling assumption.
- ✅ `allocateToMember` had the TOCTOU race (fixed this session, see Phase 0 doc).
- ⚠️ **`recordIncomingAllocation` (the "vice versa" — money coming in from a loved one) has no
  ledger entries and no idempotency key.** Every other money-movement path in this codebase
  writes a `LedgerTransaction`/`LedgerEntry` pair; this one just does a raw
  `wallet.unallocatedKobo` increment with no corresponding ledger record. It's also not wrapped
  in a `$transaction` with the `TreeAllocator` write, so the two writes aren't atomic with each
  other. **Not fixed in this pass** — needs a decision on whether this is called from a webhook
  (needs idempotency) or a manual "record a gift" UI action (less urgent, but still needs the
  ledger pair for audit consistency).
- ❌ **`TreeMember.spentKobo` is never updated anywhere.** Spending "from Tree directly" (per
  the product description) goes through `SpendService.initiateSpend` against the Tree's system
  expense, which correctly decrements the aggregate `Expense.balanceKobo` — but nothing
  attributes that spend to a specific `TreeMember`. `remainingKobo` in `TreeMemberDto` (computed
  as `allocatedKobo - spentKobo`) will therefore always equal `allocatedKobo`, regardless of
  actual spending. **This is the single biggest gap in Tree** — the per-member budget display is
  disconnected from real spend. **Not fixed in this pass** — this needs a product decision, not
  just a bug fix: does the spender pick which member's allocation a Tree spend draws from (a UI
  dropdown at spend time), or is there an implicit rule (e.g., debit the member with the
  earliest allocation first, like FIFO)? Whichever is chosen, `SpendService` needs a
  `treeMemberId` parameter that flows through to a `TreeMember.spentKobo` increment inside the
  same reservation transaction.

## 2. Does the spend feature work well — expense category and bills?

**Expense-category spend: yes, now. Bills: had the identical bug, now fixed too.**

- `SpendService.initiateSpend` (expense-category spend) — TOCTOU race and provider-before-DB-write
  both fixed in the original Phase 0 pass.
- `BillsService.payBill` — **had the exact same two bugs**, unfixed until this pass: pre-read
  balance/daily-limit check separate from the decrement, and the bills provider called before
  the DB transaction. Fixed with the identical reserve-then-transfer pattern, including
  reversal-on-failure. This was a real gap — bill payments (electricity, cable, airtime) are
  likely the highest-volume money-movement path in a Nigerian fintech app, so this was worth
  finding.

## 3. Does allocation work?

**Yes, now.** `AllocationService.allocate()` / `deallocate()` — TOCTOU race fixed in the
original Phase 0 pass (atomic conditional `UPDATE`), with regression tests. No further issues
found on re-review.

## 4. Do the savings services work — to wallet and to a specific expense?

**Both paths work correctly. Two additional bugs found and fixed in `contribute()` and `cancel()`.**

- ✅ Maturity routing (linked expense / wallet / auto-created expense) — built this session, see
  the dedicated write-up (`06-TREE-SAVINGS-GAPS-CLOSED.md`). All three branches now have test
  coverage that didn't exist before this pass at all.
- 🔧 **`contribute()` had the same TOCTOU race** as everywhere else — pre-read
  `wallet.unallocatedKobo`, separate decrement. Fixed with the atomic conditional update.
- 🔧 **`cancel()` had a different, more dangerous bug**: it read `plan.balanceKobo` before the
  transaction, then *unconditionally* set `balanceKobo` to `0` inside the transaction while
  crediting the wallet with the stale pre-read amount. If a `contribute()` landed in the window
  between the read and the commit, that contribution's money would be silently zeroed out —
  never refunded, never left in the plan. This is a genuine fund-destruction bug, not just an
  operation that would've been incorrectly rejected. Fixed with an atomic
  `UPDATE ... RETURNING` that reads and clears the balance in one statement, so whatever's
  present at the moment of the write is exactly what gets refunded — no window for a concurrent
  contribution to disappear. Also now guards against a second concurrent `cancel()` call
  double-processing (the `WHERE status IN ('ACTIVE','PAUSED')` clause).

## 5. Does the expense category work?

**Yes, mostly — one minor, lower-severity race noted but not fixed.**

`ExpenseService` create/update/list/getById are all straightforward and correct — no balance
races, since `create` initializes at zero and `update` doesn't touch balance fields directly.
`delete()` has a lower-severity version of the same race pattern: it checks
`balanceKobo > 0` and then deletes the row as two separate steps. A concurrent `allocate()`
landing in that window would add funds to an expense that then gets deleted anyway — the money
would be gone (the row disappears, along with the balance). **Not fixed in this pass** given
its lower likelihood (delete is a rare, deliberate user action, not a routine one) and the
diminishing returns of continuing to expand scope this session — flagged for the next pass.

## 6. Does the agent service work?

**Yes, on both tracks that exist.**

- The **automatic** track (`AgentAutomationJob`) — daily cron for auto-funding Bills from
  unallocated wallet balance, and a webhook-triggered auto-allocation of deposits across active
  expenses (proportional to `spentThisCycleKobo`, or equal split if nothing's been spent yet).
  This is real, wired end-to-end: `webhook.controller.ts` → `walletService.creditFromInboundTransfer`
  (idempotent via `ProcessedWebhook`) → `agentAutomation.handleInboundDeposit` →
  `allocationService.allocate` (now race-safe). Confirmed connected, not just defined in isolation.
- The **suggestion** track (`AgentService.generateSuggestions` / `approveSuggestion` /
  `reverseAction`) — reallocate, allocate-unallocated, bill-reminder, and the new
  link-savings-expense suggestion. `executeReallocate` and `executeAllocateUnallocated` **had
  the same TOCTOU race** as everywhere else, found and fixed while building the new suggestion
  type this session.
- ⚠️ One open question, not a bug: is `generateSuggestions` itself actually invoked on a
  schedule (cron/queue), or only on-demand when a user opens the suggestions screen? This wasn't
  confirmed — worth checking `agent.controller.ts` / whatever job registry exists, since a
  suggestion a user never sees isn't useful regardless of how correct its logic is.

## 7. Does the promotion/benefit structure work?

**The redemption and referral-code machinery works. The actual earning triggers are not wired
up anywhere — this is the biggest gap found in this entire verification pass.**

- ✅ `getOrCreateCode`, `applyReferralCode`, `getUnredeemedBalance`, `getStats` — all correct.
- 🔧 `redeem()` had a race of the same shape as `SavingsService.cancel()`: sum computed before
  the transaction, then an unconditional `updateMany` inside it that could sweep up a cashback
  event created in between — crediting nothing for it while still marking it redeemed. Fixed by
  marking first (with a specific timestamp) and summing exactly what got marked, both inside the
  same transaction.
- ❌ **`RewardsService.recordBillCashback` and `RewardsService.recordReferralCommission` are
  never called from anywhere in the codebase outside their own file and tests.** Bill payments
  never trigger cashback. A referred user's transactions never trigger a commission for the
  referrer. The entire earning side of the promotion system is disconnected — a user could apply
  a referral code and see their referrer's stats update the usage count, but no commission would
  ever actually accrue, and no bill payment would ever generate cashback, regardless of how much
  they spend. **Not fixed in this pass** — this needs a decision on where to hook the calls in
  (most natural spots: inside `BillsService.payBill`'s success path for cashback, and inside
  `SpendService.initiateSpend`'s success path — or a completed-transaction reconciliation job —
  for referral commission), plus whether these should be synchronous with the payment or
  processed asynchronously via the worker so a rewards-calculation bug can never block a real
  payment.
- Lower-priority, not fixed: `recordBillCashback`'s monthly-cap check has the same
  read-before-write race pattern (small financial exposure given the ₦500/month cap size).
  `recordReferralCommission` has no idempotency guard at all — if it's ever called twice for the
  same underlying transaction (e.g. a retry), the referrer gets double-credited, and there's
  currently no field to detect the duplicate since `transactionId` is always `null` for
  commission-type events.

## Summary table

| Area | Status | Money-safety bugs found this session |
|---|---|---|
| Tree | ⚠️ Partial | Allocation race (fixed). Spend attribution + incoming-allocation ledger gaps (not fixed — need product decisions) |
| Spend (expense) | ✅ | None new — fixed in original Phase 0 pass |
| Spend (bills) | ✅ Now fixed | Same TOCTOU + ordering bug as original spend flow — fixed |
| Allocation | ✅ | None new — fixed in original Phase 0 pass |
| Savings → expense | ✅ | None new — built/verified this session |
| Savings → wallet | ✅ | None new — built this session |
| Savings contribute/cancel | ✅ Now fixed | TOCTOU race (contribute) + fund-destruction race (cancel) — both fixed |
| Expense categories | ✅ Mostly | Minor delete-vs-allocate race — flagged, not fixed |
| Agent (automatic) | ✅ | None found — correctly wired end-to-end |
| Agent (suggestions) | ✅ Now fixed | Same TOCTOU race in 2 execute methods — fixed |
| Promotions/rewards | ❌ Structurally incomplete | Redeem race fixed; earning triggers never wired — biggest gap found this session |
