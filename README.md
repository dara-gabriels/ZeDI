# ZeDI (Zedi Pay)

> *Assign money a purpose before you spend it.*

A Nigerian money-control fintech app. Disciplined spending through the
`Wallet → Allocate → Expense → Spend` control rule.

**Start here:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — full system + DevOps
architecture, including a running list of known issues. This README is setup and day-to-day
commands; that doc is what the system actually is and how it got that way.

## Prerequisites

- Node.js 20.x
- pnpm 9.x (`corepack enable && corepack prepare pnpm@9 --activate`)
- Docker (for local Postgres/Redis)

## Quickstart

```bash
git clone <repo-url> && cd zedi
pnpm install

# Copy env templates and fill in real values (see each file's comments)
cp backend/api/.env.example backend/api/.env
cp backend/worker/.env.example backend/worker/.env
cp frontend/web/.env.example frontend/web/.env
cp frontend/admin/.env.example frontend/admin/.env.local

# Local Postgres + Redis
docker compose -f infra/docker/docker-compose.yml up -d

# Apply the database schema
pnpm --filter @zedi/api exec prisma migrate dev

# Run everything (API, worker, web, admin) in parallel via Turborepo
pnpm dev
```

Default local ports: API `3001`, worker (no HTTP port), web `5173`, admin `3002`.

## Common commands

All run from the repo root via Turborepo, applied to every package that defines the script:

| Command | What it does |
|---|---|
| `pnpm dev` | Run every service in watch mode |
| `pnpm build` | Build every package (respects the real dependency graph — see below) |
| `pnpm test:unit` | Run unit tests everywhere |
| `pnpm test:integration` | Run integration tests (backend only) |
| `pnpm lint` | Lint everywhere |
| `pnpm typecheck` | Type-check everywhere |

Scope any command to one package: `pnpm --filter @zedi/api <script>`.

### Docker

```bash
# Smoke-test the actual production images (not the dev servers above)
docker compose -f infra/docker/docker-compose.prod.yml build
docker compose -f infra/docker/docker-compose.prod.yml up
```

`backend/worker`'s image depends on `@zedi/api` as a real built dependency (not just source) —
Turborepo computes that build order automatically from the packages' actual declared
dependencies. See [`docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md`](docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md)
for why that mattered and what to verify if you're touching it.

## Repo layout

```
frontend/
  web/        React + Vite frontend (Tailwind v4, shadcn/ui)
  admin/      Next.js admin console
backend/
  api/        NestJS + Fastify backend
  worker/     BullMQ job workers
shared/
  shared-types/   DTOs shared between web + api
  money/          Kobo ↔ display string helpers (100% test coverage required)
  ledger/         Double-entry primitives (pure, no I/O)
infra/
  docker/     docker-compose for local dev and prod smoke-testing
  terraform/  IaC (not yet built — see docs/rebuild-plan/04-PHASE-3-INFRASTRUCTURE.md)
docs/
  ARCHITECTURE.md Full software + DevOps architecture — start here
  DISCOVERY.md    Extracted invariants + open questions
  adr/            Architectural decision records
  rebuild-plan/   Phase-by-phase rebuild history and current status
  runbooks/       On-call procedures
  reports/        Pre-rebuild feature-development history (see CHANGELOG.md's note on these)
  api/            OpenAPI 3.1 spec (generated)
```

## Deployment

Containerized (all four services have production Dockerfiles) and CI-verified (GitHub Actions
builds and tests every PR), but not yet deployed to real infrastructure — no Terraform, no live
environment. See [`docs/rebuild-plan/04-PHASE-3-INFRASTRUCTURE.md`](docs/rebuild-plan/04-PHASE-3-INFRASTRUCTURE.md)
for the plan.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) — in particular the money-safety pattern and provider
adapter conventions, which are enforced expectations for this codebase, not suggestions.

## License

Proprietary — see [`LICENSE`](LICENSE).

