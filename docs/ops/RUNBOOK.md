# Runbook

> **What this is:** operating BizzAgent: configuration, jobs, providers, incidents.
> **Who reads it:** whoever runs an environment.
> **Last reviewed:** 2026-10-02

## Configuration

- All settings are `BIZZAGENT_*` environment variables (see `backend/.env.example`). Production
  secrets come from the secret manager, never from files in the repo.
- `BIZZAGENT_ENV` is `dev`, `test` or `prod`. It selects the model map per role
  ([ADR-0006](../architecture/adr/0006-pluggable-llm-per-role.md)).

## Running

```bash
cd backend && uv run uvicorn bizzagent.main:app --host 0.0.0.0 --port 8000
```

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
