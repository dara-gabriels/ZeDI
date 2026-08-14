# ZeDI — Discovery Document
**Date:** 2026-04-16 | **Phase:** Pre-Phase-0 | **Author:** ZeDI Engineering

---

## 1. Product Invariants Extracted

### Control rule (non-negotiable)
- `Wallet → Allocate → Expense → Spend`. There is no direct-spend-from-wallet path.
- Every outbound money movement debits an **expense envelope**. Wallet has no `/pay` endpoint.
- Spend blocked if expense balance < amount or daily limit exceeded. No silent auto-top-up.

### System-managed expenses (automated, non-deletable)
- **Tree** — always present as an expense category; cannot be deleted; users allocate from it to members.
- **Bills & Utilities** — all bill payments (airtime, data, cable, electricity, streaming, betting) hard-code to this category; no category picker, no description field required.

### Bills UX rules
- Electricity: Biller (DisCo + prepaid/postpaid) → Meter number → Name confirmation → Amount → PIN.
- Airtime/data: phone number → auto-detect network (MTN/Airtel/Glo/9mobile) → fallback picker if ambiguous.
- All bill payments: expense category is always Bills & Utilities — never ask the user to choose.

### PIN & security
- 6-digit PIN (Argon2id + server-side pepper) is the **final step** of every money movement.
- Biometric substitutes PIN only if `biometric_enrolled = true` and device is `trusted`.
- NUBAN name enquiry required and shown before PIN step on any bank transfer.
- PIN never logged, never in error messages, never transmitted except over TLS.

### Rewards
- Referrals pay **commission on referred user's transactions for 365 days** (0.5% default), not a flat ₦ bounty. The ₦2,500 flat figure in mockData is **wrong** and must not carry forward to the backend.
- Cashback: 5% on bill payments, capped per month.
- Rewards redeem into `wallet.unallocated_balance`; user must then allocate to spend.

### Savings
- Every plan names a **maturity date** and a **linked expense**. On maturity, funds flow to that expense — not to the wallet.
- If no expense is linked, system creates a virtual "Savings Destination" expense automatically.
- `auto_renew = true` restarts the cycle immediately at maturity.

### Agent
- Default mode: `suggest-only`. Agent never executes without explicit user approval.
- Automations are opt-in per capability (three checkboxes), not a master switch.
- Every automated action stores `before_state`, `after_state`, `reversible`, `expires_at`.
- Reversibility window: 24h default, configurable.

### Money representation
- **All amounts in integer kobo on the backend** (BIGINT). `₦1 = 100 kobo`.
- The `packages/money/` package is the only place that converts between display strings and kobo.
- Float arithmetic for money is a bug.

### KYC gating
- Level 0: read-only. Level 1 (phone OTP + email OTP + NIN): wallet + low caps.
- Level 2 (+address + DOB + next-of-kin): bill payments, Tree activation, higher caps.
- Level 3 (+BVN + Gov ID + liveness + face match + PEP): full wallet, max caps.
- Every API endpoint declares `min_kyc_level`; violation → `403 KYC_LEVEL_REQUIRED`.

---

## 2. Open Questions

| # | Question | Impact |
|---|----------|--------|
| 1 | Activity bonus mechanism: client said "maybe qualifies them for credit" but no concrete rule defined. | Rewards schema may need a `bonus_type` field; hold off on credit eligibility wiring. |
| 2 | Wireframe shows "Fund Wallet" CTA on Wallet screen; brief §2.2 says primary CTA is "Spend". Does Wallet screen keep a secondary "How to fund" info card, or is fund-wallet entirely removed? | Home + Wallet screen copy. |
| 3 | mockData bills (Netflix) are currently filed under `Entertainment`, not `Bills & Utilities`. Are existing FE mocks to be corrected before backend wiring, or left for the wiring phase? | Scope of Phase 2 FE cleanup. |
| 4 | Tree members without ZeDI accounts: `member_name` only (non-account path). What triggers the transition to a full sub-user once they sign up? Auto-link by phone/UUID? | `tree_members` schema and Phase 7 logic. |
| 5 | Electricity DisCo list in mockData covers 9 DisCos; brief §2.12 lists 13. Which is authoritative for launch? | `mockBillServices` to be updated; provider config table. |
| 6 | Referral commission cap per month: brief says configurable — what is the initial cap? | `referrals` table and `ReferralCommissionService`. |

---

## 3. Assumptions

1. **Stack confirmed as recommended**: NestJS + Fastify (backend), PostgreSQL 16 (Neon for dev), Drizzle ORM for ledger tables, Redis (Upstash), BullMQ. ADR-001 will document any deviations.
2. **Monorepo restructure** (`src/` → `apps/web/src/`) requires human approval before any file moves (§5, §21).
3. **Bills & Utilities** and **Tree** are seeded as system expenses on user account creation; they cannot be deleted via any API path.
4. The frontend React/Vite app is feature-complete with mock data and must remain runnable at every commit during backend migration.
5. All amounts in mockData are in **Naira display values**; they will be stored as kobo × 100 in the real schema.
6. NIN is stored as a hash only — raw NIN never persists in any table or log.
7. `docs/adr/`, `docs/runbooks/`, and `docs/api/` directories will be created in Phase 0.
8. Spending description field is **removed** from the spend flow; the expense category name serves as the description.

---

*Pause for review before proceeding to §20 step 2 (write ENGINEERING.md).*
