# Changelog

All notable changes to this project are documented here. Format loosely follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). This project doesn't yet have tagged
releases — everything below is grouped by rebuild phase instead, with pointers to the detailed
write-up for each. See `docs/rebuild-plan/00-MASTER-ROADMAP.md` for phase sequencing and
current status, and `docs/ARCHITECTURE.md` for the system-level picture these changes produced.

## [Unreleased]

### Phase 3.0 — Worker/API process split
- Fixed: background job processing (daily reset, reconciliation, savings maturity, agent
  suggestions, agent automation) ran entirely inside the API process; the dedicated worker
  container did nothing real. Split `AgentAutomationJob` into `AgentAutomationQueue`
  (API-side, enqueue-only) and `AgentAutomationProcessor` (worker-only); the other four job
  classes now run only in the worker process.
- Fixed: `shared/money`, `shared/shared-types`, `shared/ledger` had no real build pipeline
  (`main` pointed at raw TypeScript source, configured for bundler-mode resolution) — never
  previously exercised because nothing crossed a package boundary at runtime. Added real
  `build` scripts and compiled `dist` output; `@zedi/api` gained a proper `exports` map.
- Improved: removed 3 `forwardRef()` circular-dependency workarounds between `AgentModule`,
  `WalletModule`, and `ProvidersModule` — a side effect of the queue/processor split, not a
  separate change.
- See `docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md`.

### Phase 2 — Nigeria-fit resilience (provider failover)
- Added: automatic failover for transfers (Paystack → Korapay), bills (Flutterwave → VTpass,
  scoped to airtime/data/cable), NIN verification (Dojah → VerifyMe), and SMS/OTP
  (Termii → Sendchamp). Each gated behind its own `*_FAILOVER_ENABLED` flag, defaulting off.
- See `docs/rebuild-plan/11-PHASE-2-TRANSFER-FAILOVER.md` and
  `docs/rebuild-plan/12-PHASE-2-BILLS-NIN-SMS-FAILOVER.md`.

### Phase 0.5 — Tree spend attribution & rewards earning triggers
- Fixed: spending from the shared "Tree" expense never attributed the spend to a specific
  member, so per-member remaining-balance tracking was permanently stuck at the allocated
  amount. `treeMemberId` is now required for Tree spends.
- Fixed: `RewardsService.recordBillCashback`/`recordReferralCommission` existed and worked in
  isolation but were never actually called from any real payment flow — cashback and referral
  commissions never accrued. Wired into `BillsService`/`SpendService`'s success paths.
- See `docs/rebuild-plan/08-PHASE-0-5-TREE-REWARDS-WIRING.md`.

### Feature verification pass
- Audited Tree, Spend, Allocation, Savings, Expenses, Agent, and Promotions against the actual
  running code rather than documentation claims. Found and fixed additional TOCTOU races in
  `BillsService.payBill`, `SavingsService.contribute`/`cancel`, and two `AgentService` execute
  methods — same bug class as Phase 0, in places Phase 0 didn't reach.
- See `docs/rebuild-plan/07-FEATURE-VERIFICATION.md`.

### Phase 1 — Containers, CI, frontend wiring
- Added: Dockerfiles for all four services, a production `docker-compose.yml`, and a GitHub
  Actions CI pipeline (lint, typecheck, test, build).
- Added: frontend support for savings maturity payout preference (wallet vs. expense),
  Tree member picker in the spend flow, and the new agent suggestion type's rendering.
- See `docs/rebuild-plan/02-PHASE-1-CONTAINERS-CI.md` and
  `docs/rebuild-plan/09-PHASE-1-FRONTEND-WIRING.md`.

### Phase 0 — Money-safety correctness
- Fixed: six independent TOCTOU races across `allocation.service.ts`, `spend.service.ts`, and
  related money-movement paths — a balance check and its corresponding decrement were separate
  steps rather than one atomic conditional update, allowing concurrent requests to drive a
  balance negative.
- Fixed: `SpendService` called the payment provider before writing any database record of the
  attempt — a crash between those two steps meant money could move with no record of it.
  Reordered to reserve funds atomically first, then call the provider.
- Fixed: webhook signature verification checked a `JSON.stringify()` reconstruction of the
  parsed request body instead of the true raw bytes the provider signed.
- See `docs/rebuild-plan/01-PHASE-0-MONEY-SAFETY.md`.

### Documentation
- Added `docs/ARCHITECTURE.md` — full system + DevOps architecture reference, including a
  consolidated, continuously-updated list of known architectural debt.
- Added this rebuild's full phase-by-phase history under `docs/rebuild-plan/`.

---

## Prior history

This codebase's feature build-out (Tree, Savings, Bills, Agent suggestions, Rewards, admin
console) predates this rebuild and is recorded in `docs/reports/PHASE_*.md`. Those reports'
"production ready" and test-coverage claims were found, during this rebuild's Phase 0 audit,
to not match the actual repository state at the time — treat them as a record of feature
history, not verified status. The `[Unreleased]` entries above are what's actually been
independently verified against running code.
