# ZeDI — System Architecture

**Audience:** engineers joining the project, and anyone making infrastructure decisions.
**Status:** reflects the actual codebase as of this rebuild pass, not aspirational design —
where current state and target state diverge, both are shown explicitly. Diagrams are Mermaid;
they render natively on GitHub and most markdown viewers.

---

## 1. Architectural principles

These aren't aspirational — they're enforced in code, verified during this rebuild:

1. **Kobo-integer money, one conversion boundary.** All money is a `bigint` count of kobo.
   Naira-string conversion happens only at the presentation edge (`@zedi/money`, though see
   §9.3 — it's under-adopted in the backend today-10-08-26).
2. **Double-entry ledger is the source of truth; balance columns are a cache.**
   `LedgerAccount`/`LedgerTransaction`/`LedgerEntry` record every money movement as a
   DEBIT/CREDIT pair. `Wallet.unallocatedKobo`, `Expense.balanceKobo`, etc. are fast-read
   projections of the same facts, not independent state.
3. **Atomic conditional updates for every balance mutation.** No code path reads a balance,
   checks it in application logic, and writes a new value as a separate step — see §5 for why
   and how this is enforced.
4. **Reserve before calling an external provider, never after.** Money-movement flows write a
   `PENDING` transaction row (with funds already reserved) *before* calling a payment provider,
   not after — a crash between "provider call succeeded" and "we recorded it" is a
   reconciliation nightmare that this ordering prevents by construction.
5. **PII lives in a separate, encrypted table.** `UserPii` (NIN/BVN/Gov ID, AES-256-GCM) is
   never joined into general queries by default — see §7.
6. **Provider access is behind an interface, per capability.** Every external integration
   (transfer, bills, NIN, name-enquiry, virtual account, SMS, email, identity) has an adapter
   interface with a mock and at least one real implementation, switched by environment — this
   is what makes the Phase 2 failover work (§9.2) additive rather than a rearchitecture.

---

## 2. System context

```mermaid
C4Context
  title ZeDI — System Context

  Person(user, "ZeDI User", "Budgets and spends via envelope model")
  Person(agent, "Support/Ops Agent", "Reviews KYC, handles tickets")

  System(zedi, "ZeDI (Zedi Pay)", "Envelope-budgeting fintech app")

  System_Ext(paystack, "Paystack", "Virtual accounts, name-enquiry, transfers (primary)")
  System_Ext(korapay, "Korapay", "Virtual accounts, transfers (fallback, Phase 2)")
  System_Ext(flutterwave, "Flutterwave", "Bill payments")
  System_Ext(termii, "Termii", "SMS/OTP delivery")
  System_Ext(dojah, "Dojah", "NIN/BVN identity verification")
  System_Ext(resend, "Resend", "Transactional email")

  Rel(user, zedi, "Uses", "HTTPS")
  Rel(agent, zedi, "Administers", "HTTPS")
  Rel(zedi, paystack, "Moves money, resolves names", "HTTPS + webhooks")
  Rel(zedi, korapay, "Transfer fallback", "HTTPS")
  Rel(zedi, flutterwave, "Pays bills", "HTTPS")
  Rel(zedi, termii, "Sends OTPs", "HTTPS")
  Rel(zedi, dojah, "Verifies identity", "HTTPS")
  Rel(zedi, resend, "Sends email", "HTTPS")
```

---

## 3. Container view

```mermaid
C4Container
  title ZeDI — Containers (current state)

  Person(user, "User")
  Person(agent, "Support Agent")

  Container_Boundary(zedi, "ZeDI") {
    Container(web, "Web Frontend", "React + Vite", "Wallet, expenses, spend, savings, Tree, agent suggestions")
    Container(admin, "Admin Console", "Next.js", "KYC review, support tickets, user management — no financial-feature surfaces (§6.4)")
    Container(api, "API", "NestJS + Fastify", "All business logic, HTTP + webhooks; also runs BullMQ Workers in-process today (§8 — a known gap)")
    Container(worker, "Worker", "BullMQ + Node", "Built and containerized (Phase 1) but not yet doing real work (§8)")
    ContainerDb(pg, "PostgreSQL", "RDS-target", "Ledger, users, expenses, savings, Tree, agent, rewards")
    ContainerDb(redis, "Redis", "ElastiCache-target", "BullMQ queues, rate-limit counters, sessions")
  }

  Rel(user, web, "HTTPS")
  Rel(agent, admin, "HTTPS")
  Rel(web, api, "HTTPS/JSON", "/v1/*")
  Rel(admin, api, "HTTPS/JSON")
  Rel(api, pg, "Prisma")
  Rel(api, redis, "BullMQ, rate limiting")
  Rel(worker, redis, "BullMQ (currently idle — see §8)")
  Rel(worker, pg, "Prisma (currently idle)")
```

---

## 4. Backend module map

27 modules under `backend/api/src/`. Grouped by concern, not alphabetically — this is the
shape that matters for understanding data flow:

```
Money movement (the money-safety-critical core, §5)
  wallet/          — allocation (allocate/deallocate), inbound-deposit crediting, webhooks
  spend/           — spend from an expense (incl. Tree attribution)
  bills/           — bill payments (own reservation flow, same pattern as spend/)
  savings/         — contribute, cancel, maturity routing (expense/wallet/auto-create)
  tree/            — shared "Tree" expense, per-member sub-ledger, incoming allocations
  expenses/        — expense category CRUD, system-expense bootstrap (Tree, Bills & Utilities)

Ledger & shared primitives
  (shared/money, shared/ledger — workspace packages, see §9.3 for an adoption gap)

Identity & access
  auth/            — signup/login, JWT, PIN, WebAuthn
  kyc/             — tiered KYC, identity verification
  otp/             — OTP send/verify (Termii-backed)
  user/            — profile, PII access

Automation & intelligence
  agent/           — suggestion generation/approval/reversal + automatic auto-allocate/auto-fund-bills
  jobs/            — daily reset, reconciliation, savings maturity, agent-suggestion generation (cron-style, §8)
  notifications/   — in-app + push notification records

Growth & support
  rewards/         — cashback, referral commissions, redemption (§ — earning triggers wired in Phase 0.5)
  support/         — tickets
  connections/     — social/external account links
  admin/           — admin-console-facing endpoints

Platform
  config/          — Zod-validated env schema
  prisma/          — DB client (global module)
  redis/           — Redis client (global module)
  providers/       — every external integration, one adapter interface per capability (§9.2)
  health/          — liveness/readiness (DB, Redis, memory)
  telemetry/       — Sentry, OTel, request logging/metrics interceptors
  common/          — decorators, guards, filters shared across modules
  activity/        — audit log
  analytics/       — usage analytics
  dev/             — dev-only utilities, excluded from production builds
```

---

## 5. The money-safety pattern (architectural, not incidental)

Every balance mutation in this codebase follows one pattern, applied identically across
`allocation.service.ts`, `spend.service.ts`, `bills.service.ts`, `tree.service.ts`,
`savings.service.ts`, and `agent.service.ts` (six independent call sites, same shape — this
consistency is what made it possible to fix as a pattern rather than six bespoke bugs during
this rebuild):

```mermaid
sequenceDiagram
    participant Caller
    participant Service
    participant DB as Postgres (single transaction)
    participant Provider as External Provider

    Caller->>Service: initiate(amount, ...)
    Service->>DB: BEGIN
    Service->>DB: UPDATE balance SET x = x - amount WHERE id = ? AND x >= amount
    alt 0 rows affected
        DB-->>Service: insufficient funds
        Service->>DB: ROLLBACK
        Service-->>Caller: BadRequestException
    else 1 row affected
        Service->>DB: INSERT transaction (status = PENDING)
        Service->>DB: COMMIT
        Note over Service,DB: Funds are now reserved, durably, before anything external happens
        Service->>Provider: initiate transfer/payment
        alt provider confirms success
            Service->>DB: UPDATE transaction SET status = SUCCESS
        else provider confirms failure
            Service->>DB: BEGIN / credit balance back / UPDATE status = FAILED / COMMIT
        else provider call throws (timeout/network)
            Note over Service: Leave PENDING — reconciliation job resolves it later (§8)
        end
    end
```

**Why this shape, specifically:**
- The balance check and the decrement are the *same* atomic SQL statement
  (`UPDATE ... WHERE balance >= amount`), not a read-then-write pair. This is what closes the
  TOCTOU race that existed in all six call sites before this rebuild — see
  `docs/rebuild-plan/01-PHASE-0-MONEY-SAFETY.md` and `08-PHASE-0-5-TREE-REWARDS-WIRING.md` for
  the specific bugs this fixed.
- The provider call happens **after** the reservation commits, not before. A crash between the
  provider call and the DB write used to mean money could move with no record of it.
- Failure reverses the reservation atomically (credit back + status update in one transaction).
  A thrown/timeout error leaves the row `PENDING` deliberately — the reconciliation job is the
  source of truth for resolving that against the provider's own status API, rather than the
  request path guessing at an outcome it doesn't actually know.

**One exception worth naming:** `TreeService.recordIncomingAllocation` (money coming *in* from
a Tree member) does not yet follow this pattern — no ledger entries, no transaction wrapping.
Flagged in `07-FEATURE-VERIFICATION.md`, not yet fixed.

---

## 6. Data architecture

### 6.1 Core domain model (simplified — 31 Prisma models total)

```mermaid
erDiagram
    User ||--|| Wallet : has
    User ||--|| UserPii : has
    Wallet ||--o{ Expense : "funds via allocate"
    Expense ||--o{ Transaction : "spend/bill records"
    Expense ||--o{ TreeMember : "Tree expense only"
    User ||--o{ SavingsPlan : owns
    SavingsPlan }o--o| Expense : "linkedExpenseId (optional)"
    LedgerTransaction ||--|{ LedgerEntry : "DEBIT + CREDIT pair"
    LedgerEntry }o--|| LedgerAccount : posts-to
    User ||--o{ AgentSuggestion : receives
    AgentSuggestion ||--o| AgentAction : "approve creates"
    User ||--o{ ReferralUse : "as referrer or referred"
    User ||--o{ CashbackEvent : earns
```

### 6.2 Money representation

`bigint` kobo everywhere in the domain layer. Naira-string conversion is meant to happen only
at `@zedi/money`'s boundary (`koboToNairaString`) — **not consistently followed today**: the
backend formats money inline (`(Number(x) / 100).toFixed(2)`) in multiple services instead of
importing the shared package, which isn't even listed as a `backend/api` dependency. Low-risk,
low-effort cleanup, tracked in `01-PHASE-0-MONEY-SAFETY.md` §"one more finding."

### 6.3 Ledger vs. balance columns

`LedgerAccount` types in use: `wallet_unallocated`, `expense`, `savings_plan`, `external`. Every
money movement writes a debit/credit pair here. `Wallet.unallocatedKobo` / `Expense.balanceKobo`
/ `SavingsPlan.balanceKobo` are denormalized projections, updated in the *same* atomic
transaction as the ledger write (§5) — never independently.

---

## 7. Security architecture

- **AuthN**: JWT access + refresh (HttpOnly cookie for refresh), WebAuthn support, Argon2id for
  password and PIN hashing (separate peppers) with lockout after repeated PIN failures.
- **AuthZ**: `@MinKycLevel` decorator + guard gates money-movement endpoints by KYC tier —
  declarative, auditable, not scattered `if` checks.
- **PII isolation**: `UserPii` is a dedicated table, AES-256-GCM encrypted, with an in-schema
  comment warning against `SELECT *`. `PII_ENCRYPTION_KEY` is a single static env var today —
  Phase 3 target is KMS-backed rotation (§10.3), not yet built.
- **Webhook integrity**: HMAC-SHA512 (Paystack) / HMAC-SHA256 (Korapay) verified with
  `timingSafeEqual` against the **true raw request body**, captured via a custom Fastify
  content-type parser before JSON parsing — fixed during this rebuild; previously verified
  against a `JSON.stringify()` reconstruction of the parsed body, which isn't guaranteed to
  match the bytes actually signed.
- **Idempotency**: every money-movement write carries an idempotency key, enforced by a real DB
  unique constraint (not just an application-level pre-check) — this is what makes concurrent
  duplicate requests safe rather than just usually-safe.
- **Rate limiting**: `ThrottlerModule`, three tiers (global / login / OTP-send / PIN-verify),
  applied globally in `main.ts`.
- **Transport**: Helmet, CORS scoped to configured origins (`FRONTEND_URL`, `ADMIN_URL`), no
  wildcard.

---

## 8. Async/job architecture — fixed in Phase 3.0, unverified

**Status changed from the original finding below.** The topology gap this section originally
documented is now addressed in code — see
`docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md` for the full account, including what's
still **unverified** (this environment cannot run `pnpm install`/`tsc`/`node` to confirm any of
it actually boots — treat this as implemented-but-unproven until that doc's verification
checklist is run for real).

```mermaid
graph TD
    subgraph "API process"
        A[API HTTP handlers]
        AQ[AgentAutomationQueue\nenqueue-only, no Worker]
        A -->|"enqueueInboundDeposit()\n(was a direct method call)"| AQ
        AQ -->|Queue.add| R[(Redis)]
    end
    subgraph "Worker process — WorkerBootstrapModule"
        J1[DailyResetJob]
        J2[ReconciliationJob]
        J3[SavingsMaturityJob]
        J4[AgentGeneratorJob]
        J5[AgentAutomationProcessor]
        J1 & J2 & J3 & J4 & J5 -->|"Queue.add + Worker.process\nBOTH here now"| R
    end
```

**What changed:** `AgentAutomationJob` (the one class that couldn't move wholesale, because
`handleInboundDeposit` was a direct synchronous call from two webhook handlers) split into
`AgentAutomationQueue` (API-side, enqueue-only) and `AgentAutomationProcessor` (worker-only,
unchanged business logic, now dispatches on job name). The other four job classes
(`DailyResetJob`, `ReconciliationJob`, `SavingsMaturityJob`, `AgentGeneratorJob`) didn't move at
all — their files are untouched, byte-for-byte, and they're still provided by the same,
unmodified `JobsModule` they always were. What actually moved is `JobsModule`'s
**registration**: it's no longer imported by the API's `AppModule`, and is instead imported by
a new `WorkerBootstrapModule`, bootstrapped by `backend/worker`'s `main.ts` via
`NestFactory.createApplicationContext` — no HTTP listener, no Fastify/Helmet, just the
job-processing dependency graph. The distinction matters: this was a topology change (which
process instantiates the module graph), not a rewrite of the job classes themselves.

**Side effect, not the goal going in:** the three `forwardRef()` circular-dependency
workarounds involving `AgentModule` (with `WalletModule` and with `ProvidersModule`) all
disappeared as a natural consequence of the split — they existed solely because the old
combined class needed injecting from both sides. `AgentAutomationQueue` needs nothing but
Redis, so it lives in its own dependency-free module.

**What making the worker import NestJS modules from `@zedi/api` surfaced, and how it was
fixed:** this monorepo's shared packages (`shared/money`, `shared/shared-types`,
`shared/ledger`) had never actually been proven to resolve correctly in a compiled production
build — `main` pointed at raw `.ts` source with no build step, configured for
`moduleResolution: "bundler"` rather than the plain-Node CommonJS resolution `backend/api` and
`backend/worker` actually use. Neither package was ever imported at runtime before this change,
so the gap was invisible until the worker needed to cross a package boundary for real. Fixed
properly rather than routed around: each shared package gained a `tsconfig.build.json`
targeting CommonJS output and a real `build` script, with `main`/`types` now pointing at
compiled `dist/` output; `@zedi/api` gained `declaration: true` and a package.json `exports`
map exposing exactly one subpath (`./worker-bootstrap.module` — deliberately no root export,
since `@zedi/api` is an app, not a library); the worker went back to a proper multi-stage
Docker build compiling everything in dependency order, same shape as the other three services.
**Still genuinely unverified** — this environment cannot run `pnpm install`/`tsc`/`docker
build` to confirm any of it — but a wrong build order or bad export path now fails loudly at
`docker build` time rather than silently at container startup. See the linked doc's
verification checklist before trusting this in a real deployment.

