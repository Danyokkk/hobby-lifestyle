# Hobby Lifestyle 2.0: the Next.js app as one small image.
# Build from the repository root:  docker build -f apps/web/Dockerfile -t hobby-lifestyle .
# Runs as an unprivileged user on port 8080; applies database migrations (schema hl) at start.

FROM node:24-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install -g pnpm@12.28.0 --silent
WORKDIR /repo

# Dependencies first, so code changes do not reinstall them.
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json apps/web/
COPY packages/config/package.json packages/config/
COPY packages/db/package.json packages/db/
COPY packages/cli/package.json packages/cli/
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY apps/web apps/web
COPY packages packages
COPY tsconfig.base.json turbo.json ./
# The build only needs placeholder settings; real values come from the server's .env at run time.
ENV NODE_OPTIONS=--max-old-space-size=2048
RUN pnpm --filter @hobby/db bundle && \
    DATABASE_URL=postgres://build:build@127.0.0.1:5432/build PUBLIC_URL=https://hobby.daan1k.xyz \
    APP_SECRET=build-time-placeholder-not-used-at-runtime pnpm --filter web build

FROM node:24-alpine AS run
# "Today" on the server (streaks, Today, new plans) follows TZ; the app's people are in Cyprus.
# Override with TZ=... in the server's .env for another home time zone.
RUN apk add --no-cache tzdata
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8080 HOSTNAME=0.0.0.0 \
    MIGRATIONS_DIR=/app/db/drizzle TZ=Europe/Nicosia
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
COPY --from=build --chown=node:node /repo/packages/db/dist ./db/dist
COPY --from=build --chown=node:node /repo/packages/db/drizzle ./db/drizzle
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD wget -qO- http://127.0.0.1:8080/ping >/dev/null || exit 1
CMD ["sh", "-c", "node db/dist/migrate.mjs && exec node apps/web/server.js"]
