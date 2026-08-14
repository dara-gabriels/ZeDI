# syntax=docker/dockerfile:1
# ZeDI admin console — Next.js, standalone output
#
# Built from the monorepo root:
#   docker build -f frontend/admin/Dockerfile -t zedi-admin:local .
#
# Unlike the web frontend, API_URL here is read at RUNTIME (see
# next.config.ts's `env` block reading process.env.API_URL at request time
# via Next's server), so this image can be reused across environments —
# just pass a different API_URL when running the container.

FROM node:20-alpine AS build
RUN corepack enable && corepack prepare pnpm@9 --activate
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
COPY frontend/admin/package.json frontend/admin/package.json
COPY shared/shared-types/package.json shared/shared-types/package.json

RUN pnpm install --frozen-lockfile --filter @zedi/admin...

COPY shared/shared-types shared/shared-types
COPY frontend/admin frontend/admin

WORKDIR /repo/frontend/admin
RUN pnpm run build

FROM node:20-alpine AS runtime
RUN addgroup -S zedi && adduser -S zedi -G zedi
WORKDIR /app

COPY --from=build /repo/frontend/admin/.next/standalone ./
COPY --from=build /repo/frontend/admin/.next/static ./frontend/admin/.next/static
COPY --from=build /repo/frontend/admin/public ./frontend/admin/public

USER zedi
ENV NODE_ENV=production
EXPOSE 3002

CMD ["node", "frontend/admin/server.js"]
