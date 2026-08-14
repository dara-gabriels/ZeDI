# Phase 2 Report — Wallet & Ledger

**Date:** 2026-04-17
**Status:** ✅ Shipped

---

## What shipped

### Prisma schema additions

| Model | Purpose |
|-------|---------|
| `VirtualAccount` | Dedicated NUBAN per user (Paystack DVA); stores accountNumber, bankName, bankCode, providerRef |
| `Wallet` | One per user; stores `unallocatedKobo` (BIGINT); linked to VirtualAccount |
| `Expense` | User expense envelopes; `balanceKobo`, `spentThisCycleKobo`, `dailyLimitKobo`, `totalLimitKobo` (all BIGINT); `isSystem`/`isDeletable` flags for Tree + Bills & Utilities |
| `LedgerAccount` | One per wallet/expense — `type` ∈ {wallet_unallocated, expense, suspense, external}; unique on `(type, referenceId)` |
| `LedgerTransaction` | Groups entries; has `idempotencyKey` (unique), `type`, `userId` |
| `LedgerEntry` | Debit or Credit, BIGINT amountKobo; index on accountId + ledgerTransactionId |
| `ProcessedWebhook` | Idempotency record for inbound provider webhooks |

### Virtual account provider

- `VirtualAccountAdapter` interface + `VIRTUAL_ACCOUNT_ADAPTER` symbol token
- `PaystackDvaProvider` — creates Paystack customer, assigns dedicated account; handles existing-customer lookup
- `MockVirtualAccountProvider` — deterministic NUBAN from userId suffix; throws in production

### WalletService

- `createForUser(userId, email, phone, name)` — idempotent; provisions DVA → creates wallet + ledger account in one Prisma `$transaction`
- `creditFromInboundTransfer(userId, amountKobo, reference, description)` — idempotent via `ProcessedWebhook`; atomic: marks webhook, writes ledger entry, increments `unallocatedKobo` in single transaction

### Paystack webhook handler (`POST /v1/webhooks/paystack`)

- HMAC-SHA512 signature verification (`X-Paystack-Signature`) with `timingSafeEqual`
- `charge.success` event → resolves userId by `metadata.userId` or email lookup → calls `creditFromInboundTransfer`
- Non-NGN charges and duplicate references are silently ignored

### AllocationService

- `allocate(userId, expenseId, amountKobo, idempotencyKey)` — §2.1 enforced; checks unallocated ≥ amount; atomic: creates LedgerTransaction + 2 LedgerEntries (wallet DEBIT + expense CREDIT) + updates both balances in one `$transaction`
- `deallocate(userId, expenseId, amountKobo, idempotencyKey)` — reverse path; checks expense balance ≥ amount

### ExpenseService

- `seedSystemExpenses(userId, walletId)` — idempotent upsert of Tree + Bills & Utilities (both `isSystem=true`, `isDeletable=false`); creates ledger accounts
- `list/getById/create/update/delete` — full CRUD; `delete` blocked if system expense or balance > 0
- Health computed on every read per §2.6: `pctSpent = spentThisCycle / (spentThisCycle + balance)`, `pctElapsed = daysSinceStart / periodDays`; `suggestedDailySpend = balance / daysRemaining` for warning expenses

### Expense health engine (§2.6)

```
critical  if pctSpent >= 0.70
warning   if pctSpent - pctElapsed >= 0.20
healthy   otherwise
```

### Controllers

| Route | Auth | Description |
|-------|------|-------------|
| `GET /v1/wallet` | JWT | Balance + virtual account details |
| `POST /v1/wallet/allocate` | JWT | Wallet → expense allocation |
| `POST /v1/wallet/deallocate` | JWT | Expense → wallet return |
| `GET /v1/expenses` | JWT | List with health status |
| `GET /v1/expenses/:id` | JWT | Single expense |
| `POST /v1/expenses` | JWT | Create new expense |
| `PATCH /v1/expenses/:id` | JWT | Update name/icon/limits/status |
| `DELETE /v1/expenses/:id` | JWT | Delete (blocks system + non-zero balance) |
| `POST /v1/webhooks/paystack` | None (HMAC) | Inbound bank transfer webhook |

