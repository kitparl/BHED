#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ $# -gt 1 || ( $# -eq 1 && $1 != --preview ) ]]; then echo 'Usage: bash start.sh [--preview]' >&2; exit 2; fi
if [[ ${1:-} == --preview ]]; then cat prompts/build.md; exit; fi
command -v node >/dev/null || { echo 'Install Node.js 24 LTS first.' >&2; exit 1; }
node -e 'if (+process.versions.node.split(".")[0]<24){console.error("Use Node.js 24 LTS"); process.exit(1)}'
command -v claude >/dev/null || { echo 'Install Claude Code and sign in, or use prompts/build.md inside Claude Code.' >&2; exit 1; }
node scripts/lifeos.mjs "${LIFEOS_PATH:-}"
exec claude "$(cat prompts/build.md)"
