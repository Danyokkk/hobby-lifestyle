# Hobby Lifestyle in one container.
#
# Stage 1 (builder) installs Python packages and builds the web frontend.
# Stage 2 (runtime) serves it: Caddy hands out the built pages on one port and
# forwards live traffic (websocket events) to the Reflex backend on :8000.
# Based on the production example in the reflex-dev/reflex repository.

ARG PORT=8080
# Address the browser uses to reach the backend. Default: this machine.
# To open the app from another device, build with --build-arg API_URL=http://<your-ip>:8080
ARG API_URL

# ---------- stage 1: build ----------
FROM python:3.13-slim AS builder

# uv installs Python packages fast; bun installs and builds the JS frontend.
COPY --from=ghcr.io/astral-sh/uv:0.12 /uv /bin/uv
COPY --from=oven/bun:1 /usr/local/bin/bun /usr/local/bin/bun
ENV UV_COMPILE_BYTECODE=1 UV_NO_CACHE=1 PATH="/app/.venv/bin:$PATH"

WORKDIR /app

# Dependencies first, so Docker reuses this layer when only code changes.
COPY requirements.txt .
RUN uv venv && uv pip install -r requirements.txt

COPY . .

ARG PORT API_URL
# Build the frontend into static files. No BuildKit-only features are used,
# so this works with every Docker setup (Docker Desktop, Colima, Linux, CI).
RUN REFLEX_API_URL=${API_URL:-http://localhost:$PORT} reflex export --frontend-only --no-zip

# ---------- stage 2: run ----------
FROM python:3.13-slim

# Redis keeps per-visitor state for the backend; Caddy is the web server.
RUN apt-get update -y && apt-get install -y --no-install-recommends redis-server \
    && rm -rf /var/lib/apt/lists/*
COPY --from=caddy:2 /usr/bin/caddy /usr/bin/caddy

ARG PORT
ENV PATH="/app/.venv/bin:$PATH" PORT=$PORT REFLEX_REDIS_URL=redis://localhost PYTHONUNBUFFERED=1

WORKDIR /app
# Run as a normal user, not root.
RUN adduser --disabled-password --gecos "" --home /app reflex && chown reflex /app
COPY --chown=reflex --from=builder /app/.venv .venv
COPY --chown=reflex --from=builder /app/.web/backend .web/backend
COPY --from=builder /app/.web/build/client /srv
COPY --chown=reflex . .
USER reflex

EXPOSE $PORT

# Answers once the backend is up (Caddy forwards /ping to it).
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=5 \
    CMD python -c "import os,urllib.request; urllib.request.urlopen(f'http://localhost:{os.environ[\"PORT\"]}/ping')"

# Start Caddy and Redis in the background, then the Reflex backend in front.
CMD ["sh", "-c", "caddy start --config Caddyfile && redis-server --daemonize yes && exec reflex run --env prod --backend-only"]
