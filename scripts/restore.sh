#!/usr/bin/env bash
# bash scripts/restore.sh check DUMP     Restore into a throwaway database and start the current app on it.
# bash scripts/restore.sh cutover DUMP   Replace the live data. The old database is kept under another name.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
fail(){ echo "Restore: $*" >&2; exit 1; }
op=${1:-} dump=${2:-}
[[ "$op" == check || "$op" == cutover ]] || fail 'Use: check DUMP or cutover DUMP'
[[ -s "$dump" && -f "$dump" ]] || fail 'A non-empty dump file is required'
state=${BHED_STATE_DIR:-"$HOME/.config/bhed-vps"}
cfg="$state/config.env"
[[ -f "$cfg" && -s "$state/current" ]] || fail 'No BHED release is recorded for this user'
exec 9>"$state/deploy.lock"
flock -n 9 || fail 'Another BHED operation is running'
current=$(cat "$state/current")
[[ "$current" =~ ^[0-9a-f]{40}$ ]] || fail 'The recorded release is not valid'
image="bhed-app:$current"
docker image inspect "$image" >/dev/null 2>&1 || fail 'The current release image is missing'
counts="SELECT 'accounts ' || (SELECT count(*) FROM users) || ', level results ' || (SELECT count(*) FROM campaign_progress) || ', rewards ' || (SELECT count(*) FROM rewards)"

if [[ "$op" == check ]]; then
  id="bhed-restore-$$"
  cleanup(){ docker rm -f "$id-app" "$id-db" >/dev/null 2>&1 || true; docker network rm "$id" >/dev/null 2>&1 || true; }
  trap cleanup EXIT
  postgres=$(sed -n 's/^ *image: \(postgres:.*\)$/\1/p' ops/compose.yaml)
  owner=$(openssl rand -hex 24) app=$(openssl rand -hex 24)
  docker network create --internal "$id" >/dev/null
  docker run -d --name "$id-db" --network "$id" --memory 512m -e POSTGRES_USER=bhed_owner -e POSTGRES_PASSWORD="$owner" -e POSTGRES_DB=bhed "$postgres" >/dev/null
  for ((i = 0; ; i++)); do
    docker exec "$id-db" pg_isready -q -h 127.0.0.1 -U bhed_owner -d bhed && break
    [[ $i -lt 90 ]] || fail 'The throwaway database did not start'
    sleep 1
  done
  docker exec -i "$id-db" pg_restore --exit-on-error --no-owner --no-acl -U bhed_owner -d bhed <"$dump"
  env=(-e NODE_ENV=production -e PGHOST="$id-db" -e PGDATABASE=bhed)
  docker run --rm --network "$id" "${env[@]}" -e PGUSER=bhed_owner -e PGPASSWORD="$owner" -e APP_DB_PASSWORD="$app" "$image" node dist/migrate.js
  docker run -d --name "$id-app" --network "$id" --read-only --tmpfs /tmp:size=32m "${env[@]}" -e PGUSER=bhed_app -e PGPASSWORD="$app" \
    -e PUBLIC_ORIGIN=https://bhed.example -e SESSION_SECRET="$(openssl rand -hex 32)" "$image" >/dev/null
  for ((i = 0; ; i++)); do
    docker exec "$id-app" node -e "fetch('http://127.0.0.1:8080/health/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" 2>/dev/null && break
    [[ $i -lt 60 ]] || fail 'The app did not become ready on the restored data'
    sleep 1
  done
  echo "Backup is usable: $(docker exec "$id-db" psql -U bhed_owner -d bhed -Atc "$counts")"
  exit 0
fi

export BHED_TAG="$current"
unset DB_OWNER_PASSWORD DB_APP_PASSWORD PUBLIC_ORIGIN BHED_PORT SESSION_SECRET COMPOSE_FILE COMPOSE_PROFILES
dc(){ docker compose --env-file "$cfg" -p bhed -f ops/compose.yaml "$@"; }
sql(){ dc exec -T db psql -v ON_ERROR_STOP=1 -U bhed_owner -d postgres -Atc "$1" </dev/null; }
echo "Live data now: $(dc exec -T db psql -U bhed_owner -d bhed -Atc "$counts" </dev/null)"
echo 'Players will be offline during the change. Results saved after this backup leave the live game.'
read -r -p 'Type RESTORE to continue: ' answer
[[ "$answer" == RESTORE ]] || fail 'Nothing was changed'
stamp=$(date -u +%Y%m%d%H%M%S)
sql "CREATE DATABASE bhed_new_$stamp"
if ! dc exec -T db pg_restore --exit-on-error --no-owner --no-acl -U bhed_owner -d "bhed_new_$stamp" <"$dump"; then
  sql "DROP DATABASE bhed_new_$stamp"
  fail 'The dump could not be restored. Live data is unchanged.'
fi
dc stop app
sql "ALTER DATABASE bhed RENAME TO bhed_old_$stamp"
sql "ALTER DATABASE bhed_new_$stamp RENAME TO bhed"
if dc run --rm --no-deps migrate </dev/null && dc up -d --no-deps --wait --wait-timeout 130 app; then
  echo "Restored: $(dc exec -T db psql -U bhed_owner -d bhed -Atc "$counts" </dev/null)"
  echo "The earlier data is still in the database bhed_old_$stamp."
else
  dc stop app || true
  sql "ALTER DATABASE bhed RENAME TO bhed_failed_$stamp"
  sql "ALTER DATABASE bhed_old_$stamp RENAME TO bhed"
  dc up -d --no-deps --wait --wait-timeout 130 app || fail 'Recovery failed. Check the app log.'
  fail 'The app did not start on the restored data. The earlier data is live again.'
fi
