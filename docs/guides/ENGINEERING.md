# ZeDI — Engineering Guide

Read the full brief in `ZEDI_BUILD_PROMPT.md.pdf` before writing any code.
Read `docs/DISCOVERY.md` for extracted invariants, open questions, and assumptions.

---

## §0 — How to work

1. **Investigate before you build.** Read `README.md`, `IMPLEMENTATION_SUMMARY.md`,
   `src/imports/pasted_text/*.md`, and `src/app/lib/mockData.ts` (or their post-restructure
   equivalents) before touching code. The client's voice-note transcripts encode product rules
   that override any assumption you'd make from the code alone.

2. **Keep `ENGINEERING.md` up to date.** Encode the invariants in §2 below
   so all engineers inherit them. Update it when decisions change.

3. **Plan in phases. Do not attempt the whole system in one pass.** Follow the phased plan in
   §17 below. At the end of each phase, produce a `PHASE_N_REPORT.md` with what shipped,
   what was deferred, and the next phase's entry criteria.

4. **Ask before destructive change.** You may freely refactor within your own work. Before
   renaming, moving, or deleting files authored by the original team (anything currently in
   `Zedi pay/src/`), stop and ask.

5. **Never break the frontend build.** The existing React app must continue to run at every
   commit. If a backend change requires a frontend API adjustment, ship them together.

6. **No silent mocks in production paths.** If you mock a provider, gate it behind
   `NODE_ENV !== 'production'` and throw loudly if reached in prod.

7. **Money code has a higher bar.** Every money-moving function needs:
   (a) an idempotency key, (b) a double-entry ledger write, (c) a unit test,
   (d) an integration test with the provider sandbox, (e) a reversal path.

8. **Show reasoning in PRs.** Each phase is a PR. The description must cover: what changed,
   why, what's tested, what's not, and how to roll back.

---

## §2 — Non-negotiable product invariants

Violating any of these is a product bug, not a minor regression.

### 2.1 The control rule

```
Wallet → Allocate → Expense → Spend
```

- Wallet funds **cannot be spent directly.** Every outbound money movement debits an
  **expense envelope**, never the wallet's unallocated pool.
- To move money from wallet → expense, user must explicitly allocate (fixed ₦ amount or
  % of unallocated balance).
- If an expense has insufficient balance, the spend is blocked with a clear reason. Do **not**
  auto-top-up from wallet unless the user has explicitly enabled that automation permission.

### 2.2 Wallet is funded via virtual account, not cards

- Every user is issued a **dedicated virtual account number** (NUBAN) at signup via Paystack
  DVA (fallback: Monnify).
- The Home and Wallet screens show this number with one-tap copy. The primary CTA is
  **"Spend"**, not "Fund Wallet".
- Incoming bank transfers credit `wallet.unallocated_balance` via the provider's webhook.

### 2.3 Tree is an expense, not a separate module

- "Tree" (delegated spending) is an **automated, non-deletable expense category.** It shows
  up alongside Food, Transport, etc. in the expense list.
- Users add tree members (name + relationship + allocation) and allocate from the Tree expense.
- A user can also receive allocations from others (reverse tree): modelled as `tree_allocators`.
- Tree members do **not** automatically have their own ZeDI account.

### 2.4 Bills belong under expenses

- All bill payments (Netflix, DSTV, airtime, data, electricity, Bet9ja, etc.) debit the
  **Bills & Utilities** expense. Never wallet, never unallocated.
- The spend flow for bills does **not** ask the user to pick an expense category — it is
  hard-coded to Bills & Utilities.
- The spend flow for bills does **not** ask for a description — the service name is the
  description.
- Bills & Utilities is a **system-created, non-deletable** expense (like Tree), seeded on
  account creation.

### 2.5 Agent: suggest-only by default; every automation reversible

- Default mode: `suggest-only`. The agent produces suggestions the user must explicitly approve.
- Automations are opt-in **per capability** (checkboxes, not a single master switch):
  - Auto-allocate incoming funds
  - Auto-fund bills before due date
  - Auto-pay verified subscriptions
- Every automated action must record: reason, impact (before/after wallet state), reversibility
  flag, reversal deadline.
- If `reversible = true`, the user must have a one-tap "undo" path for a defined window
  (default 24h, configurable).
- The agent must never execute a money movement whose reversibility flag is `false` without
  explicit per-action confirmation.

### 2.6 Red-zone expense health

Computed server-side on every allocation/spend and cached per expense:

