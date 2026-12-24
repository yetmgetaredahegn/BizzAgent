# Runbook

> **What this is:** operating BizzAgent: configuration, jobs, providers, incidents.
> **Who reads it:** whoever runs an environment.
> **Last reviewed:** 2026-12-23

## Configuration

- All settings are `BIZZAGENT_*` environment variables (see `backend/.env.example`). Production
  secrets come from the secret manager, never from files in the repo.
- `BIZZAGENT_ENV` is `dev`, `test` or `prod`. It selects the model map per role
  ([ADR-0006](../architecture/adr/0006-pluggable-llm-per-role.md)).

## Running

```bash
cd backend && uv run uvicorn bizzagent.main:app --host 0.0.0.0 --port 8000
```

## Deploy on one server

[deploy/compose.yaml](../../deploy/compose.yaml) runs the web app, the backend and Caddy, which gets
and renews the HTTPS certificate. HTTPS is required: in `prod` the session cookie is sent over HTTPS
only. You need Docker with Compose, a domain name that points to the server, and ports 80 and 443
open.

```bash
cd deploy
cp .env.example .env      # set BIZZAGENT_HOST and BIZZAGENT_VAULT_MASTER_KEY
docker compose up -d --build
```

- To update, back up first, then pull the new code and run the last command again. The database is
  upgraded when the backend starts.
- Run one backend only. Sign-in and model-call limits are counted in its memory, and SQLite lives on
  its disk (the `data` volume). `docker compose down -v` **deletes that volume**.
- `NEXT_PUBLIC_API_MODE` and `BIZZAGENT_API_URL` are fixed when the web image is built.
- To try it on your own machine, set `BIZZAGENT_HOST=localhost`. The browser will warn about the
  certificate, because Caddy signs its own there.
- `scripts/smoke_deploy.sh` starts everything under a throwaway name, checks sign-up, restarts and
  backups, then removes it. Docker picks free ports for it, so 80 and 443 may be in use. CI runs it
  on every pull request.
