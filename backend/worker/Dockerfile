# syntax=docker/dockerfile:1
# ZeDI background worker — BullMQ job processor
#
# Built from the monorepo root:
#   docker build -f backend/worker/Dockerfile -t zedi-worker:local .
#
# This worker reuses @zedi/api's actual job-processing classes
# (WorkerBootstrapModule and everything it imports) as a REAL compiled
# dependency, not a source-path shortcut — @zedi/api exposes exactly one
# subpath via its package.json `exports` map ("./worker-bootstrap.module"),
# backed by a real `tsc` build with declarations.
#
# Build order is computed by Turborepo (`turbo run build --filter`), not
# hand-sequenced — turbo.json's `build` task has `dependsOn: ["^build"]`,
# so it builds @zedi/worker's actual declared dependencies
# (@zedi/shared-types, @zedi/api) first, in the right order, based on real
# package.json dependency declarations rather than a manually-maintained
# RUN sequence that could silently drift out of sync with the real graph.
# Note this deliberately does NOT build @zedi/money or @zedi/ledger —
# neither is a real dependency of @zedi/worker or @zedi/api today (see
# docs/rebuild-plan/13-PHASE-3-WORKER-API-SPLIT.md); they have their own
# working build pipelines now too, just not needed in this image.

FROM node:20-alpine AS build
RUN corepack enable && corepack prepare pnpm@9 --activate
# Installed globally rather than relying on a filtered `pnpm install` to
# happen to include the workspace root's devDependencies (turbo lives
# there, not in any individual package) — sidesteps that ambiguity
# entirely. Version matches the root package.json's turbo devDependency.
RUN npm install -g turbo@^2.0.0
WORKDIR /repo

# Manifests first for layer caching
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json .npmrc* ./
COPY backend/worker/package.json backend/worker/package.json
COPY backend/api/package.json backend/api/package.json
COPY shared/shared-types/package.json shared/shared-types/package.json

RUN pnpm install --frozen-lockfile --filter @zedi/worker... --filter @zedi/api...

COPY shared/shared-types shared/shared-types
COPY backend/api backend/api
COPY backend/worker backend/worker

# Prisma client generation isn't part of turbo's build graph — must run
# before @zedi/api's build, since PrismaService needs the generated client.
WORKDIR /repo/backend/api
RUN pnpm exec prisma generate

# Builds @zedi/shared-types, then @zedi/api, then @zedi/worker, in that
# order, computed from the real dependency graph.
WORKDIR /repo
RUN turbo run build --filter=@zedi/worker...

# ── Runtime stage — slim, compiled output only ──────────────────────────────
FROM node:20-alpine AS runtime
RUN corepack enable && corepack prepare pnpm@9 --activate
RUN addgroup -S zedi && adduser -S zedi -G zedi
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
COPY backend/worker/package.json backend/worker/package.json
COPY backend/api/package.json backend/api/package.json
COPY shared/shared-types/package.json shared/shared-types/package.json

RUN pnpm install --frozen-lockfile --prod --filter @zedi/worker... --filter @zedi/api...

# Compiled output only — no source needed at runtime now that @zedi/api is
# a real built dependency resolved through its exports map.
COPY --from=build /repo/shared/shared-types/dist shared/shared-types/dist
COPY --from=build /repo/backend/api/dist backend/api/dist
COPY --from=build /repo/backend/api/node_modules/.prisma backend/api/node_modules/.prisma
COPY --from=build /repo/backend/worker/dist backend/worker/dist

WORKDIR /repo/backend/worker
USER zedi
ENV NODE_ENV=production

CMD ["node", "dist/main.js"]
