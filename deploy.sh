#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
export LC_ALL=C
op=${1:-help}
state=${BHED_STATE_DIR:-"$HOME/.config/bhed-vps"}
fail(){ echo "BHED: $*" >&2; exit 1; }
case "$op" in
 help|--help|-h) echo 'bash deploy.sh init https://your-domain [port] | doctor | release | update | status | backup | verify-backup DUMP | rollback | invite'; exit 0;;
 init|doctor|release|update|status|backup|verify-backup|rollback|invite) ;;
 *) fail 'Unknown operation. See bash deploy.sh help';;
esac
[[ "$state" = /* && "$state" != / && ! -L "$state" ]] || fail 'Unsafe state directory'
mkdir -p "$state"
state=$(cd "$state" && pwd -P)
[[ "$state" != "$HOME" && "$state" != "$(pwd -P)" && "$state" != "$(pwd -P)"/* ]] || fail 'Keep configuration outside the repo'
[[ -O "$state" ]] || fail 'State folder has a different owner'
if [[ ! -f "$state/config.env" && -n "$(ls -A "$state")" && ! -f "$state/deploy.lock" ]]; then fail "Choose a dedicated empty directory"; fi
chmod 700 "$state"
cfg="$state/config.env"
command -v flock >/dev/null || fail 'Linux VPS with flock required'
exec 9>"$state/deploy.lock"
flock -n 9 || fail 'Another BHED operation is running'
if [[ $op == init ]]; then
 [[ ! -e "$cfg" && ! -L "$cfg" ]] || fail 'Configuration already exists. Secrets were not changed.'
 origin=${2:-}
 port=${3:-4197}
 [[ "$origin" =~ ^https://[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$ ]] || fail 'Provide an HTTPS origin with no trailing slash'
 if ! [[ "$port" =~ ^[1-9][0-9]{3,4}$ ]] || ((port<1024 || port>65535)); then fail 'Invalid local port'; fi
 command -v openssl >/dev/null || fail 'Install openssl'
 tmp=$(mktemp "$state/.env.XXXXXX")
 trap 'rm -f "$tmp"' EXIT
 printf 'PUBLIC_ORIGIN=%s\nBHED_PORT=%s\n' "$origin" "$port" >"$tmp"
 for key in DB_OWNER_PASSWORD DB_APP_PASSWORD SESSION_SECRET; do
  secret=$(openssl rand -hex 32)
  printf '%s=%s\n' "$key" "$secret" >>"$tmp"
 done
 mv "$tmp" "$cfg"
 echo "Created $cfg. Store an encrypted copy separately."
 exit 0
fi
[[ -f "$cfg" && ! -L "$cfg" && -O "$cfg" ]] || fail 'Run init as this VPS user first'
chmod 600 "$cfg"
unset DB_OWNER_PASSWORD DB_APP_PASSWORD PUBLIC_ORIGIN BHED_PORT SESSION_SECRET COMPOSE_FILE COMPOSE_PROFILES
port=$(sed -n 's/^BHED_PORT=//p' "$cfg")
if ! [[ "$port" =~ ^[1-9][0-9]{3,4}$ ]] || ((port<1024 || port>65535)); then fail 'Invalid port'; fi
command -v docker >/dev/null || fail 'Docker required'
docker compose version >/dev/null
docker info >/dev/null
tag(){ [[ "$1" =~ ^[0-9a-f]{40}$ ]] || fail 'Invalid stored version'; }
current=''
if [[ -f "$state/current" ]]; then current=$(cat "$state/current"); tag "$current"; fi
export BHED_TAG=${current:-unreleased}
dc(){ docker compose --env-file "$cfg" -p bhed -f ops/compose.yaml "$@"; }
dc config --quiet
backup(){
 mkdir -p "$state/backups"
 local dest
 dest=$(mktemp "$state/backups/$(date -u +%Y%m%dT%H%M%SZ)-${current:-initial}.XXXXXX")
 if ! dc exec -T db pg_dump -U bhed_owner -d bhed -Fc >"$dest" || [[ ! -s "$dest" ]] || ! dc exec -T db pg_restore --list <"$dest" >/dev/null; then
  rm -f "$dest"
  fail 'Backup failed. Release stopped.'
 fi
 mv "$dest" "$dest.dump"
 echo "Backup $dest.dump"
}
verify(){
 [[ -s "$1" ]] || fail 'A non-empty dump is required'
 # A disposable instance without networking or any production volume.
 docker run --rm -i --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325 sh -ec '
   cat >/tmp/test.dump
   docker-entrypoint.sh postgres -c listen_addresses="" >/tmp/db.log 2>&1 &
   pid=$!
   i=0
   until [ -s "$PGDATA/postmaster.pid" ] && [ "$(head -1 "$PGDATA/postmaster.pid")" = "$pid" ] && pg_isready -q -U postgres; do
    i=$((i+1)); [ "$i" -lt 90 ] || exit 1; sleep 1
   done
   pg_restore --exit-on-error --no-owner --no-acl -U postgres -d postgres /tmp/test.dump
   psql -U postgres -d postgres -Atc "SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname = current_schema()" | grep -Eq "^[1-9][0-9]*$"
   kill -TERM "$pid"; wait "$pid"
 ' <"$1"
 echo 'Disposable restore passed. Verify application-level checks separately.'
}
smoke(){
 curl --fail --silent --show-error --max-time 10 "http://127.0.0.1:$port/health/ready" >/dev/null &&
 curl --fail --silent --show-error --max-time 10 "http://127.0.0.1:$port/" >/dev/null
}
switch_to(){
 export BHED_TAG="$1"
 dc up -d --no-deps --wait --wait-timeout 130 app && smoke
}
record(){
 if [[ -n "$current" && "$1" != "$current" ]]; then printf '%s\n' "$current" >"$state/.previous"; mv "$state/.previous" "$state/previous"; fi
 printf '%s\n' "$1" >"$state/.current"
 mv "$state/.current" "$state/current"
}
case "$op" in
 doctor)
  command -v curl >/dev/null || fail "Install curl"
  command -v git >/dev/null || fail "Install git"
  help_text=$(docker compose up --help)
  grep -q -- '--wait-timeout' <<<"$help_text" || fail 'Upgrade Docker Compose'
  [[ -f Dockerfile && -f scripts/verify-release.sh ]] || fail 'Foundation only. Implement the release contract first.'
  echo "Compose config valid. Check available RAM, disk, DNS, port $port and Caddy before release."
  df -h .
  ;;
 status) echo "Recorded image: $BHED_TAG"; dc ps;;
 backup) backup;;
 verify-backup) verify "${2:-}";;
 invite) [[ -n "$current" ]] || fail 'No deployed release'; dc exec -T app node dist/admin.js invite;;
 rollback)
  [[ -s "$state/previous" && -n "$current" ]] || fail 'No prior image'
  target=$(cat "$state/previous"); tag "$target"
  docker image inspect "bhed-app:$target" >/dev/null
  if switch_to "$target"; then record "$target"; echo "Restored image $target. Database unchanged."
  else switch_to "$current" || fail 'Rollback and recovery failed. Check app logs.'; fail 'Rollback failed. Current image restored.'; fi
  ;;
 release|update)
  command -v curl >/dev/null || fail "Install curl"
  command -v git >/dev/null || fail "Install git"
  [[ -f Dockerfile && -f scripts/verify-release.sh ]] || fail 'No application release files. Complete development first.'
  [[ "$(git rev-parse --show-toplevel)" == "$(pwd -P)" ]] || fail 'Run from the BHED repository root'
  changes=$(git status --porcelain)
  [[ -z "$changes" ]] || fail 'Use a clean release checkout'
  next=$(git rev-parse HEAD); tag "$next"
  if [[ $op == update && -z "$current" ]]; then fail 'Use release for first install'; fi
  if [[ $op == release && -n "$current" ]]; then fail 'Use update for an existing service'; fi
  if [[ $current == "$next" ]]; then smoke; echo 'Already running and healthy.'; exit; fi
  if [[ -z "$current" && ! -f "$state/bootstrap" ]]; then
   containers=$(dc ps -aq)
   [[ -z "$containers" ]] || fail 'Existing BHED containers. Inspect installation before first release.'
   volumes=$(docker volume ls --format "{{.Name}}")
   if grep -Fxq bhed_pgdata <<<"$volumes"; then fail 'Existing data volume. Reconcile the original deployment state first.'; fi
  fi
  export BHED_TAG="$next"
  bash scripts/verify-release.sh "$next"
  changes=$(git status --porcelain)
  [[ -z "$changes" && "$(git rev-parse HEAD)" == "$next" ]] || fail 'Checkout changed during verification'
  docker build --pull -t "bhed-app:$next" .
  if [[ -n "$current" ]]; then
   docker image inspect "bhed-app:$current" >/dev/null
   backup
  else
   touch "$state/bootstrap"
   dc up -d --wait --wait-timeout 130 db
  fi
  dc run --rm --no-deps migrate
  if switch_to "$next"; then
   record "$next"; rm -f "$state/bootstrap"; echo "BHED ready on 127.0.0.1:$port at revision $next"
  else
   if [[ -n "$current" ]]; then switch_to "$current" || fail 'Recovery failed. Inspect logs.'; echo "Restored $current"
   else dc stop app || true; fi
   fail 'New app failed readiness. Database retained.'
  fi
  ;;
esac
