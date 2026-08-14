# syntax=docker/dockerfile:1
# ZeDI backend API — NestJS + Fastify + Prisma
#
# Built from the monorepo root, e.g.:
#   docker build -f backend/api/Dockerfile -t zedi-api:local .
# (must be built with the repo root as context — the pnpm workspace needs the
# root lockfile and the shared/* packages, not just backend/api/)

# ── Stage 1: install & build ────────────────────────────────────────────────
FROM node:20-alpine AS build
RUN corepack enable && corepack prepare pnpm@9 --activate
WORKDIR /repo

# Copy workspace manifests first for better layer caching
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
COPY backend/api/package.json backend/api/package.json
COPY backend/worker/package.json backend/worker/package.json
COPY shared/shared-types/package.json shared/shared-types/package.json
COPY shared/money/package.json shared/money/package.json
COPY shared/ledger/package.json shared/ledger/package.json

RUN pnpm install --frozen-lockfile --filter @zedi/api...

# Now bring in the actual source
COPY shared/shared-types shared/shared-types
COPY shared/money shared/money
COPY shared/ledger shared/ledger
COPY backend/api backend/api

WORKDIR /repo/backend/api
RUN pnpm exec prisma generate
RUN pnpm run build

# ── Stage 2: slim runtime ────────────────────────────────────────────────────
FROM node:20-alpine AS runtime
RUN corepack enable && corepack prepare pnpm@9 --activate
RUN addgroup -S zedi && adduser -S zedi -G zedi
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
COPY backend/api/package.json backend/api/package.json
COPY shared/shared-types/package.json shared/shared-types/package.json
COPY shared/money/package.json shared/money/package.json
COPY shared/ledger/package.json shared/ledger/package.json

# Production deps only
RUN pnpm install --frozen-lockfile --prod --filter @zedi/api...

COPY --from=build /repo/backend/api/dist backend/api/dist
COPY --from=build /repo/backend/api/prisma backend/api/prisma
COPY --from=build /repo/backend/api/node_modules/.prisma backend/api/node_modules/.prisma

WORKDIR /repo/backend/api
USER zedi
ENV NODE_ENV=production
EXPOSE 3001

# Prisma migrations are applied as a separate release step (see Phase 1 doc /
# CI-CD workflow), not on every container start — running `prisma migrate
# deploy` on boot races badly with rolling deploys across multiple replicas.
CMD ["node", "dist/main.js"]
