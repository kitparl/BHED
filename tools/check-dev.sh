#!/usr/bin/env bash
# Starts `npm run dev` on spare ports and plays it in a browser. A development server already open is left alone.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/node24.sh"
cd "$(dirname "$0")/.."
export DEV_API=4398 DEV_WEB=5273
log="$(mktemp)"
bash tools/dev.sh >"$log" 2>&1 &
dev=$!
# Ending the inner script lets the outer one remove its database.
stop() { pkill -TERM -P "$dev" 2>/dev/null || true; wait "$dev" 2>/dev/null || true; rm -f "$log"; }
trap stop EXIT
for _ in $(seq 1 120); do
  DEV_INVITE="$(sed -n 's/^Invite code: //p' "$log")"
  if [ -n "$DEV_INVITE" ] && curl -fsS "http://localhost:$DEV_WEB/health/ready" >/dev/null 2>&1; then break; fi
  kill -0 "$dev" 2>/dev/null || { cat "$log"; exit 1; }
  sleep 0.5
done
export DEV_INVITE APP_URL="http://localhost:$DEV_WEB"
npx playwright test --project=dev --output=test-results/dev
