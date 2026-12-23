# Hobby Lifestyle

**You always know what to practise next, and it fits the time you really have.**

Say what you want to reach ("Play five songs around a campfire") and when you are free. Hobby Lifestyle writes a
plan, puts every session into your free time and your Google Calendar, runs the session with you step by step, and
moves it when life gets in the way.

**Live app:** <https://hobby.daan1k.xyz> (see your first week without an account, or press **Try the live demo**) ·
**Backup address** (for networks that block daan1k.xyz): <https://hobby-lifestyle.pages.dev>

![Home page](docs/screenshots/v3-home.jpg)

<p>
  <img src="docs/screenshots/v3-today.jpg" width="49%" alt="Today: tonight's session with Start session and Only have 10 minutes">
  <img src="docs/screenshots/v3-session.jpg" width="49%" alt="A session with its steps and timer">
</p>
<p>
  <img src="docs/screenshots/v3-plan.jpg" width="49%" alt="Plan: the week with sessions in the free times">
  <img src="docs/screenshots/v3-hobby.jpg" width="49%" alt="A hobby: the next session and the path to the goal">
</p>
<p align="center">
  <img src="docs/screenshots/v3-phone.jpg" width="80%" alt="On a phone: first week before an account, Today, Plan and a session">
</p>

## What it does

Four places and one coach, the same on a phone and on a computer:

| Place | The question it answers |
| --- | --- |
| **Today** | What do I do now? One session, with **Start session** and **Only have 10 minutes**. |
| **Plan** | When? List, week and month; drag a session to move it. |
| **Hobbies** | Where am I going? The next session, the path week by week, skills, videos and courses. |
| **Progress** | Is it working? Your numbers, small habits and the leaderboard. |
| **Coach** | Anything else: ask by typing or by voice; it acts in the app, you confirm, and everything can be undone. |

- **Your first week before an account.** Three questions on `/start`, then the real first week. Keep it with an account.
- **A plan for every hobby.** The AI coach writes it week by week while you watch. Without AI there are built-in
  lessons for ten hobbies and general ones for any other, in English and Russian.
- **Sessions that run themselves.** A timer per step, tips, videos, notes, and comments from the coach around the timer.
- **Missing one is normal.** A missed session moves to your next free time and says so once.
- **Google Calendar, both ways.** One click creates a calendar called "Hobby Lifestyle". Moving or deleting an event in
  Google changes the plan too. Only that calendar is ever touched.
- **English and Russian** everywhere, in the browser's language at first and changeable at any time.
- **Any AI app.** An MCP server for ChatGPT, Claude, Gemini, Cursor and OpenClaw, a REST API, and the `hobby` command
  line. Setups are under your picture, in Connected apps.

Why it is built this way: [docs/product-strategy.md](docs/product-strategy.md).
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

Create a token in **Connected apps** (under your picture), then:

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

## AI Coach providers

The coach (chat, voice, on-screen help) runs through one server route, `/api/assistant`; keys never reach
the browser. Set any one key in `.env`. Providers are tried in this order, and a busy one hands over to the next:

| Provider | Model (default) | Free allowance (Dec 2026, from the providers' docs) | Notes |
| --- | --- | --- | --- |
| **Groq** (`GROQ_API_KEY`) | `openai/gpt-oss-120b` | 30 requests/min, 1,000/day, 8,000 tokens/min, 200,000 tokens/day | Chosen default: fast, OpenAI-compatible tool calling, no card needed. Also does voice (Whisper) for free. |
| OpenRouter (`OPENROUTER_API_KEY`) | `google/gemma-4-31b-it:free` | 20 requests/min, 50/day (1,000/day after a one-time $10 top-up) | Fallback. |
| Gemini (`GEMINI_API_KEY` + `AI_ALLOW_GEMINI=1`) | `gemini-3.5-flash-lite` | Generous | Opt-in only: the free tier may use prompts for training and is not offered to users in the EEA, UK or Switzerland. |
| OpenAI (`OPENAI_API_KEY`) | `MODEL` | Paid | Used when set (also for the plan writer). |

Why Groq: the only free tier that combines reliable tool calling (the coach acts through tools), streaming,
low latency and a usable daily allowance, with no training on your data by default. Mistral has no free
tier; Cloudflare Workers AI (10,000 neurons/day) and a local Ollama work through any OpenAI-compatible URL
but need more setup.

What protects the allowance and the people using it:
- Per person: `COACH_PER_MINUTE` (8) and `COACH_PER_DAY` (120) messages; per provider, a requests-per-minute
  guard a little under its free limit, and a rest period after a 429.
- When no model can answer (busy, limit, no key), the coach says so calmly and quick actions still work
  ("10 minutes now", "plan my week", "move my next session", a timer, opening pages).
- Messages are capped at 1,500 characters; history, screen labels and tool results are trimmed and fenced as
  data; text that tries to rewrite the rules is flagged to the model; every tool argument is checked again on
  the server (own sessions and goals only, the app's own pages only, videos only from the lesson's tutorials).
- Anything that changes your plan is a proposal: you press Confirm, and Undo puts it back.

Speech: the browser's own speech recognition when available (nothing is uploaded), otherwise the recording is
transcribed on the server (OpenAI, or Groq Whisper). Replies are read aloud with the browser's voices.
Hands-free and hold-to-talk modes and the voice language are in the coach's settings.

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
