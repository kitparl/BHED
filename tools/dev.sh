#!/usr/bin/env bash
# Local development: throwaway database, server on 4298 and the web app with live reload on 5173.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/node24.sh"
cd "$(dirname "$0")/.."
export DEV_API="${DEV_API:-4298}" DEV_WEB="${DEV_WEB:-5173}"
api="$DEV_API" web="$DEV_WEB"
if [[ "${1:-}" != inside ]]; then
  for port in "$api" "$web"; do
    if (exec 3<>"/dev/tcp/localhost/$port") 2>/dev/null; then echo "Port $port is already in use. Stop that program first." >&2; exit 1; fi
  done
  exec bash tools/test-db.sh bash tools/dev.sh inside
fi
SESSION_SECRET="$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')"
export SESSION_SECRET
node apps/server/src/migrate.ts
export PGUSER=bhed_app PGPASSWORD="$APP_DB_PASSWORD" PORT="$api" PUBLIC_ORIGIN="http://localhost:$web"
node --watch apps/server/src/main.ts >/dev/null &
server=$!
npx vite apps/web --config apps/web/vite.config.ts &
vite=$!
trap 'kill "$server" "$vite" 2>/dev/null || true' EXIT
trap 'exit 0' INT TERM
echo "Invitation for a local account:"
node apps/server/src/admin.ts invite
wait "$vite"