---

## 9. Provider/integration architecture

### 9.1 Pattern

```mermaid
classDiagram
    class TransferAdapter {
        <<interface>>
        +initiate(req) TransferResult
    }
    class PaystackTransferProvider {
        +initiate(req) TransferResult
    }
    class KorapayTransferProvider {
        +initiate(req) TransferResult
    }
    class FailoverTransferProvider {
        -primary: PaystackTransferProvider
        -secondary: KorapayTransferProvider
        +initiate(req) TransferResult
    }
    class MockTransferProvider {
        +initiate(req) TransferResult
    }
    TransferAdapter <|.. PaystackTransferProvider
    TransferAdapter <|.. KorapayTransferProvider
    TransferAdapter <|.. FailoverTransferProvider
    TransferAdapter <|.. MockTransferProvider
    FailoverTransferProvider --> PaystackTransferProvider : tries first
    FailoverTransferProvider --> KorapayTransferProvider : falls back on throw only
```

Every capability (`transfer`, `bills`, `nin`, `name-enquiry`, `virtual-account`, `sms`, `email`,
`identity`) follows this shape: an interface, a mock, and at least one real implementation,
bound via a NestJS factory provider keyed on `NODE_ENV`. This is *why* Phase 2's failover work
was additive rather than invasive — the seam already existed, it just needed a second real
implementation and a router.

