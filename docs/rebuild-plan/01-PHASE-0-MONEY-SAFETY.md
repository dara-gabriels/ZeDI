# Phase 0 — Money-Safety Correctness

**Status: done in this pass**, and it grew in scope partway through. Walking through the
Tree and Savings flows together surfaced two more instances of the exact same race
condition, in `TreeService.allocateToMember`, `AgentService.executeReallocate`, and
`AgentService.executeAllocateUnallocated`. All are fixed below with the identical pattern —
turns out the bug wasn't isolated to `allocation.service.ts`, it was a pattern used
consistently (incorrectly) across every place the codebase moved money between two balances.
That consistency is good news for the fix: one pattern to apply everywhere, not five bespoke ones.

## Why this phase, why now

Two bugs in the money-movement code meant balances could theoretically go negative under
concurrent requests, and a transfer could leave money moved with no database record of it.
Everything else in this rebuild — containers, CI, infrastructure — is scaffolding around
code that moves Naira. There's no point building faster, more reliable delivery of code that
has a correctness bug in the part that matters most. Fix that first.

## What changed

### 0. Same fix applied to three more locations found during the Tree/Savings walkthrough

- `backend/api/src/tree/tree.service.ts` — `allocateToMember()` had the identical pre-read
  `if` + separate array-form `$transaction([...])` pattern, gating on `treeExpense.balanceKobo`.
  Fixed with the same atomic conditional `UPDATE` approach as below.
- `backend/api/src/agent/agent.service.ts` — `executeReallocate()` (gating on the source
  expense's balance) and `executeAllocateUnallocated()` (gating on the wallet's unallocated
  balance) both had the same pattern. Both fixed identically; tests updated in
  `agent.service.test.ts`.

### 1. `backend/api/src/wallet/allocation.service.ts` — TOCTOU race fixed

**Before:** `allocate()` and `deallocate()` read a balance, checked it with a plain `if`, then
— in a separate step — decremented it with Prisma's `{ decrement: amount }`. Two concurrent
calls could both pass the `if` against the same stale read and both decrement, taking the
balance negative.

**After:** the check and the write are now a single atomic SQL statement:

```sql
UPDATE wallets
SET unallocated_kobo = unallocated_kobo - $amount
WHERE id = $walletId AND unallocated_kobo >= $amount
```

If the `WHERE` clause excludes the row (insufficient funds), the statement affects 0 rows —
Prisma's `$executeRaw` returns that count, and the code throws `BadRequestException` based on
the *real* row count, not a stale read. This is the standard "conditional update" pattern for
avoiding lost-update races without taking out explicit row locks. Same fix applied to
`deallocate()` against `expenses.balance_kobo`.

### 2. `backend/api/src/spend/spend.service.ts` — reserve before transfer, not after

**Before:** the code called the payment provider (`this.transfer.initiate(...)`) *before*
writing anything to the database. A crash between those two steps meant money could leave
with no transaction row. It also checked expense balance/limits with plain `if` statements
before the provider call — same TOCTOU pattern as above, and a second risk: two concurrent
identical requests could both pass the idempotency pre-check and both call the provider before
either had committed a database row.

**After:** the flow is now three distinct steps:

1. **Reserve** — a single atomic transaction folds the balance check, daily-limit check, and
   cycle-limit check into one conditional `UPDATE ... WHERE` (same pattern as above), and — in
   the same DB transaction — writes a `PENDING` transaction row holding the idempotency key.
   Nothing external happens until this commits. If a concurrent duplicate request hits the
   `idempotencyKey` unique constraint, it's treated as "the other request won" and returns that
   request's result instead of erroring.
2. **Transfer** — only now is the payment provider called, with the debit already safely
   reserved in the database.
