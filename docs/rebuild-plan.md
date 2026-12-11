# Hobby Lifestyle 2.0: rebuild plan (sponsor showcase, Saturday 12 Dec 2026)

Goal: replace the Python/Reflex app with a Next.js + TypeScript app that beats TickTick and Voiset on hobbies
(see `docs/research/competitors.md`), keeps every existing account, and runs on the VPS at https://hobby.daan1k.xyz.

## Decisions
- **Stack:** pnpm + Turborepo monorepo, TypeScript strict, Next.js 16 (App Router), React 19, Tailwind v4, shadcn/ui-style
  components written in the repo, Motion for animation, Drizzle ORM on the existing Supabase Postgres, Better Auth
  (email and password, Google, passkeys, demo account), zod env schema, Vitest, Playwright, ESLint, Prettier, GitHub Actions.
- **Data:** the new app lives in its own Postgres schema `hl` in the same Supabase database. The old app keeps running
  until the switch. A one-time migration copies every account (passwords keep working: the old scrypt hashes are
  verified as they are), goal, plan, session, points and Google Calendar connection.
- **AI:** the OpenAI Responses API, called directly with streaming (key access: `gpt-6-luna`, `gpt-transcribe`). Speed comes
  from low reasoning effort for chat, streaming every word, a curriculum-only model call, and the dates and times scheduled by code.
  A provider setting (OpenAI-compatible base URL and model) lets the admin point it at another gateway.
- **Look:** the "professional configuration": Onest and JetBrains Mono, a monochrome ink scale, hairline borders, 20px+
  radii, black pill primary buttons, motion tokens (ease `cubic-bezier(.22,.7,.2,1)`, 120/200/280 ms). It adds
  **Hobby orange** (`#EE6A35`, deep `#D9541E`) as the single accent for progress, streaks, XP and active states. Light and dark
  themes follow the system, with a toggle.
- **Demo network:** the venue's WatchGuard filter blocks `daan1k.xyz`. Two fixes are planned:
  (1) ask the network admin to allow `hobby.daan1k.xyz` (the best fix), and (2) a backup address on `*.pages.dev`
  (a Cloudflare proxy to the VPS; that domain passes the filter), tested from the venue network.

