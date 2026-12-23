FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PYTHONUNBUFFERED=1
# Dependencies first: they change less often than the code.
COPY pyproject.toml uv.lock README.md ./
RUN uv sync --locked --no-dev --no-install-project
COPY src ./src
COPY knowledge ./knowledge
RUN uv sync --locked --no-dev \
    && useradd --system --uid 10001 bizzagent \
    && install -d -o bizzagent /data
USER bizzagent
ENV BIZZAGENT_ENV=prod BIZZAGENT_VAR_DIR=/data BIZZAGENT_MEDIA_DIR=/data/media \
    BIZZAGENT_DATABASE_URL=sqlite:////data/bizzagent.db
VOLUME /data
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s CMD \
    [".venv/bin/python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/health', timeout=2)"]
# One worker: sign-in and model-call limits are counted in memory.
CMD [".venv/bin/uvicorn", "bizzagent.main:app", "--host", "0.0.0.0", "--port", "8000"]
