# Hobby Lifestyle: one container, one port (8080).
FROM python:3.13-slim

# bun builds the web pages (React) that Reflex generates from our Python.
COPY --from=oven/bun:1 /usr/local/bin/bun /usr/local/bin/bun

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
# Build the pages once now, so the container starts quickly.
RUN reflex export --frontend-only --no-zip

EXPOSE 8080
# Reflex serves the pages and the live backend together on port 8080.
CMD ["reflex", "run", "--env", "prod", "--single-port", "--frontend-port", "8080"]