## What ships (P0 = must be in the demo)
| # | Area | Content | P |
|---|---|---|---|
| 1 | Landing | Hero with animated hobby orbit, scroll-driven story (say it, plan, calendar, lesson, streak, AI tools), comparison with TickTick and Voiset, "Developed by daan1k" chrome-shimmer credit linking daan1k.xyz | P0 |
| 2 | Auth | Email and password, Google, passkey, one-click demo account, old accounts migrated | P0 |
| 3 | Onboarding | Hobby (built-in or your own), goal by voice or text, level, deadline, free time on a week grid, plan **streamed live**, celebration | P0 |
| 4 | Today | Next session hero with "Start lesson", streak flame, XP ring, habits check-in, goal countdown, AI tip | P0 |
| 5 | Calendar | Day, week, month and agenda views; drag to reschedule in the week view; session sheet (reschedule, skip, delete, notes) | P0 |
| 6 | Lesson mode | Full-screen live lesson: steps you tick off, focus timer (Pomodoro), tutorial links, voice notes, finish with confetti and XP | P0 |
| 7 | Habits | Daily or weekly habits linked to a goal, streak heatmap, satisfying check animation | P0 |
| 8 | Stats | Minutes per week, completion, heatmap, per-hobby breakdown, levels | P0 |
| 9 | Assistant | Floating animated orb on every page, streaming chat, **voice dictation**, acts in the app (tools), page-aware, starts guided tours | P0 |
| 10 | Learning loop | Every chat logged (disclosed, with opt-out in Settings), thumbs up/down, an automatic reviewer turns chats into knowledge and insights the assistant reuses | P0 |
| 11 | Admin | Live conversation feed, metrics, knowledge base (approve, disable, edit), review runs, insights, users, model settings | P0 |
| 12 | Google Calendar | One-click connect (or already connected through Google sign-in), dedicated "Hobby Lifestyle" calendar, two-way sync, status and "Sync now" | P0 |
| 13 | Connections | MCP server at `/api/mcp` (OAuth for ChatGPT and Claude connectors, API keys for others), copy-paste setup for ChatGPT, Claude, Gemini, Cursor and OpenClaw, `hobby` CLI | P0 |
| 14 | Live tutorials | Guided spotlight tours of each screen; the assistant can start them ("show me how") | P0 |
| 15 | Shell | Sidebar (collapses to icons), mobile tab bar, ⌘K command palette, notifications, theme toggle, EN/RU | P0/P1 |
| 16 | Community | XP leaderboard (opt-in) | P1 |
| 17 | Skill board | Kanban of skills: To learn, Practising, Mastered (TickTick's kanban made hobby-specific) | P1 |

## Status on 11 Dec (checked on production)
Every page was opened on desktop and phone (no errors, no sideways scrolling), the MCP server was driven by a real MCP
client, Claude Code, mcp-remote and the CLI, and the main flows were clicked through by Playwright against the live app.

| # | Area | Status |
|---|---|---|
| 1 | Landing | Done. The hero shows a live app preview instead of the planned hobby orbit. |
| 2 | Auth | Done. Google accepts the client and redirect; a real Google sign-in and passkeys need the real domain. 4 v1 accounts imported. |
| 3 | Onboarding | Done. Outline on screen in about 3 s, the whole 8-week AI plan saved in about 24 s. |
| 4–8 | Today, Calendar, Lesson mode, Habits, Stats | Done (drag to reschedule, session sheet, timer, steps, XP, heatmaps). |
| 9 | Assistant | Done. First words in about 2 s; voice works in English and Russian on any browser. |
| 10 | Learning loop | Done. Runs by itself every 10 minutes; the first production review made a live coaching tip. |
| 11 | Admin | Done, with a line showing when the loop last ran. |
| 12 | Google Calendar | Done and checked with a real account on 11 Dec: Google sign-in, a new plan placed around the person's busy times (no clashes), every lesson in the Hobby Lifestyle calendar at the right time, and deleted plans or sessions removed from Google within seconds. |
| 13 | Connections | Done. AI apps connect with the plain URL and "Sign in to Hobby Lifestyle" (OAuth 2.1 with dynamic registration, consent screen, Disconnect that takes effect at once); personal tokens (URL or Bearer header) still work for every client and the CLI. |
| 14 | Live tutorials | Done. |
| 15 | Shell | Done, including the notifications bell, ⌘K and EN/RU. |
| 16–17 | Community, Skill board | Done. |

### Added after the first review (11 Dec)
| Area | What changed |
|---|---|
| Assistant | Guides on the real screen: an orange spotlight walks you through any task step by step (connect Google Calendar, delete a plan…), and it can fill in a new goal for you while you watch. The panel gets out of the way. |
| Sign-up | Passkey first: create an account with just your name and Face ID, Touch ID or a security key; email and password stay as the other way. Sign in and Create account are equal halves. |
| Goal page | A coach's dashboard: next lesson countdown, pace, this week, and a library of verified free tutorials and courses found on the web for the goal. |
| Today | Coach notes (streak, missed, pace, calendar), the week as a day strip, and quick add: type "Guitar tomorrow 7pm 30 min scales" (English or Russian) and press Enter. |
| Google Calendar | New plans are placed around your existing Google Calendar events; after a plan is built a pop-up adds it to Google or any calendar (.ics with reminders). |
| Lesson mode | One screen, no scrolling, on phones and laptops; a live coach to talk to (voice too) that shows a metronome, breathing guide, interval timer, checklist or video; practise away from the screen and mark it done later. |
| PWA | Installable on any phone or computer, offline page, push reminders 15 minutes before a lesson and an evening streak nudge. |
| Polish | Enter continues in every form, the level bars rise, a bigger animated streak flame, no stray scrolling on any page, a live timer on the landing page, the hero word on the same baseline as "Learn". |

## Build order (two days)
1. **Foundation:** monorepo, config and env schema, design tokens and base components, DB schema and migration to `hl`,
   Better Auth, app shell, landing skeleton, Dockerfile.
2. **Core loop:** onboarding with streamed plan, Today, Calendar, Session sheet, Lesson mode, XP and streaks, Habits, Stats.
3. **AI:** assistant (stream, tools, voice), logging, reviewer job, admin panel.
4. **Integrations:** Google Calendar sync, MCP server, API keys, CLI, Connections page.
5. **Wow layer:** landing animations, tours, celebrations, animated icons, empty states, dark-mode pass.
6. **Ship:** migrate old data, deploy to the VPS, backup address, tests (Vitest and a Playwright smoke test of the demo
   path), README and screenshots.

## Kept from the old app
The planner's knowledge (hobbies, stages, tasks, resources), the scrypt account hashes, the Google OAuth client and
redirect URI (`/auth/google/callback`), and the VPS layout (`/opt/hobby-lifestyle`, port 8080, `/ping`, auto-deploy after CI).