```
pct_spent    = spent_this_period / (spent_this_period + balance)   # 0..1
pct_elapsed  = days_since_start / allocation_period_days            # 0..1, clamped

if pct_spent >= 0.70:                health = 'critical'  # red zone
elif pct_spent - pct_elapsed >= 0.20: health = 'warning'  # spending 20%+ faster than time
else:                                 health = 'healthy'
```

Surface health via colour and badge on expense cards. Also surface a **suggested daily spend**
for warnings: `balance / max(1, days_remaining_in_period)`.

### 2.7 Savings plans are linked to a destination expense

- Every savings plan names a **maturity date** and a **linked expense**.
- On maturity, funds flow **directly into the linked expense**, not the wallet.
- If the user wants an unlinked goal, create a virtual "Savings Destination" expense
  automatically on plan creation.
- If `auto_renew = true`, a new cycle starts immediately at maturity with the same cadence.

### 2.8 Rewards: referral commission, not flat bounty

- Referrals do **not** pay a fixed ₦ per signup. They pay a **commission on the referred
  user's transactions for 365 days** from their first successful spend.
- Commission rate: default 0.5% of transaction volume (configurable per cohort).
- Cashback: default 5% on bill payments, capped per month.
- Redemption credits `wallet.unallocated_balance`; user must then allocate to spend.
- **The ₦2,500 flat referral figure in `mockData.ts` is a display mock only. Do not carry
  this to the backend schema or commission calculation logic.**

### 2.9 PIN is the final step of every money movement

- 6-digit PIN (Argon2id, m=65536, t=3, p=4, server-side pepper from KMS) is required as
  the **final confirmation** for every outbound transaction.
- Biometric can substitute for PIN only if `biometric_enrolled = true` and device is `trusted`.
- PIN is **never** logged, **never** in error messages, **never** transmitted except inside
  POST body over TLS.
- PIN failures: exponential backoff, lock after 5 consecutive fails in 30 min, unlock via
  email OTP + NIN last-4.

### 2.10 Name confirmation before transfers

- Every outbound transfer to an external bank account must perform a **NUBAN name enquiry**
  and show the resolved account name before the PIN step. If name enquiry fails or returns
  low confidence, block the transfer.
- Same principle for bills: validate the customer ID (meter number, smartcard, phone, email)
  with the biller and show the resolved name before the PIN step.

### 2.11 Airtime network auto-detection

- Airtime flow detects MTN / Airtel / Glo / 9mobile from the phone prefix.
- If detection is ambiguous or the number is ported, show a network picker inline — do not
  fail the flow.

### 2.12 Electricity: biller first, then meter

- Electricity flow order: **Biller (DisCo + prepaid/postpaid) → Meter number → Name
  confirmation → Amount → PIN.**
- DisCos to support at launch: Ikeja Electric (prepaid/postpaid), Eko Electric, Abuja
  Electric (AEDC), Ibadan Electric (IBEDC), Port Harcourt Electric (PHED), Kano Electric
  (KEDCO), Enugu Electric (EEDC), Jos Electric (JED), Kaduna Electric, Benin Electric
  (BEDC), Yola Electric (YEDC). *(Note: mockData covers 9 of these; complete to 13 per
  brief §2.12 before Phase 4 ships.)*

### 2.13 Language & copy

Use: *"Allocate money"*, *"Spend from expense"*, *"This action is blocked because…"*,
*"Suggested by ZeDI Agent"*.

Never use: *"Use wallet to pay"*, *"Instant spend now"*, *"Quick cash"*, *"Buy now pay
later"* (outside the gated credit module).

### 2.14 Money storage rule

- Store every amount as **BIGINT in kobo**. Never float, never numeric-with-decimals in
  application code.
- `₦1 = 100 kobo`. The `packages/money/` package is the only place that converts between
  display strings ("₦1,234.56") and integer kobo.
- All amounts in the existing `mockData.ts` are Naira display values and must be multiplied
  by 100 before insertion into any real database.

### 2.15 Double-entry ledger rule

- No balance field is ever written except through a function that simultaneously writes a
  balanced pair (or set) of ledger entries in the same DB transaction.
- Nightly reconciliation job verifies:
  `sum(ledger_entries WHERE account = 'wallet_unallocated') == wallets.unallocated_kobo`
  per user. Discrepancy → page on-call.

---

## §17 — Phased delivery plan

Each phase ends with a tagged PR, a `PHASE_N_REPORT.md`, and a staging demo link.

