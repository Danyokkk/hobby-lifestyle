# Hobby Lifestyle: one container, one port (8080).
#   docker compose up --build   ->   http://localhost:8080
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    REFLEX_TELEMETRY_ENABLED=false \
    DATA_DIR=/data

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
# Build the pages once now, so the container starts quickly.
RUN reflex export --frontend-only --no-zip

# Accounts (hobby.db), admin rules and the live calendar feeds live here (mount a volume to keep them).
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8080/ping')" || exit 1

# Reflex serves the pages and the live backend together on port 8080.
CMD ["reflex", "run", "--env", "prod", "--single-port", "--frontend-port", "8080"]
