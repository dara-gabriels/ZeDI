# Phase 4 Report — Bills

**Status:** Complete  
**Date:** 2026-04-17

---

## What shipped

### Backend

| File | Description |
|------|-------------|
| `apps/api/prisma/schema.prisma` | Added `RecurringBill` model (userId, expenseId, serviceId, billerCode, customerId, planCode, amountKobo, autoPayEnabled, nextDueDate, lastPaidAt) |
| `apps/api/src/jobs/daily-reset.job.ts` | BullMQ job scheduled `0 23 * * *` (UTC, = midnight WAT) — resets `spentTodayKobo` on all expenses |
| `apps/api/src/providers/bills/bills.adapter.ts` | `BILLS_ADAPTER` symbol + `BillsAdapter` interface (`validateCustomer`, `pay`); `BillCategory` type |
| `apps/api/src/providers/bills/biller-codes.ts` | All 11 Nigerian DisCo biller codes, phone-prefix → network map, VTPass service IDs, Flutterwave biller types |
| `apps/api/src/providers/bills/flutterwave-bills.provider.ts` | Flutterwave for airtime/data/cable/streaming/electricity; VTPass for betting (Bet9ja, SportyBet, 1xBet) |
| `apps/api/src/providers/bills/mock-bills.provider.ts` | Returns `success` in dev; throws in production |
| `apps/api/src/bills/bills.service.ts` | `validateCustomer` (delegates to adapter); `payBill` (idempotency → PIN gate → Bills & Utilities balance → daily limit → provider → atomic write) |
| `apps/api/src/bills/bills.controller.ts` | `POST /v1/bills/validate-customer`, `POST /v1/bills/pay` — both JWT-gated |
| `apps/api/src/bills/bills.module.ts` | Module wiring |
| `apps/api/src/providers/providers.module.ts` | `BILLS_ADAPTER` registered with real/mock factory |
| `apps/api/src/app.module.ts` | `BillsModule` + `DailyResetJob` wired in |

### Frontend

| File | Description |
|------|-------------|
| `apps/web/src/lib/bill-services.ts` | Canonical bill service definitions with Flutterwave/VTPass codes; all 11 DisCos (prepaid + postpaid = 22 biller options); §2.11 phone-prefix network detector |
| `apps/web/src/lib/api.ts` | Added `apiValidateBillCustomer`, `apiPayBill` |
| `apps/web/src/app/components/BillPaymentSheet.tsx` | Fully wired: real customer validation (debounced 600ms), auto-network detection for airtime/data, 6-digit PIN, live API call, wallet refresh on success |

---

## Invariants honoured

- **§2.4** — `payBill` is hard-coded to Bills & Utilities expense; no expense picker; service name = description
- **§2.9** — 6-digit PIN is the final gate on every bill payment; lockout applies
- **§2.10** — `validateCustomer` is required before PIN for cable, streaming, electricity, betting; airtime/data returns network name
- **§2.11** — Phone prefix auto-detection for airtime/data; manual network picker shown when detection is ambiguous
- **§2.12** — All 11 DisCos (22 biller options: prepaid + postpaid per DisCo) listed in biller-first order
- **§2.13** — Blocked message: "This action is blocked because the Bills & Utilities balance is insufficient."
- **§2.14** — All amounts as kobo BigInt through the API
- **§2.15** — `payBill` wraps ledger entry + expense balance update + Transaction record in one `$transaction`

---

## Tests

| Suite | Tests | Status |
|-------|-------|--------|
| `bills.service.test.ts` | 12 | Pass |
| `spend.service.test.ts` | 16 | Pass |
| `allocation.service.test.ts` | 8 | Pass |
| `expense-health.test.ts` | 8 | Pass |
| `auth.*.test.ts` | 15 | Pass |
| **Total** | **59** | **Pass** |

---

## Provider routing

| Category | Provider |
|----------|----------|
| airtime | Flutterwave |
| data | Flutterwave |
| cable (DSTV, GOtv) | Flutterwave |
| streaming (Netflix) | Flutterwave |
| electricity (all 11 DisCos) | Flutterwave |
| betting (Bet9ja, SportyBet, 1xBet) | VTPass |

---

## What's deferred

| Item | Deferred to |
|------|-------------|
| Recurring bill auto-pay cron job (auto-pay flag exists, cron not wired) | Phase 6 / Phase 8 |
| `RecurringBill` CRUD endpoints | Phase 6 |
| Transfer settlement webhook (`transfer.success` / `transfer.failed`) | Phase 4 follow-up |
| GOtv added to mockBillServices in mockData.ts (frontend demo mode) | Optional cleanup |

---

## How to roll back

1. Remove `BillsModule` from `AppModule`
2. Remove `DailyResetJob` from `JobsModule`
3. Revert Prisma schema to remove `RecurringBill` model and its User/Expense relations

---

## Phase 5 entry criteria

- [ ] Phase 4 staging demo signed off
- [ ] KYC Level 2 fields (address, NOK, employment) designed
- [ ] BVN / liveness / face-match provider (Smile Identity) sandbox access confirmed
