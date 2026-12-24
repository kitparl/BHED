#!/usr/bin/env bash
# Runs a command against a throwaway PostgreSQL 17. Nothing is kept and no other container is touched.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/node24.sh"
name="bhed-test-db-$$"
password="$(node -e 'console.log(require("node:crypto").randomBytes(18).toString("hex"))')"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker run -d --rm --name "$name" -p 127.0.0.1::5432 --tmpfs /var/lib/postgresql/data \
  -e POSTGRES_USER=bhed_owner -e POSTGRES_PASSWORD="$password" -e POSTGRES_DB=bhed_test postgres:17-alpine -c fsync=off >/dev/null
port="$(docker port "$name" 5432/tcp | sed 's/.*://')"
for _ in $(seq 1 60); do docker exec "$name" pg_isready -h 127.0.0.1 -U bhed_owner -d bhed_test >/dev/null 2>&1 && break; sleep 0.25; done
export PGHOST=127.0.0.1 PGPORT="$port" PGDATABASE=bhed_test PGUSER=bhed_owner PGPASSWORD="$password" APP_DB_PASSWORD="app-$password"
"$@"