3. **Finalize or reverse** — if the provider reports the transfer failed, a reversal
   transaction credits the expense back and marks the transaction `FAILED`. If the provider
   call itself throws (network error, timeout), the transaction is deliberately left `PENDING`
   with funds still reserved — the existing `backend/api/src/jobs/reconciliation.job.ts` is
   the intended place to resolve stuck `PENDING` rows against the provider's status API rather
   than guessing at the outcome inline.

### 3. `backend/api/src/wallet/webhook.controller.ts` + `backend/api/src/main.ts` — raw-body signature verification

**Before:** the webhook HMAC was computed over `JSON.stringify(req.body)` — a re-serialization
of Fastify's already-parsed object, not the exact bytes Paystack signed. Key ordering,
whitespace, or unicode escaping differences could cause legitimate webhooks to fail
verification.

**After:** `main.ts` now registers a custom `application/json` content-type parser that
captures the raw string body onto `req.rawBody` before parsing it, and the webhook controller
verifies the HMAC against that raw string instead.

## Tests

`allocation.service.test.ts` and `spend.service.test.ts` were updated to mock the new
`$executeRaw`-based reservation path, and both files gained explicit **regression tests**
that assert the fix: a scenario where the pre-read balance looks sufficient but the atomic
reservation reports 0 rows affected (simulating a concurrent drain) must still be rejected.
`spend.service.test.ts` also gained a test for the reversal-on-provider-failure path.

**These are unit tests against a mocked Prisma client.** They prove the *application logic* is
correct given whatever the database reports — they cannot prove the SQL itself behaves
correctly under real concurrent connections. That's the remaining task below.

## Still needed to fully close this phase

1. **A real concurrency integration test.** Spin up Postgres (the existing
   `infra/docker/docker-compose.yml` already provides one), seed a wallet with a known balance,
   fire N concurrent `allocate()` calls whose total exceeds the balance, and assert:
   (a) the final balance is never negative, (b) the number of successful allocations times the
   amount plus the final balance equals the starting balance exactly. Repeat for `spend()`.
   This is the test that actually proves the race is closed, not just the logic around it.
2. **Extend `reconciliation.job.ts`** to explicitly query for `SPEND` transactions in `PENDING`
   status older than some threshold (e.g. 5 minutes) and resolve them against the transfer
   provider's status-check API, rather than only handling whatever it currently covers —
   confirm what it currently does and extend it if it doesn't yet cover this case.
3. **Load test** the reservation path (Phase 4 territory, but worth flagging now): confirm the
   conditional-`UPDATE` pattern doesn't become a lock-contention bottleneck under realistic
   concurrent-spend volume on a single popular expense category (e.g. many users hitting
   "Bills & Utilities" around the same billing cycle date).

## One more finding worth a follow-up ticket (not blocking)

`shared/money` and `shared/ledger` are fully built and tested, but **nothing in
`backend/api` actually imports them** — `backend/api/package.json` doesn't even list
`@zedi/money` as a dependency. The backend currently formats money inline instead
(`Number(expense.balanceKobo) / 100).toFixed(2)` scattered across `spend.service.ts`,
`allocation.service.ts`, etc.), which is exactly the kind of drift the `@zedi/money`
package's own doc-comment warns against ("the only place ÷100 or ×100 happens is in this
package"). Wire it in: replace the inline formatting with `koboToNairaString()` from
`@zedi/money`, and add it as a real dependency in `backend/api/package.json`. Low risk,
low effort, worth doing in the same pass as the next backend touch.

## Exit criteria

- [x] `allocate()` / `deallocate()` use atomic conditional updates, not read-then-write.
- [x] `initiateSpend()` reserves funds before calling the transfer provider.
- [x] Webhook signature verification uses the true raw body.
- [x] Unit tests cover the new logic paths, including explicit TOCTOU regression tests.
- [ ] A real Postgres concurrency integration test exists and passes (**not yet done — see above**).
- [ ] `reconciliation.job.ts` explicitly handles stuck `PENDING` spend transactions (**verify — see above**).
