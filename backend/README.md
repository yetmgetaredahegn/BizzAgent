# BizzAgent backend

FastAPI service for BizzAgent. See the repository README for setup.

```bash
uv sync --group dev
uv run uvicorn bizzagent.main:app --reload
```

Data is stored in `backend/var/bizzagent.db` (SQLite). Set `BIZZAGENT_DATABASE_URL` to move it
and `BIZZAGENT_ENV=prod` on a server: cookies then need HTTPS and the old demo endpoints are off.

Check a change:

```bash
uv run ruff check src tests && uv run ruff format --check src tests
uv run mypy src && uv run pytest
```

Heavy local models are optional extras: `uv sync --extra speech --extra vision --extra llm-local`.
