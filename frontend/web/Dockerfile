# syntax=docker/dockerfile:1
# ZeDI web frontend — React + Vite, built to static assets, served by Nginx
#
# Built from the monorepo root:
#   docker build -f frontend/web/Dockerfile \
#     --build-arg VITE_API_URL=https://api.zedi.example \
#     -t zedi-web:local .
#
# NOTE: Vite bakes VITE_* env vars into the static bundle at BUILD time, not
# runtime. Different environments (staging vs production) need separate
# image builds with different --build-arg values — you cannot reuse one
# image across environments the way you can with the backend containers.

FROM node:20-alpine AS build
RUN corepack enable && corepack prepare pnpm@9 --activate
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
COPY frontend/web/package.json frontend/web/package.json
COPY shared/shared-types/package.json shared/shared-types/package.json

RUN pnpm install --frozen-lockfile --filter @zedi/web...

COPY shared/shared-types shared/shared-types
COPY frontend/web frontend/web

ARG VITE_API_URL
ENV VITE_API_URL=${VITE_API_URL}

WORKDIR /repo/frontend/web
RUN pnpm run build

FROM nginx:1.27-alpine AS runtime
COPY frontend/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/frontend/web/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