- To let people reset a password themselves, add the mail settings from `.env.example`. This also
  turns on [email confirmation](#email-confirmation).
- Sign-ups are not limited per visitor, and each one sends a mail. Before opening the service to
  everyone, add a limit at the proxy or your provider.

### Backups

Do not copy the database file of a running server: recent changes can be missing. Use:

```bash
docker compose exec backend .venv/bin/python -m bizzagent.db.backup /data/backup.db
docker compose cp backend:/data/backup.db ./bizzagent-$(date +%F).db
docker compose exec backend rm /data/backup.db
```

Copy the file to another machine. It holds personal data. Keep `BIZZAGENT_VAULT_MASTER_KEY` somewhere
else: saved AI keys cannot be opened without it, and can be opened by anyone who has both.

To restore, from `deploy/`:

```bash
docker compose stop backend
docker compose run --rm --no-deps -T backend sh -c \
  'rm -f /data/bizzagent.db-wal /data/bizzagent.db-shm && cat > /data/bizzagent.db' < bizzagent-2026-12-23.db
docker compose up -d backend
```

## Forgotten passwords

With mail set up, "Forgot your password?" sends a link that works once, for 60 minutes. Without it,
the page tells people to ask you. First make sure you are talking to the owner of the account, for
example by calling a number you already know. An email or chat message alone is not proof. Then:

```bash
docker compose exec backend .venv/bin/python -m bizzagent.services.reset_link person@example.com
```

Send them the link privately: whoever opens it first gets the account. Using it signs out every device.

## Email confirmation

Whoever reads the mail of an address can reset the password of its account, so a mistyped address
gives the account to a stranger. With mail set up, a new account gets a link that works once, for 24
hours. Until it is used, the person cannot invite, join a team or connect an agent. Accounts made
before mail was set up, or before this version, are asked too. What they already share keeps working.

People correct a wrong address in Settings → Account and data. A confirmed address gets a message
when it is replaced, which asks its owner to answer if it was not them: read the inbox of
`BIZZAGENT_MAIL_FROM`.

If nothing arrives, look for `mail confirm was not sent` in `docker compose logs backend`.

## Changing the database

The schema is versioned with Alembic in `backend/src/bizzagent/db/migrations/versions`. The backend
applies missing versions when it starts.

1. Change `db/models.py`.
2. `cd backend && uv run python -m bizzagent.db.new_migration "what changed"`
3. Read the generated file and correct it. A renamed column shows up as a drop and an add, which
   would lose its data.
4. Run the tests: one fails when the models and the versions differ.

Never edit a version that has been released. To go back, restore a backup.

## Jobs (from C4)

Idempotent; schedule with cron or a hosted scheduler:

```cron
# m h dom mon dow  command
7 * * * *   cd /srv/bizzagent/backend && uv run bizzagent jobs run deadline_reminders
17 3 * * *  cd /srv/bizzagent/backend && uv run bizzagent jobs run opportunity_watch
27 6 * * 1  cd /srv/bizzagent/backend && uv run bizzagent jobs run weekly_checkin
```

Each run is recorded in `audit_events`. Running a job twice is a no-op.

## Providers checklist (before enabling one)

| Provider | Before enabling |
|---|---|
| Hosted LLM | Data-processing terms and a no-training setting recorded; keys in the secret manager; fallbacks configured |
| Speech | am/om word error rate measured on recorded samples and recorded in LANGUAGE_SUPPORT §5 |
| Search | Terms of service allow the use; rate limits configured |
| Payments | Sandbox tested; webhook secret set; idempotency verified |

## Incidents

| Symptom | First check |
|---|---|
| Turns fail for one language | Language guard fallback rate; provider status for that role |
| Missions stuck "running" | Checkpointer health; pending interrupts in the inbox; job scheduler |
| Credits charged on failure | `usage_events` with `status=failed`; run the refund job; file a bug (this breaks an invariant) |
| Cross-tenant data reported | Treat as a security incident: revoke tokens, audit `audit_events`, notify |

## Run the product locally (real backend)

```bash
# terminal 1
cd backend && uv sync --group dev && uv run uvicorn bizzagent.main:app --port 8000
# terminal 2
cd web && npm ci && NEXT_PUBLIC_API_MODE=http npm run dev
```

Open http://localhost:3000 and create an account. The browser talks only to the web server, which
forwards `/v1` to `BIZZAGENT_API_URL`. `NEXT_PUBLIC_API_MODE` is fixed at build time. Without it
the web is the prototype on fictional data; in `http` mode prototype screens cannot be reached.

If the web runs on another origin, add it to `BIZZAGENT_FRONTEND_ORIGINS`, or writes are refused
with `origin_refused`.

### Keys for AI models

- **Production** needs `BIZZAGENT_VAULT_MASTER_KEY` (see `backend/.env.example`). Without it people cannot
  save a key. Back it up: if it is lost, everyone has to enter their key again.
- **On your own machine** a master key is created in `backend/var/master.key`.
- **A model on your own machine** (Ollama, LM Studio): start the backend with
  `BIZZAGENT_ALLOW_PRIVATE_ENDPOINTS=true`, then in Settings → AI choose "Another OpenAI-compatible
  service", for example `http://localhost:11434/v1` with any text of eight characters or more as the key.
  Never set this on a service other people use: it lets them reach your network.

### Browser tests

`web/e2e` drives the product in a real browser against its own backend and an empty temporary
database. It checks the whole Builder flow, accessibility (axe) and sideways scrolling. CI runs it
on every pull request.

```bash
cd web
npx playwright install --only-shell chromium   # once
NEXT_PUBLIC_API_MODE=http BIZZAGENT_API_URL=http://127.0.0.1:8100 npm run build
npm run test:e2e
```
