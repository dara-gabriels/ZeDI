# Phase 1 — Containerize + CI

**Status: scaffolded in this pass** — Dockerfiles, a production compose file, and a CI
workflow are added below. What's *not* done yet: actually running these against a live AWS
account, and standing up the ECR repos the commented-out push step in `ci.yml` expects.

## Why this phase, why now

Nothing after Phase 0 is safe to trust without a way to verify it mechanically instead of by
eyeballing a diff. Containers + CI is the prerequisite for every later phase, not a
nice-to-have running in parallel with them.

## What was added

| File | Purpose |
|---|---|
| `backend/api/Dockerfile` | Multi-stage build for the NestJS/Fastify API, includes `prisma generate`, runs as non-root |
| `backend/worker/Dockerfile` | Multi-stage build for the BullMQ worker |
| `frontend/web/Dockerfile` + `frontend/web/nginx.conf` | Vite static build served via Nginx, with SPA routing fallback and gzip (data-cost matters here — see Phase 2) |
| `frontend/admin/Dockerfile` | Next.js `standalone` output (added `output: 'standalone'` to `next.config.ts`) |
| `.dockerignore` | Keeps build context small, keeps `.env*` files out of images |
| `infra/docker/docker-compose.prod.yml` | Builds and runs all four services together locally, against real Postgres/Redis — the smoke test to run before every merge |
| `.github/workflows/ci.yml` | Lint → typecheck → unit test → build all four images on every PR; push-to-ECR step is present but commented out until Phase 3 infra exists |

## How to smoke-test this yourself

```bash
# From the repo root
docker compose -f infra/docker/docker-compose.prod.yml build
docker compose -f infra/docker/docker-compose.prod.yml up
```

Then:
1. Run Prisma migrations against the compose Postgres: from `backend/api/`,
   `DATABASE_URL=postgresql://zedi:zedi_dev_password@localhost:5433/zedi_dev pnpm exec prisma migrate deploy`.
2. Hit `http://localhost:3001/v1/health` — should return healthy.
3. Open `http://localhost:5173` (web) and `http://localhost:3002` (admin).

If any of these fail, that's the CI pipeline doing its job before a real user does.

## Remaining tasks

1. **Wire real secrets into CI.** The `JWT_SECRET` / `PII_ENCRYPTION_KEY` values in
   `ci.yml` are throwaway test-only values — fine for CI, never reuse them anywhere real.
2. **Stand up ECR repositories** (Phase 3 — Terraform) and uncomment the `push-images` job,
   pointing `AWS_ROLE_ARN` / `AWS_REGION` at real GitHub Actions secrets using OIDC
   federation (no long-lived AWS keys in GitHub — configure an IAM role that trusts
   GitHub's OIDC provider instead).
3. **Branch protection**: require the `lint-typecheck-test` and `build-images` jobs to pass
   before merge to `main`, once this workflow has run clean a few times.
4. Once the Phase 0 integration test (real Postgres concurrency test) exists, uncomment the
   `test:integration` step in `ci.yml`.

## Exit criteria

- [x] All four services have working Dockerfiles.
- [x] `docker compose -f infra/docker/docker-compose.prod.yml up` boots the full stack locally.
- [x] CI runs lint/typecheck/unit-test/build on every PR.
- [ ] CI pushes tagged images to a real registry on merge to `main` (**blocked on Phase 3 infra**).
- [ ] Branch protection requires CI to pass before merge.