### 9.2 Failover — built for four of six capabilities

| Capability | Real providers | Failover? |
|---|---|---|
| Transfer | Paystack (primary), Korapay (secondary) | ✅ Built, config-gated off by default (`TRANSFER_FAILOVER_ENABLED`) |
| Bills | Flutterwave (primary), VTpass (secondary) | ✅ Built for airtime/data/cable, config-gated off (`BILLS_FAILOVER_ENABLED`) — electricity/streaming excluded pending live serviceID verification |
| NIN/identity | Dojah (primary), VerifyMe (secondary) | ✅ Built, config-gated off (`NIN_FAILOVER_ENABLED`) |
| SMS/OTP | Termii (primary), Sendchamp (secondary) | ✅ Built, config-gated off (`SMS_FAILOVER_ENABLED`) — response envelope not independently verified, needs a sandbox check before enabling |
| Name-enquiry | Paystack | ❌ Single provider |
| Virtual account | Paystack (primary), Korapay (secondary via factory) | Provider choice exists but not failover — factory picks one, doesn't route around failure |

See `docs/rebuild-plan/11-PHASE-2-TRANSFER-FAILOVER.md` and
`docs/rebuild-plan/12-PHASE-2-BILLS-NIN-SMS-FAILOVER.md` for the research and rationale behind
each. All four failover paths follow the same policy: fail over only on a thrown/network error
from the primary, never on a clean business-rejection result — see §5's pattern discussion for
why that distinction matters, and note it applies to provider selection too, not just balance
mutations.

