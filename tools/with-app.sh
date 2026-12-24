#!/usr/bin/env bash
# Migrates the database given by PG*, serves the built app on a loopback port, runs a command, then stops the app.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/node24.sh"
port="${APP_PORT:-4297}"
owner_user="$PGUSER" owner_password="$PGPASSWORD"
export SESSION_SECRET="${SESSION_SECRET:-$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')}"
node apps/server/src/migrate.ts
export PGUSER=bhed_app PGPASSWORD="$APP_DB_PASSWORD" PUBLIC_ORIGIN="http://localhost:$port" PUBLIC_DIR="$PWD/dist/public" PORT="$port" HOST=localhost APP_URL="http://localhost:$port"
node "${APP_ENTRY:-apps/server/src/main.ts}" >"${APP_LOG:-/dev/null}" 2>&1 &
app=$!
export APP_PID="$app"
trap 'kill "$app" 2>/dev/null || true; wait "$app" 2>/dev/null || true' EXIT
for _ in $(seq 1 80); do curl -fsS "$APP_URL/health/ready" >/dev/null 2>&1 && break; sleep 0.25; done
OWNER_USER="$owner_user" OWNER_PASSWORD="$owner_password" "$@"
