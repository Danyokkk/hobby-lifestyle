# Hobby Lifestyle: one container, one port (8080).
#   docker compose up --build   ->   http://localhost:8080
FROM python:3.13-slim

# REFLEX_API_URL: the pages reach the server at the address they were opened from; this
# is only the local fallback (http://localhost:8080). On https the port is dropped.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    REFLEX_TELEMETRY_ENABLED=false \
    DATA_DIR=/data \
    PORT=8080 \
    REFLEX_API_URL=http://localhost:8080

# bun builds the web pages (React) that Reflex generates from the Python code.
# Pinned to the version Reflex 0.10 installs itself.
COPY --from=oven/bun:1.4.2 /usr/local/bin/bun /usr/local/bin/bun

# The app runs as a normal user, never as root.
RUN useradd --create-home --uid 1000 app && mkdir -p /data /app && chown app:app /data /app
WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY --chown=app:app . .
USER app
# Build the pages once now. scripts/serve.py serves them without building again, so the
# container starts in seconds even on a small server.
RUN reflex export --frontend-only --no-zip

# Accounts (hobby.db), admin rules and the live calendar feeds live here (mount a volume to keep them).
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f\"http://localhost:{os.environ.get('PORT', '8080')}/ping\")" || exit 1

# One process serves the built pages and the live backend together on PORT (8080).
CMD ["python", "scripts/serve.py"]
