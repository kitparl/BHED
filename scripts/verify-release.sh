#!/usr/bin/env bash
# Usage: bash scripts/verify-release.sh REVISION
# Proves the checked-out revision is fit to release. Any failure stops the release.
# Everything runs in throwaway containers on a private network. Production data is never touched.
set -euo pipefail
cd "$(dirname "$0")/.."
fail(){ echo "Release check: $*" >&2; exit 1; }
rev=${1:-}
[[ "$rev" =~ ^[0-9a-f]{40}$ ]] || fail 'A full revision is required'
[[ "$(git rev-parse HEAD)" == "$rev" ]] || fail 'The checkout is a different revision'
changes=$(git status --porcelain)
[[ -z "$changes" ]] || fail 'The checkout has uncommitted changes'
command -v openssl >/dev/null || fail 'Install openssl'

id="bhed-verify-$$"
tests="$id:test" candidate="$id:app"
postgres=$(sed -n 's/^ *image: \(postgres:.*\)$/\1/p' ops/compose.yaml)
[[ "$postgres" == postgres:17-*@sha256:* ]] || fail 'The database image must be pinned in ops/compose.yaml'
previous=''
state=${BHED_STATE_DIR:-"$HOME/.config/bhed-vps"}
if [[ -s "$state/current" ]]; then
  previous=$(cat "$state/current")
  [[ "$previous" =~ ^[0-9a-f]{40}$ ]] || fail 'The recorded release is not valid'
  previous="bhed-app:$previous"
  docker image inspect "$previous" >/dev/null 2>&1 || fail 'The running release image is missing, so compatibility cannot be proved'
fi

cleanup(){
  docker rm -f "$id-app" "$id-db" "$id-test-db" >/dev/null 2>&1 || true
  docker network rm "$id" >/dev/null 2>&1 || true
  docker image rm "$tests" "$candidate" >/dev/null 2>&1 || true
}
trap cleanup EXIT
step(){ echo "== $*"; }
owner=$(openssl rand -hex 24) app=$(openssl rand -hex 24) secret=$(openssl rand -hex 32) player=$(openssl rand -hex 12)
origin=https://bhed.example

step 'Static checks, unit tests, content and build'
docker build --target test -t "$tests" .
step 'Release image'
docker build -t "$candidate" .

docker network create --internal "$id" >/dev/null
database(){ # NAME DATABASE
  docker run -d --name "$1" --network "$id" --tmpfs /var/lib/postgresql/data --memory 512m \
    -e POSTGRES_USER=bhed_owner -e POSTGRES_PASSWORD="$owner" -e POSTGRES_DB="$2" "$postgres" -c fsync=off >/dev/null
  local i
  for ((i = 0; i < 90; i++)); do docker exec "$1" pg_isready -q -h 127.0.0.1 -U bhed_owner -d "$2" && return; sleep 1; done
  fail 'The test database did not start'
}
migrate(){ docker run --rm --network "$id" -e NODE_ENV=production -e PGHOST="$id-db" -e PGDATABASE=bhed -e PGUSER=bhed_owner -e PGPASSWORD="$owner" -e APP_DB_PASSWORD="$app" "$1" node dist/migrate.js; }
serve(){ # The same limits as ops/compose.yaml
  docker rm -f "$id-app" >/dev/null 2>&1 || true
  docker run -d --name "$id-app" --network "$id" --read-only --tmpfs /tmp:size=32m --cap-drop ALL --security-opt no-new-privileges:true --memory 512m \
    -e NODE_ENV=production -e PORT=8080 -e PGHOST="$id-db" -e PGDATABASE=bhed -e PGUSER=bhed_app -e PGPASSWORD="$app" \
    -e PUBLIC_ORIGIN="$origin" -e SESSION_SECRET="$secret" -e SIGNUP_MODE=invite "$1" >/dev/null
  [[ "$(docker exec "$id-app" id -u)" != 0 ]] || fail 'The app runs as root'
}
smoke(){ # NAME [new]
  local invite=''
  if [[ "${2:-}" == new ]]; then invite=$(docker exec "$id-app" node dist/admin.js invite | sed -n 's/^Invite code: //p'); [[ -n "$invite" ]] || fail 'No invitation was issued'; fi
  docker run --rm --network "$id" -e APP_URL="http://$id-app:8080" -e PUBLIC_ORIGIN="$origin" -e SMOKE_NAME="$1" -e SMOKE_PASSWORD="$player" \
    ${invite:+-e SMOKE_INVITE="$invite"} "$tests" node tools/smoke.ts || { docker logs --tail 40 "$id-app" >&2; fail 'Smoke test failed'; }
}

step 'Database, account, reward and duel tests'
database "$id-test-db" bhed_test
docker run --rm --network "$id" -e PGHOST="$id-test-db" -e PGDATABASE=bhed_test -e PGUSER=bhed_owner -e PGPASSWORD="$owner" -e APP_DB_PASSWORD="$app" \
  "$tests" npx vitest run -c vitest.db.config.ts
docker rm -f "$id-test-db" >/dev/null

database "$id-db" bhed
if [[ -n "$previous" ]]; then
  step 'Upgrade from the running release, then run that release on the new schema'
  migrate "$previous"; serve "$previous"; smoke before_upgrade new
  migrate "$candidate"
  serve "$previous"; smoke before_upgrade
  serve "$candidate"; smoke before_upgrade
fi
step 'Candidate on its own schema, twice migrated'
migrate "$candidate"; migrate "$candidate"
serve "$candidate"; smoke first_player new; smoke first_player

changes=$(git status --porcelain)
[[ -z "$changes" ]] || fail 'The checkout changed during the checks'
echo "Release check passed for $rev"