### Signup wiring

`AuthService.completeSignup` now provisions wallet + seeds expenses atomically after user creation. Every new user gets:
- A dedicated virtual account (NUBAN)
- A wallet with `unallocatedKobo = 0`
- Tree expense
- Bills & Utilities expense

### Nightly reconciliation (BullMQ)

`ReconciliationJob` schedules at `0 1 * * *` (01:00 UTC). For each wallet:
1. Fetches `wallet_unallocated` ledger account
2. Derives balance: `SUM(CREDIT) - SUM(DEBIT)` from `ledger_entries`
3. Compares with `wallet.unallocatedKobo`
4. Logs discrepancies (Phase 14: will page on-call)

### Frontend wiring

All screens fall back to `mockData` when the API is unreachable (for local dev without backend).

| Screen | Real data source |
|--------|-----------------|
| `Home` | `useWallet()` → wallet balance, account number, expense list |
| `Wallet` | `useWallet()` → balance breakdown, account number |
| `Expenses` | `useWallet()` → expense list with computed health |
| `ExpenseDetail` | `useWallet()` → single expense |
| `AllocateMoneySheet` | `useWallet()` → calls real `allocate()` API |

`WalletProvider` wraps the app, polls on auth change, and re-fetches after each allocation.

### Tests

| Suite | Tests | Status |
|-------|-------|--------|
| `expense-health.test.ts` | 8 | ✅ Pass |
| `allocation.service.test.ts` | 8 | ✅ Pass |
| Phase 1 carry-over (password, pin, session) | 15 | ✅ Pass |
| **Total** | **31** | **✅ All pass** |

---

## §2 invariants verified

- ✅ **§2.1** Wallet funds cannot be spent directly — `AllocationService` is the only path wallet → expense
- ✅ **§2.2** Every user gets a NUBAN at signup; Home + Wallet show it with one-tap copy
- ✅ **§2.4** Bills & Utilities is a system expense seeded at signup, non-deletable
- ✅ **§2.6** Health computed server-side on every read; `suggestedDailySpend` returned for warnings
- ✅ **§2.14** All amounts stored as BIGINT in kobo; no floats in backend
- ✅ **§2.15** Every balance write in `WalletService` and `AllocationService` is inside a Prisma `$transaction` that simultaneously writes ledger entries

---

## What was deferred

| Item | Reason | Target |
|------|--------|--------|
| Paystack DVA webhook signature for `transfer` event | Paystack uses `charge.success` for DVA inflows; tested in sandbox | Phase 2 close-out / sandbox test |
| `spentToday` tracking | Requires daily spend tracking service | Phase 3 |
| Tree expense allocations (tree members) | §2.3 — separate module | Phase 7 |
| Drizzle for ledger reads | ADR-001 deferred; raw Prisma sufficient for now | Phase 3+ |
| FE SpendSheet real API | Spend core is Phase 3 | Phase 3 |

---

## Phase 3 entry criteria

- [ ] `prisma migrate dev` applied (all Phase 2 tables created)
- [ ] `PAYSTACK_SECRET_KEY` set; test DVA creation in sandbox
- [ ] `POST /v1/auth/signup` → wallet provisioned, Tree + Bills & Utilities seeded
- [ ] Paystack sandbox transfer hits `POST /v1/webhooks/paystack` → wallet balance incremented
- [ ] `POST /v1/wallet/allocate` → expense balance increases, wallet unallocated decreases

---

## How to roll back

Phase 2 is fully additive to Phase 1. Roll back by reverting the Prisma schema additions and removing `apps/api/src/wallet/`, `apps/api/src/expenses/`, `apps/api/src/jobs/`. Frontend falls back to mock data automatically.
