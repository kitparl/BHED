#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ $# != 1 || -z ${1:-} ]]; then echo 'Usage: bash update.sh "One change in English or Hinglish"' >&2; exit 2; fi
command -v claude >/dev/null || { echo 'Claude Code CLI required.' >&2; exit 1; }
exec claude "$(cat prompts/update.md)

$1"