### 9.3 A gap worth naming: shared money package isn't wired into the backend

`shared/money` and `shared/ledger` exist, are tested, and are **not imported anywhere in
`backend/api`** — not even listed as a dependency in `backend/api/package.json`. The backend
reimplements kobo→naira formatting inline instead. Doesn't violate correctness (the inline math
is right), but it's exactly the kind of drift a "single conversion boundary" principle (§1.1)
exists to prevent. Low-effort fix, not yet done.

---

## 10. DevOps / infrastructure architecture

### 10.1 Current state

```mermaid
graph LR
    subgraph "Local / CI (built, Phase 1)"
        D1[backend/api/Dockerfile] 
        D2[backend/worker/Dockerfile]
        D3[frontend/web/Dockerfile + Nginx]
        D4[frontend/admin/Dockerfile]
        CI[GitHub Actions CI\nlint → typecheck → test → build all 4 images]
    end
    subgraph "Not yet built"
        TF[Terraform: VPC, RDS, ElastiCache,\nECS Fargate, Secrets Manager, ECR]
        CD[CD: staging auto-deploy →\nmanual gate → production]
        OBS[OTel collector → APM,\nalerts wired to runbooks]
    end
    CI -.blocked on.-> TF
    TF --> CD
```

Containerization and CI exist and are verified by hand-trace (`02-PHASE-1-CONTAINERS-CI.md`).
Nothing past that is built yet — no cloud infrastructure, no automated deploy, no live
monitoring.

