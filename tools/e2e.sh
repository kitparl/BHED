#!/usr/bin/env bash
# Browser tests in independent groups, each with its own database and server. Pass a browser to run just that one.
set -uo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/node24.sh"
cd "$(dirname "$0")/.."
export APP_ENTRY=tools/e2e-app.ts
logs="$(mktemp -d)"
trap 'rm -rf "$logs"' EXIT
failed=0 port=4300
run() { APP_PORT="$1" bash tools/test-db.sh bash tools/with-app.sh npx playwright test --workers=3 --output="test-results/$1" "${@:3}" >"$logs/$2" 2>&1; }
names=() pids=()
start() { port=$((port + 1)); names+=("$1"); run "$port" "$1" "${@:2}" & pids+=($!); }
only="${1:-}"
if [ -z "$only" ] || [ "$only" = chromium ]; then
  start chromium-play --project=chromium play account modes offline
  start chromium-layout --project=chromium layout
fi
finish() { for i in "${!pids[@]}"; do if wait "${pids[$i]}"; then echo "${names[$i]}: $(grep -E '[0-9]+ passed' "$logs/${names[$i]}" | xargs)"; else failed=1; echo "${names[$i]} FAILED"; grep -vE '^\[|^$' "$logs/${names[$i]}" | cut -c1-240 | head -"${LINES_SHOWN:-120}"; fi; done; names=() pids=(); }
finish
if [ -z "$only" ] || [ "$only" = dev ] || [ "$only" = chromium ]; then
  names+=(dev)
  bash tools/check-dev.sh >"$logs/dev" 2>&1 &
  pids+=($!)
fi
finish
if [ -z "$only" ] || [ "$only" = others ]; then
  start firefox --project=firefox
  start webkit --project=webkit --project=phone
fi
finish
exit "$failed"