| Phase | Name | Key deliverables |
|-------|------|-----------------|
| **0** | Foundations | Monorepo restructure, `ENGINEERING.md`, ADRs for stack picks, CI pipeline, docker-compose for local, base NestJS app with healthcheck, Postgres + Redis containers, Sentry + OTel wired. |
| **1** | Identity core | Signup, phone + email OTP (Termii, Resend), password + PIN, JWT issuance + rotation, device binding, `users` + `user_profiles` + `sessions` + `devices`. NIN verification (Dojah), Level-1 KYC gate. Ship login from existing FE login screen. |
| **2** | Wallet & ledger | Virtual account provisioning (Paystack DVA), webhook handler, ledger tables, `AllocationService`, expenses CRUD, wallet balance derivation + nightly reconciliation. FE Home + Wallet + Expenses wired. |
| **3** | Spend core | NUBAN name enquiry, Paystack Transfer integration, idempotent spend service, PIN verification in-flow, daily/total limits, red-zone engine, activity history. FE SpendSheet + ExpenseDetail wired. |
| **4** | Bills | Flutterwave Bills integration: airtime (network auto-detect), data, cable (DSTV/GOtv), streaming (Netflix), electricity (full DisCo list with biller-first ordering + name confirmation), betting (Bet9ja via VTPass). Recurring bills + auto-pay (flag off by default). FE BillPaymentSheet wired. |
| **5** | KYC Levels 2 & 3 | Address, Next of Kin, Employment (Level 2). BVN, Liveness, Face match (Smile Identity), PEP screening (Prembly) (Level 3). Limit adjustments on level-up. FE KYC flows wired. |
| **6** | Savings plans | Plans CRUD, contribution scheduler, maturity cron, destination-expense transfer, auto-renew. FE Plans + CreateSavingsPlanSheet wired. |
| **7** | Tree | Add/edit tree members, tree-as-expense enforcement, tree allocations, reverse (allocators), pause/resume. FE TreeSheet wired. |
| **8** | Agent | Suggestion engine (v1 rules-based), permissions, action executor, reversal within 24h, explainability records. FE Agent + AgentSettings wired. |
| **9** | Rewards & referrals | Referral codes, 365-day commission window, cashback on bills, redemption into wallet.unallocated. FE RewardsSheet wired. |
| **10** | Analytics & notifications | Activity analytics aggregation, weekly bars, pie breakdown, period filters. In-app + email + SMS notifications. FE Activity analytics + NotificationsScreen wired. |
| **11** | Connections & social links | Connection requests + multi-party confirmation, OAuth for LinkedIn/X/Instagram/Upwork. FE profile screens wired. |
| **12** | Settings & support | Session management, PIN change, device binding controls, biometric enrolment, support tickets. FE settings + support wired. |
| **13** | Admin console | Internal Next.js app: KYC review queue, dispute handling, limit overrides, user impersonation (read-only with full audit), AML case management. Separate auth (Google SSO) with role-based access. |
| **14** | Observability & reliability | Full dashboards, alerts wired to PagerDuty/Opsgenie, runbooks exercised, chaos tests, load tests, DR drill. |
| **15** | Hardening | External pentest findings, compliance pack (CBN submission checklist, NDPR audit), bug bash, release gate. |

### Phase 0 entry criteria (current)
- [x] `docs/DISCOVERY.md` produced (§20 step 1 complete)
- [ ] `ENGINEERING.md` written at repo root (§20 step 2 — this file)
- [ ] `docs/adr/001-stack.md` written (§20 step 3)
- [ ] Monorepo restructure dry-run proposed as PR description (§20 step 4) — **wait for human approval before moving files**
- [ ] Human approves → execute Phase 0 and open first PR (§20 step 5)

---

## §21 — When to ask vs when to proceed

**Ask a human before:**
- Moving existing files (anything in `Zedi pay/src/`)
- Picking a stack that deviates from §4 recommendations
- Contacting a provider's sandbox
- Changing an invariant in §2
- Modifying KYC gates or transaction caps
- Touching the ledger schema after Phase 2 ships
- Shipping anything that moves real money in prod

**Proceed without asking when:**
- Writing new code inside the monorepo scaffold you created
- Adding tests
- Improving docs
- Refactoring your own recent code
- Wiring a frontend screen to an already-built endpoint
- Adding telemetry
- Adding a feature flag

---

*When in doubt: re-read `ZEDI_BUILD_PROMPT.md.pdf` §2. If still in doubt: stop and ask.*