### 10.2 Target deployment topology (Phase 3, not yet executed)

```mermaid
graph TB
    subgraph "AWS"
        subgraph "VPC"
            ALB[Application Load Balancer]
            subgraph "ECS Fargate"
                API1[API task]
                API2[API task]
                WRK1[Worker task]
            end
            RDS[(RDS Postgres\nMulti-AZ)]
            EC[(ElastiCache Redis)]
        end
        SM[Secrets Manager]
        KMS[KMS — PII key rotation]
        ECR[ECR — 4 image repos]
    end
    GH[GitHub Actions] -->|push on merge to main| ECR
    ECR --> API1
    ECR --> API2
    ECR --> WRK1
    ALB --> API1
    ALB --> API2
    API1 --> RDS
    API2 --> RDS
    WRK1 --> RDS
    API1 --> EC
    API2 --> EC
    WRK1 --> EC
    API1 -.reads secrets.-> SM
    WRK1 -.reads secrets.-> SM
    SM -.encrypted by.-> KMS
```

**Why ECS Fargate over EKS**, restated from the original evaluation: container orchestration
and rolling deploys without operating a Kubernetes control plane, appropriate for current team
size. Revisit only if Fargate's constraints are actually hit.

**This diagram assumes §8's worker gap is closed** — a `WRK1` task that's actually processing
jobs, not an idle placeholder. Standing up Fargate infrastructure for a worker service that
does nothing real would be deploying the *symptom's* container without fixing the *cause*.

