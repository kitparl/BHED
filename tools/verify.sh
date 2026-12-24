#!/usr/bin/env bash
# Every automated gate. Independent checks run side by side, or one at a time when less than 6 GB of memory is free.
# Any failure fails the whole command. SERIAL=1 or SERIAL=0 overrides the choice.
set -uo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/node24.sh"
cd "$(dirname "$0")/.."
logs="$(mktemp -d)"
trap 'rm -rf "$logs"' EXIT
failed=0 names=() pids=() workers=()
free_kb="$(awk '/^MemAvailable/ {print $2}' /proc/meminfo 2>/dev/null || true)"
serial="${SERIAL:-$([ "${free_kb:-9999999}" -lt 6000000 ] && echo 1 || echo 0)}"
if [ "$serial" = 1 ]; then workers=(--maxWorkers=1); fi
start() {
  names+=("$1")
  "${@:2}" >"$logs/$1" 2>&1 &
  pids+=($!)
  if [ "$serial" = 1 ]; then wait "$!" || true; fi
}
finish() {
  for i in "${!pids[@]}"; do
    if wait "${pids[$i]}"; then echo "pass  ${names[$i]}"; else failed=1; echo "FAIL  ${names[$i]}"; tail -60 "$logs/${names[$i]}"; fi
  done
  names=() pids=()
}
start typecheck npm run -s typecheck
start lint npm run -s lint
# Knip's parser otherwise reserves a 6 GiB buffer, which a small server refuses. The findings are the same without it.
start unused env KNIP_DISABLE_RAW_TRANSFER=1 npm run -s check:unused
start content npm run -s check:content
start i18n npm run -s check:i18n
start kit npm run -s check:kit
start build npm run -s build
finish
[ "$failed" = 0 ] || exit 1
start unit npx vitest run --coverage ${workers[@]+"${workers[@]}"}
if [ "${SKIP_DB:-0}" != 1 ]; then start database npm run -s test:db; else echo "skip  database tests (SKIP_DB=1)"; fi
start budget node tools/check-budget.ts
finish
if [ "${SKIP_E2E:-0}" != 1 ]; then bash tools/e2e.sh || failed=1; else echo "skip  browser tests (SKIP_E2E=1)"; fi
exit "$failed"
