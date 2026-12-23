#!/usr/bin/env bash
# Starts the containers in deploy/ under a throwaway name, checks them over HTTPS and removes them.
# Needs Docker, which picks two free ports, so 80 and 443 may be in use.
# It never touches a real "bizzagent" installation's data.
set -euo pipefail
cd "$(dirname "$0")/../deploy"
export BIZZAGENT_HOST=localhost BIZZAGENT_HTTP_PORT=0 BIZZAGENT_HTTPS_PORT=0
BIZZAGENT_VAULT_MASTER_KEY=$(head -c 32 /dev/urandom | base64)
export BIZZAGENT_VAULT_MASTER_KEY
work=$(mktemp -d)
compose() { docker compose --env-file /dev/null -p bizzagent-smoke "$@"; }
finish() {
  code=$?
  [ "$code" -eq 0 ] || compose logs --tail 40 || true
  compose down -v --timeout 5 >/dev/null 2>&1 || true
  rm -rf "$work"
  exit "$code"
}
trap finish EXIT
# -k: on localhost Caddy signs its own certificate. The addresses stay https://localhost, as in a
# real installation; only the connection goes to the port Docker picked.
fetch() { curl -ksS --max-time 15 --connect-to "localhost:443:127.0.0.1:$port" "$@"; }
call() { fetch --fail-with-body -b "$work/jar" -c "$work/jar" "$@"; }
ready() {
  for _ in $(seq 60); do
    call -o /dev/null https://localhost/login 2>/dev/null && return
    sleep 1
  done
  echo "the site did not start" >&2
  return 1
}
signed_in() { call https://localhost/v1/me | grep -q '"name":"Sara"'; }

compose up -d --build --quiet-pull
port=$(compose port proxy 443 | head -n 1)
port=${port##*:}
ready
echo "ok: pages load over HTTPS"

call -o /dev/null -H 'Origin: https://localhost' -H 'Content-Type: application/json' \
  -d '{"email":"sara@example.com","password":"a long enough password","name":"Sara","workspace":"Kuri","kind":"team"}' \
  https://localhost/v1/auth/signup
signed_in
grep -q "TRUE.*session" "$work/jar" || { echo "the session cookie is not Secure" >&2; exit 1; }
echo "ok: sign-up works and the cookie is HTTPS-only"

status=$(fetch -o /dev/null -w '%{http_code}' -X POST -H 'Origin: https://evil.example' https://localhost/v1/auth/logout)
[ "$status" = 403 ] || { echo "a foreign site got $status" >&2; exit 1; }
echo "ok: other sites are refused"

# The same steps as the runbook's "Backups".
compose exec -T backend .venv/bin/python -m bizzagent.db.backup /data/backup.db
compose cp backend:/data/backup.db "$work/backup.db" >/dev/null 2>&1
compose exec -T backend rm /data/backup.db
compose up -d --force-recreate --wait backend >/dev/null 2>&1
signed_in
echo "ok: data survives a new container"

compose stop backend >/dev/null 2>&1
# Empty the database first, so that only the backup can bring the account back.
compose run --rm -T --no-deps backend sh -c 'rm -f /data/bizzagent.db*' 2>/dev/null
compose run --rm --no-deps -T backend sh -c \
  'rm -f /data/bizzagent.db-wal /data/bizzagent.db-shm && cat > /data/bizzagent.db' <"$work/backup.db" 2>/dev/null
compose up -d --wait backend >/dev/null 2>&1
signed_in
echo "ok: a backup restores"