### 10.3 Secrets & key management (target, not built)

- All secrets (provider API keys, `PII_ENCRYPTION_KEY`, JWT signing keys, DB credentials) move
  to AWS Secrets Manager, injected at ECS task runtime.
- `PII_ENCRYPTION_KEY` specifically gets KMS-backed rotation — it's a single static value today,
  which is a real risk given what it protects (NIN/BVN).
- GitHub Actions authenticates to AWS via OIDC federation, not long-lived access keys.

### 10.4 Observability (target, not built)

`Sentry` and OTel instrumentation exist in code (`backend/api/src/telemetry/`) and a
`/v1/health` endpoint checks DB/Redis/memory — but nothing consumes the OTel output in a real
APM, and no alerts are wired to the existing `docs/runbooks/`. This is "instrumented but not
observed."

---

## 11. Known architectural debt — consolidated

Pulling together findings from across this rebuild into one list, roughly in priority order:

1. **Worker/API topology (§8) — fixed properly in Phase 3.0, still unverified.** No longer a
   design gap or a workaround: the worker now depends on `@zedi/api` as a real compiled
   dependency (package.json `exports`, multi-stage Docker build), not a `ts-node`-against-source
   shortcut. What remains is purely "run it for real and confirm" — see
   `13-PHASE-3-WORKER-API-SPLIT.md`'s 7-step verification checklist. Top priority for the next
   actual Docker/CI run, above everything else on this list, precisely because a wrong build
   order now fails loudly at `docker build` time rather than silently at runtime — cheap to
   catch, but still unconfirmed.
