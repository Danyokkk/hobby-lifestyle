# Hobby Lifestyle

Learn any hobby with a coach that plans every session. Say what you want to reach ("Play five
songs around a campfire by March"), and Hobby Lifestyle writes a week-by-week curriculum, puts
every lesson into your free time and your Google Calendar, coaches you through each session live,
and keeps you going with streaks, XP and tiny daily habits.

**Live app:** <https://hobby.daan1k.xyz> (press **Try the live demo**) ·
**Backup address** (for networks that block daan1k.xyz): <https://hobby-lifestyle.pages.dev>

![Landing page](docs/screenshots/v2-landing.jpg)

<p>
  <img src="docs/screenshots/v2-today.jpg" width="49%" alt="Today with the first-visit live tutorial">
  <img src="docs/screenshots/v2-lesson.jpg" width="49%" alt="Lesson mode with a step timer">
</p>
<p>
  <img src="docs/screenshots/v2-calendar.jpg" width="49%" alt="Week calendar with drag to reschedule">
  <img src="docs/screenshots/v2-admin.jpg" width="49%" alt="Assistant control room for admins">
</p>

## What it does

- **AI curriculum, streamed live.** Weekly milestones and a lesson for every session (steps,
  minutes, coaching tips, real tutorials) appear week by week in a few seconds. Without AI, a
  built-in plan for any hobby is ready instantly.
- **Lesson mode.** Every session opens as a timed lesson: a ring timer per step, a chime between
  steps, tutorials, voice notes, and a celebration with XP at the end.
- **Calendar.** Day, week, month and agenda views; drag a session to move it.
- **Google Calendar, both ways.** One click creates a calendar called "Hobby Lifestyle". Moving or
  deleting an event in Google changes the plan too. Only that calendar is ever touched.
- **Hobby Lifestyle Assistant.** Ask by typing or by voice, and hear the answer. It acts in the app
  (move, finish, skip or add sessions, add habits, open pages, start tutorials). It learns from
  conversations: a reviewer job turns them into FAQ answers, coaching tips and corrections, and
  admins watch and steer that in the control room, which shows when the loop last ran. Voice is
  transcribed by the AI in the app's language, so it works in every browser. Learning is on by default, disclosed, and can
  be switched off in Settings.
- **Live tutorials.** Guided tours spotlight the real screen; the assistant starts them on request.
- **Notifications.** A bell lists what needs you now: today's lesson, a streak at risk, habits left,
  close deadlines, a calendar to reconnect, and recent XP.
- **Habits, streaks, XP and levels**, a skill board per goal, stats, and a community leaderboard.
- **English and Russian.** The language switch in Settings changes the whole app and the assistant.
- **Your AI, any AI.** An MCP server for ChatGPT, Claude, Gemini, Cursor and OpenClaw, a REST API,
  and the `hobby` command line. Setups are on the Connections page.

How it compares with TickTick and Voiset, and why: [docs/research/competitors.md](docs/research/competitors.md).

## Stack

| Part | Choice |
| --- | --- |
| App | Next.js 16 (App Router, Turbopack), React 19, TypeScript strict |
| UI | Tailwind CSS 4, Motion, Radix, cmdk, Recharts, Onest and JetBrains Mono |
| Data | Postgres (Supabase) with Drizzle ORM, everything in the schema `hl` |
| Sign-in | Better Auth: email and password, Google, passkeys |
| AI | OpenAI Responses API, streamed; Web Speech API for dictation and speech |
| Repository | pnpm workspaces and Turborepo: `apps/web`, `packages/{db,config,cli}` |
| Checks | Vitest, Playwright, ESLint, GitHub Actions (types, lint, tests, build, the Docker image clicked through, secret scan) |

## Run it

You need Node 22+, pnpm and a Postgres database.

```bash
pnpm install
cp .env.example .env          # fill in DATABASE_URL, APP_SECRET and, for AI, OPENAI_API_KEY
pnpm db:migrate
pnpm dev                      # http://localhost:3005
```

Settings live in `.env` (checked at start, the app stops with a clear message if one is wrong):

| Name | What |
| --- | --- |
| `DATABASE_URL` | Postgres connection |
| `APP_SECRET` | 16+ random characters; signs sessions |
| `PUBLIC_URL` | The address people open, e.g. `https://hobby.daan1k.xyz` |
| `OPENAI_API_KEY`, `MODEL` | Turns on the AI planner and assistant |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in and Calendar; redirect URI `${PUBLIC_URL}/auth/google/callback` |
| `ADMIN_PASSWORD` | Opens `/admin` |

Checks: `pnpm -r typecheck`, `pnpm --filter web lint`, `pnpm -r test`, and with the app running `pnpm --filter web test:e2e`.

## Connect an AI or automate

Create a token on **Connections**, then:

```bash
claude mcp add --transport http hobby-lifestyle https://hobby.daan1k.xyz/api/mcp --header "Authorization: Bearer hl_…"
```

ChatGPT, Claude.ai and other connectors take the URL `https://hobby.daan1k.xyz/api/mcp/hl_…`.
Tools: `get_overview`, `list_sessions`, `move_session`, `complete_session`, `skip_session`,
`add_session`, `create_habit`, `create_goal`.

OpenClaw (2026.6 or newer) connects natively:

```bash
openclaw mcp add hobby-lifestyle --url https://hobby.daan1k.xyz/api/mcp/hl_… --transport streamable-http
openclaw mcp doctor hobby-lifestyle --probe
```

Any other stdio MCP client works through `npx -y mcp-remote https://hobby.daan1k.xyz/api/mcp/hl_…`.

The command line (Node 22+):

```bash
npm install -g https://github.com/Danyokkk/hobby-lifestyle/archive/refs/heads/main.tar.gz
hobby login hl_…
hobby today
hobby ask "move tonight's session to tomorrow 19:00"
```

## Hosting

The app runs as one Docker image (`apps/web/Dockerfile`) on a VPS behind Caddy; it applies its
database migrations at start. A timer on the server deploys `main` after CI passes and rolls back
if the new version does not answer. `infra/backup-proxy` is the Cloudflare Pages worker behind the
backup address. Accounts from version 1 move with `pnpm db:import-legacy` (passwords, Google
sign-in, goals, sessions and calendar connections keep working).

## License

[MIT](LICENSE).

## Credits

Project 5 by Sasha, Igor and Danylo. Developed by [daan1k](https://daan1k.xyz).
