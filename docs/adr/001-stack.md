# ADR-001 — Technology Stack

**Date:** 2026-04-16
**Status:** Accepted
**Author:** ZeDI Engineering

---

## Context

The build brief (§4) recommends a specific tech stack for ZeDI. This ADR records which
recommendations are confirmed, which are deferred pending a decision, and the rationale
for any departures. All future sessions must read this document before making stack choices.

---

## Decisions

### Monorepo tooling — **Confirmed: pnpm workspaces + Turborepo**

The existing frontend already uses pnpm (`package.json` / `pnpm-lock.yaml`-oriented).
Turborepo gives cached builds and a clean task graph across `apps/` and `packages/`.
No departure.

---

### Backend language — **Confirmed: TypeScript (NestJS + Fastify adapter)**

**Rationale:**
- NestJS shares types with the frontend via `packages/shared-types/`, eliminating an entire
  class of API drift bugs that contract tests otherwise need to catch.
- The domain is heavily modular (auth, wallet, expenses, bills, agent, KYC, rewards) — NestJS
  modules map cleanly to this shape.
- Go would give better raw throughput for the ledger hot path, but the type-sharing benefit
  outweighs the performance gain at this stage. If ledger write latency becomes a bottleneck
  post-Phase 2, extract the ledger service to Go at that point and document a new ADR.
- Fastify adapter chosen over Express for lower per-request overhead; NestJS supports it
  natively with no DX cost.

---

### Database — **Confirmed: PostgreSQL 16 (Neon for dev/staging, RDS Multi-AZ for prod)**

**Rationale:**
- ACID transactions are non-negotiable for a double-entry ledger.
- `BIGINT` kobo storage requires no extension; `numeric` would introduce ORM mapping friction.
- Neon provides branching (one branch per PR for integration tests) and instant provisioning,
  eliminating the "shared dev DB" anti-pattern.
- RDS Multi-AZ for production: daily snapshots, PITR, encrypted at rest, region `af-south-1`
  (Cape Town) primary to minimise Lagos-user latency.

---

### ORM — **Confirmed: Drizzle for ledger/money tables; Prisma for all other modules**

**Rationale:**
- Drizzle's raw-SQL proximity is valuable for the ledger module where double-entry writes
  must be explicit, reviewable, and not abstracted by an ORM's magic.
- Prisma's DX (migrations, type generation, studio) is superior for the non-money modules
  (users, KYC, notifications, support, etc.) where correctness-via-schema matters more
  than SQL transparency.
- The boundary rule: any function that writes to `ledger_entries` or derives wallet/expense
  balances uses Drizzle. Everything else may use Prisma.

---

### Cache / Queues — **Confirmed: Redis (Upstash) + BullMQ**

- Upstash (serverless Redis) for dev/staging; ElastiCache in the API region for prod.
- BullMQ for: disbursement retries, webhook processing, scheduled bill auto-pay, savings
  maturity cron, referral commission jobs.
- Redis also used for: rate-limit counters, OTP TTL, idempotency key store, session
  invalidation.

---

### Object storage — **Confirmed: S3-compatible (Cloudflare R2 for dev, AWS S3 for prod)**

- KYC document uploads, support ticket attachments.
- R2 for dev: zero egress cost, S3-compatible API, no config change needed for prod switch.

---

### Auth — **Confirmed: Custom JWT (RS256) + Argon2id**

- Access token: 15 min, signed RS256. Refresh token: 30 days, rotating, stored as
  HttpOnly+Secure+SameSite=Strict cookie.
- Refresh rotation detects token reuse (replay → revoke all sessions for family, force
  re-login).
- **Not Auth0 / Clerk / Supabase Auth.** Regulatory constraints require full control over
  PII and session primitives. No third-party auth service will touch Nigerian user data.
- Argon2id parameters: m=65536, t=3, p=4, server-side pepper from KMS.

---

### Observability — **Confirmed: OpenTelemetry → Grafana Cloud + Sentry**

- OTel SDK wired from Phase 0. Every HTTP handler, DB query, provider call, and queue job
  emits a span.
- Grafana Cloud (OTel-native) as the primary backend; Datadog as fallback if Grafana Cloud
  proves unreliable in `af-south-1`.
- Sentry for FE + BE + worker error capture.
- Structured JSON logs with `x-request-id` propagated across FE → API → worker → provider.

---

### Secrets — **Confirmed: AWS Secrets Manager (prod) + Doppler (local/CI)**

- Never `.env` files in prod. KMS-backed envelope encryption for PII columns (NIN, BVN,
  gov-ID numbers).
- Doppler for local dev and CI: single source of truth, no secrets in git ever.

---

### Deployment — **Confirmed with clarification**

| Layer | Target | Notes |
|-------|--------|-------|
| Frontend | Vercel | CDN-aggressive on static; no-cache on HTML. |
| API | Fly.io multi-region (Lagos-close: `iad` → `lhr` → custom `af` region) | Min 2 instances behind LB. Fall back to AWS ECS Fargate in `af-south-1` if Fly.io NG-region latency is unacceptable (measure in Phase 0). |
| Worker | Same platform as API, separate service | Horizontal scale by BullMQ queue depth. |
| DB | Neon (dev/staging) → RDS Multi-AZ (prod) | Daily snapshots, PITR. |
| Redis | Upstash (dev/staging) → ElastiCache (prod) | |
| Jobs | Fly Machines cron or ECS scheduled tasks | Savings maturity, reconciliation, commission sweep. |

---

### CI/CD — **Confirmed: GitHub Actions + required-check branch protection**

Checks on every PR:
1. `lint` (ESLint + Prettier)
2. `typecheck` (tsc --noEmit across all packages)
3. `test:unit` (Vitest)
4. `test:integration` (provider sandboxes; daily + on integration-touching PRs)
5. `test:contract` (generated from OpenAPI spec)
6. `build` (Turborepo)
7. `security:scan` (Snyk or GitHub Advanced Security)
8. `secrets:scan` (gitleaks)

---

### IaC — **Confirmed: Terraform**

- Everything provisioned must be code. No click-ops in prod.
- Pulumi is an acceptable alternative if a future contributor is TypeScript-only, but
  Terraform is the default. Document in a new ADR if switching.

---

### Frontend (existing) — **No change**

React 18 + Vite + TypeScript + Tailwind v4 + shadcn/ui + react-router v7 + Recharts +
Motion + Sonner. The existing app must remain runnable at every commit.

---

## Departures from §4

None. All recommendations are confirmed as stated above. The only clarification is the
Drizzle/Prisma split (§4 says "Prisma or Drizzle"; this ADR makes the split explicit).

---

## Consequences

- `packages/shared-types/` must be set up in Phase 0 before any API endpoint is written.
- `packages/money/` must be set up in Phase 0 with kobo ↔ display string helpers and 100%
  unit test coverage before any money-moving code is written.
- `packages/ledger/` must be set up in Phase 0 with double-entry primitives (pure, no I/O)
  before Phase 2 ledger tables are touched.
- The Drizzle/Prisma boundary must be documented in a code comment at the top of every
  file that uses either ORM.
