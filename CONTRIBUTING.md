# Contributing to ZeDI

This is an internal guide for engineers working on this repo. It documents conventions that
are already true of the codebase (verified against actual code, not aspirational) so new
contributions stay consistent with them.

## Prerequisites

- Node.js 20.x
- pnpm 9.x (`corepack enable && corepack prepare pnpm@9 --activate`)
- Docker (for local Postgres/Redis — `infra/docker/docker-compose.yml`)

## Getting started

```bash
git clone <repo-url> && cd zedi
pnpm install
cp backend/api/.env.example backend/api/.env      # fill in real values
cp backend/worker/.env.example backend/worker/.env
cp frontend/web/.env.example frontend/web/.env
cp frontend/admin/.env.example frontend/admin/.env.local

docker compose -f infra/docker/docker-compose.yml up -d   # Postgres + Redis
pnpm --filter @zedi/api exec prisma migrate dev
pnpm dev   # runs all services in parallel via Turborepo
```

See the root `README.md` for the full command reference and `docs/ARCHITECTURE.md` for how
the pieces fit together before making a non-trivial change.

## Branching and commits

- Branch from `main`: `feature/<short-description>`, `fix/<short-description>`.
- Commit messages: imperative mood, one logical change per commit
  (`fix: close TOCTOU race in allocation service`, not `updates`).
- Open a PR against `main`. CI (`.github/workflows/ci.yml`) must pass — lint, typecheck, unit
  tests, and a build of all four Docker images — before merge.

## The money-safety pattern — required for any new balance mutation

Every place this codebase moves money follows one pattern (documented in full in
`docs/ARCHITECTURE.md` §5, with the specific bugs it fixed in
`docs/rebuild-plan/01-PHASE-0-MONEY-SAFETY.md`):

1. **The balance check and the write are the same atomic SQL statement** —
   `UPDATE ... SET balance = balance - $amount WHERE id = $id AND balance >= $amount`, checked
   via the affected-row count. Never a separate read-then-`if`-then-write.
2. **Reserve before calling an external provider, not after.** Write the `PENDING` transaction
   row (with funds already reserved) before any payment-provider API call.
3. **Idempotency keys are enforced by a real database unique constraint**, not just an
   application-level pre-check.

If you're adding a new code path that debits or credits a balance column
(`Wallet.unallocatedKobo`, `Expense.balanceKobo`, `SavingsPlan.balanceKobo`,
`TreeMember.spentKobo`, etc.), it needs to follow this pattern. Six independent places in this
codebase had the *same* race condition before the Phase 0 rebuild — it's a pattern precisely
because the naive version is an easy, non-obvious mistake to make, not because the correct
version is exotic.

## Provider integrations — adapter interface, not a direct SDK call

Every external integration (transfer, bills, NIN, SMS, email, virtual account) is behind an
adapter interface with a mock implementation, switched by `NODE_ENV` in
`backend/api/src/providers/providers.module.ts`. If you're adding a new provider or a new
capability, follow this shape — it's what made the Phase 2 failover work
(`docs/rebuild-plan/11-PHASE-2-TRANSFER-FAILOVER.md`,
`docs/rebuild-plan/12-PHASE-2-BILLS-NIN-SMS-FAILOVER.md`) additive instead of a rearchitecture.

If you're adding a *second* provider for an existing capability (failover), only fail over when
the primary **throws** (network/provider failure) — never when it returns a clean
business-rejection result (bad account number, invalid biller code). Retrying a legitimate
rejection against a second provider fails identically while doubling the API calls.

## Tests

- `pnpm test:unit` at the root runs every package's unit tests via Turborepo.
- New service logic needs test coverage — several files in this codebase had **zero** tests
  before the Phase 0/3 rebuild passes despite moving real money
  (`agent-automation.job.ts`/`savings.service.ts`'s `maturePlan` among them); don't add to that
  list.
- If you're touching a money-movement path, add a regression test for the specific race
  condition class described above — see `allocation.service.test.ts` or
  `spend.service.test.ts` for the established pattern (mock `$executeRaw`'s row-count return
  value to simulate both the sufficient and insufficient cases).

## Documentation

- `docs/ARCHITECTURE.md` is the system-level reference — update it if your change alters the
  module graph, the data model, or the DevOps topology.
- `docs/rebuild-plan/` is a phase-by-phase historical record of the rebuild, not a living doc —
  don't edit old entries; add a new one if you're doing rebuild-scale work, otherwise this
  isn't the right place for routine change documentation.
- If you find something wrong while working nearby (like several entries in
  `docs/ARCHITECTURE.md` §11's known-debt list were), fix it or document it rather than working
  around it silently — this codebase's rebuild history exists because that's exactly how the
  original TOCTOU races and the worker/API topology gap were found.
