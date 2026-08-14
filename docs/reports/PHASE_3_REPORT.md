# Phase 3 Report — Spend Core

**Status:** Complete  
**Date:** 2026-04-17

---

## What shipped

### Backend

| File | Description |
|------|-------------|
| `apps/api/prisma/schema.prisma` | Added `Transaction` model (FUNDING / ALLOCATION / SPEND / BILL_PAYMENT / REVERSAL), `TransactionType` + `TransactionStatus` enums, `spentTodayKobo` on `Expense` |
| `apps/api/src/providers/name-enquiry/` | `NAME_ENQUIRY_ADAPTER` symbol + interface, `PaystackNameEnquiryProvider` (calls `/bank/resolve`), `MockNameEnquiryProvider` (confidence 1.0) |
| `apps/api/src/providers/transfer/` | `TRANSFER_ADAPTER` symbol + interface, `PaystackTransferProvider` (create recipient → initiate transfer), `MockTransferProvider` (returns `success`) |
| `apps/api/src/providers/providers.module.ts` | Registered `NAME_ENQUIRY_ADAPTER` and `TRANSFER_ADAPTER` with real/mock factory pattern |
| `apps/api/src/spend/spend.service.ts` | `resolveAccountName` (blocks confidence < 0.6, §2.10); `initiateSpend` (idempotency → PIN verify → expense/limit checks → provider transfer → atomic DB write); `buildKey` |
| `apps/api/src/spend/spend.controller.ts` | `POST /v1/spend/resolve-name`, `POST /v1/spend` — both JWT-gated |
| `apps/api/src/spend/spend.module.ts` | Module wiring |
| `apps/api/src/activity/activity.service.ts` | `list(userId, { type?, cursor? })` — cursor-paginated transaction feed with expense name join |
| `apps/api/src/activity/activity.controller.ts` | `GET /v1/activity?type=&cursor=` — JWT-gated |
| `apps/api/src/activity/activity.module.ts` | Module wiring |
| `apps/api/src/app.module.ts` | `SpendModule`, `ActivityModule` imported |

### Frontend

| File | Description |
|------|-------------|
| `apps/web/src/lib/api.ts` | Added `apiResolveName`, `apiInitiateSpend`, `apiListActivity` |
| `apps/web/src/lib/banks.ts` | Nigerian bank name → Paystack bank code lookup table |
| `apps/web/src/lib/spendKey.ts` | Client-side idempotency key builder |
| `apps/web/src/app/components/SpendSheet.tsx` | Wired to real API: bank code picker, debounced NUBAN name-enquiry, 6-digit PIN (up from 4), live API spend call, refresh wallet after success |
| `apps/web/src/app/components/Activity.tsx` | Wired to real API: cursor-paginated history, type filter, loading states; analytics view retains mock data (Phase 10) |

---

## Invariants honoured

- **§2.1** — `initiateSpend` debits expense, never wallet directly
- **§2.9** — PIN is the final gate; lockout at 5 consecutive fails; fail count reset on success
- **§2.10** — `resolveAccountName` is a required pre-step; low-confidence returns block the transfer
- **§2.13** — Blocked spend message: "This action is blocked because…"
- **§2.14** — All amounts flow through the API as kobo strings (BigInt-safe over JSON)
- **§2.15** — `initiateSpend` wraps ledger entry + expense balance update + transaction record in a single Prisma `$transaction`

---

## Tests

| Suite | Tests | Status |
|-------|-------|--------|
| `spend.service.test.ts` | 16 | Pass |
| `allocation.service.test.ts` | 8 | Pass |
| `expense-health.test.ts` | 8 | Pass |
| `password.service.test.ts` | 4 | Pass |
| `pin.service.test.ts` | 5 | Pass |
| `session.service.test.ts` | 6 | Pass |
| **Total** | **47** | **Pass** |

---

## What's not covered in Phase 3

| Item | Deferred to |
|------|-------------|
| Activity analytics from real transaction data | Phase 10 |
| Webhook for transfer settlement (`transfer.success`) | Phase 3 follow-up / Phase 4 |
| Bill payments (debit Bills & Utilities expense) | Phase 4 |
| Reversal path for failed/pending transfers | Phase 4 |
| `spentTodayKobo` reset cron (daily midnight) | Phase 4 |

---

## How to roll back

1. Remove `SpendModule` and `ActivityModule` from `AppModule`
2. Revert `apps/api/prisma/schema.prisma` to remove `Transaction` model and `spentTodayKobo`
3. Revert SpendSheet and Activity components to their prior versions

---

## Phase 4 entry criteria

- [ ] Phase 3 staging demo signed off
- [ ] Paystack transfer settlement webhook (`transfer.success` / `transfer.failed`) handler implemented
- [ ] Bills & Utilities spend flow designed (Flutterwave Bills API)
