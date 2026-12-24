#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for file in start.sh update.sh deploy.sh scripts/check-kit.sh scripts/verify-release.sh scripts/restore.sh; do bash -n "$file"; done
node --test reference/ghost.test.mjs tests/*.test.mjs
