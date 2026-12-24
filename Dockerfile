# syntax=docker/dockerfile:1
# Bases are pinned by digest. docs/11-maintenance.md explains how to refresh them.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS base
WORKDIR /app

FROM base AS source
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
COPY packages/content/package.json packages/content/
COPY packages/engine/package.json packages/engine/
COPY packages/i18n/package.json packages/i18n/
COPY packages/solver/package.json packages/solver/
COPY packages/ui/package.json packages/ui/
RUN npm ci --no-audit --no-fund
COPY . .

# Built only by scripts/verify-release.sh. It holds the tools, tests and solutions that must not ship.
FROM source AS test
RUN apk add --no-cache bash openssl
RUN SKIP_DB=1 SKIP_E2E=1 bash tools/verify.sh

FROM source AS build
RUN npm run -s build

FROM base AS release
ENV NODE_ENV=production PUBLIC_DIR=/app/dist/public
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules/@node-rs node_modules/@node-rs
COPY --from=build /app/dist dist
USER node
EXPOSE 8080
CMD ["node", "dist/main.js"]