2. **Shared packages (`@zedi/money`, `@zedi/shared-types`, `@zedi/ledger`) now have real build
   pipelines** (fixed alongside #1) — `tsconfig.build.json` per package targeting CommonJS,
   `main`/`types` pointing at compiled `dist/` output. The one thing this did *not* change:
   `@zedi/money`/`@zedi/ledger` are still not actually imported anywhere in `backend/api`'s own
   code (see #6) — the build pipeline is now correct, the code just doesn't use it yet.
3. **`TreeService.recordIncomingAllocation`** (§5) — no ledger entries, no idempotency, not
   transactionally atomic with the `TreeAllocator` write.
4. **`ExpenseService.delete()`** — a lower-severity balance-vs-delete race (checked, not fixed;
   see `07-FEATURE-VERIFICATION.md`).
5. **`RewardsService.recordBillCashback`'s monthly-cap check** — read-before-write race, small
   financial exposure given the cap size.
6. **`@zedi/money`/`@zedi/ledger` not wired into `backend/api`'s actual code** (§9.3) — separate
   from #2 above (that's about the build pipeline; this is about the code never importing the
   package even in dev) — inline reimplementation instead of the shared package.
7. **`PaystackTransferProvider`'s error semantics** (§9.2 caveat) — conflates network failure
   and business rejection in the recipient-creation step, slightly weakening the failover
   heuristic in `FailoverTransferProvider`.
8. **`PII_ENCRYPTION_KEY` has no rotation** (§10.3) — static value, KMS rotation not built.
9. **Reward earning triggers only cover the synchronous-success path** — a bill payment or
   spend that resolves from `PENDING` to `SUCCESS` via the reconciliation job (rather than
   synchronously) doesn't currently trigger cashback/commission (`08-PHASE-0-5...md`).
10. **Electricity/streaming bills failover not built** (§9.2) — VTpass serviceID mapping for
    those categories wasn't verified against a live example; airtime/data/cable/transfer/NIN/SMS
    all have failover now, these two don't yet.
11. **Sendchamp's (SMS fallback) response envelope wasn't independently verified** — request
    shape confirmed, response shape assumed from documented convention. Needs a sandbox check
    before `SMS_FAILOVER_ENABLED` goes live.

None of these are launch-blocking in isolation, and several are explicitly documented,
low-effort follow-ups rather than surprises. Keeping them in one place is the point — this is
exactly the kind of list that's easy to lose across a dozen individual PRs and useful to have
consolidated before a launch-readiness conversation.

---

## 12. Document index

This file is the entry point. Root-level: `README.md` (setup/commands), `CONTRIBUTING.md`
(workflow and the conventions this codebase actually enforces), `CHANGELOG.md` (phase-by-phase
history). Detailed phase-by-phase rebuild history and rationale lives in `docs/rebuild-plan/`:

| Doc | Covers |
|---|---|
| `00-MASTER-ROADMAP.md` | Phase sequencing and status |
| `01-PHASE-0-MONEY-SAFETY.md` | The six TOCTOU races found and fixed |
| `02-PHASE-1-CONTAINERS-CI.md` | Dockerfiles, CI pipeline |
| `03-PHASE-2-NIGERIA-RESILIENCE.md` | Full resilience-layer task list |
| `04-PHASE-3-INFRASTRUCTURE.md` | Terraform/CD/observability plan |
| `05-PHASE-4-LAUNCH-GATE.md` | Compliance/pentest/load-test gate |
| `06-TREE-SAVINGS-GAPS-CLOSED.md` | Wallet-payout maturity, agent linking suggestion |
| `07-FEATURE-VERIFICATION.md` | Direct answers on Tree/Spend/Allocation/Savings/Expenses/Agent/Promotions |
| `08-PHASE-0-5-TREE-REWARDS-WIRING.md` | Tree spend attribution, rewards earning triggers |
| `09-PHASE-1-FRONTEND-WIRING.md` | Frontend pieces for the above |
| `10-HAND-TRACED-SMOKE-TEST.md` | Manual click-through verification, admin console check |
| `11-PHASE-2-TRANSFER-FAILOVER.md` | Transfer provider failover implementation |
| `12-PHASE-2-BILLS-NIN-SMS-FAILOVER.md` | Bills/NIN/SMS provider failover implementation |
| `13-PHASE-3-WORKER-API-SPLIT.md` | Worker/API topology fix — the process split, and what needs real verification |
