# Code walkthrough

A guided tour of the code: what each file is for, and how the main flows run through them.
Read it once from top to bottom, then come back to the part you are changing. For the exact
function signatures, see [interfaces.md](interfaces.md).

## The big picture

Reflex runs a Python server. Each browser tab gets its own **state** object on that server
(`AppState` and the classes that inherit from it). Pages are Python functions that return
components (`rx.el.div(...)`), and Reflex turns them into a React page. A click sends an
**event** over a WebSocket, Python runs the event handler and changes the state, and Reflex
sends back only what changed.

```
browser ──event──▶ state/*.py ──calls──▶ agents/*.py   (plain Python, no web code)
   ▲                   │    └──reads/writes──▶ store.py ──▶ SQLite (DATA_DIR/hobby.db)
   └── changed vars ◀──┘
```

Three rules keep the code easy to change:

1. **The logic knows nothing about the web.** Everything in `agents/` takes dataclasses from
   `models.py` and returns dataclasses, so tests run it without a server.
2. **Code checks the model.** The model writes text (milestones, session ideas, guide picks);
   code builds the calendar, enforces every rule and opens every link.
3. **One place saves.** `AppState._save()` writes the account's whole progress to the
   database. Every event that changes the plan ends by calling it.

---

## 1. Running and configuration

- `rxconfig.py`: the Reflex config. The app is `project5/project5.py`; a sitemap plugin, no
  Tailwind or Radix theme (the look comes from `assets/styles.css`).
- `requirements.txt` pins the app's packages; `requirements-dev.txt` adds pytest and ruff.
- `Dockerfile` builds a production image: it compiles the frontend at build time, runs as a
  normal user, keeps data in the `/data` volume, and answers `/ping` for the health check.
  `compose.yaml` runs it with a named volume and reads `.env` if there is one.
- `.env.example` lists every setting. `.env` itself is git-ignored and Docker-ignored.
- `ruff.toml` holds the lint rules; `.github/workflows/ci.yml` runs lint, tests, a compile
  check, a gitleaks scan of the whole history, and a Docker build that must answer.

## 2. The app: `project5/project5.py`

- `HEAD`: the tags on every page (viewport, theme colours, PWA manifest, icons, fonts).
- `ROUTES`: one row per screen: the address, the page function, the title, and the events to run
  when it opens. Every page except `/login` runs `AppState.load` first.
- Three plain HTTP routes are added to Reflex's server: the calendar feed for other calendar
  apps (`/calendar/<token>.ics`) and the two Google routes (`/auth/google`, `/auth/google/callback`).
- At import it removes demo accounts older than 7 days.

## 3. Accounts: `auth.py`, `store.py`, `state/auth.py`, `pages/login.py`

**Signing up or logging in** (`AuthState.submit`):

1. The form sends name (sign-up only), email and password. `auth.clean_email` lowercases and
   trims; `name_problem`, `email_problem` and `password_problem` return a sentence or `""`.
2. Sign-up hashes the password with scrypt (`auth.hash_password`), creates the user
   (`store.create_user`) and goes to onboarding. Log-in checks the hash with a constant-time
   compare; five wrong tries per email in 15 minutes lock that email for a while, and the error
   never says whether the email exists.
3. `_begin` starts a session: `store.start_session` makes a random token, stores only its
   SHA-256, and the token goes into the `hl_session` cookie (30 days, `SameSite=Lax`, `Secure`
   when `PUBLIC_URL` is https).

**Google sign-in** (only when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set):
`/auth/google` sends the browser to Google with a one-time `state` (stored in the database, so
it works with several server processes). Sign-in asks for the profile and the two calendar
scopes at once, with `access_type=offline` so Google sends a refresh token. Google returns to
`/auth/google/callback`, which takes the state, swaps the code for tokens and the profile, finds
or creates the account (linking by email only when Google says it is verified), saves the
Google photo, and stores the refresh token encrypted (`store.save_google`, `secret.seal`) if the
user granted the calendar. If the calendar was granted but Google sent no refresh token (it
only does on consent), the callback goes back to Google once with `prompt=consent`. Then it
redirects to `/login?code=…` with a one-time handoff code, which the login page swaps for a
normal session. The code works once and expires in two minutes.

**Connect Google Calendar** (email accounts, or after unticking the calendar):
`AppState.connect_google` makes a state with purpose `calendar` for the signed-in user and sends
the browser to the same flow with the calendar scopes only. The callback saves the link and
returns to `/profile?calendar=connected`.

**The demo** (`AuthState.try_demo`) creates a demo account from `seed.demo_account(today)`: a
guitar goal in week 3, past sessions done, a long streak. `keep_demo` turns it into a real
account by adding an email and a password.

**`store.py`** is the only file that talks to SQLite. Each call opens a short connection
(`connect()`), with foreign keys on and WAL journaling, and commits or rolls back. Tables:
`users` (one JSON document of progress per user, plus a public `board` row), `sessions`,
`handoffs`, `oauth_states`, `google` (encrypted refresh token, the app's calendar id, the sync
token and what was last pushed), `friends`, `invites`, `research` (the web research cache) and
`meta`.

## 4. State: `project5/state/`

### `app.py`: owns the account's data

- **Vars**: `session_token` (the cookie), `_user_id` (backend only: the browser cannot set it),
  the profile, goal, sessions, milestones, resources, streak days, habits, calendar settings.
  `lang` and `tutorial_seen` stay in the browser's local storage.
- **`load()`** runs on every page open. It finds the account by the cookie
  (`store.session_user`) or sends the browser to `/login`. The first time in a tab (or when the
  account changed) `_open_account` fills every var from the saved JSON; after that it only
  refreshes the shared parts (`_refresh_shared`: leaderboard rows). An account
  without a goal is sent to onboarding or New goal.
- **`_progress()` and `_save()`**: `_progress` turns the vars into one JSON-ready dict;
  `_save` writes it with `store.save_progress`, together with the public leaderboard row
  (`board_row`), rewrites the calendar feed, and marks the plan as changed for Google.
- **Computed vars** (`@rx.var`) format everything the pages show: today's sessions, the streak
  (`agents/streak.py`), points and level (`rules.py`), the coach note, the plan health issues.
- **Events**: done, skip, move, daily practice, reminders, calendar connect and sync, plan
  health fixes, sign out, delete account. Each one ends with `_save()`.
- **Google Calendar sync** (`sync_google`, a background event): `pwa.js` clicks a hidden
  `#hl-tick` button every 8 seconds while the tab is visible and Google is connected;
  `calendar_tick` starts a sync when the plan changed or 45 seconds have passed. One round gets
  an access token, makes sure the Hobby Lifestyle calendar exists (and makes it again if the user
  deleted it), pulls what changed in Google (`gcal.pull` with the sync token), applies it
  (`gcal.apply_changes`), reads busy times every 15 minutes and moves sessions out of them, saves,
  and pushes the plan back (`gcal.push`). If Google says the access was removed, the card on
  Profile asks to connect again.

### The other states

| File | What it adds |
| --- | --- |
| `auth.py` | the sign-in page: log in, sign up, Google handoff, demo |
| `goal.py` | the New goal form; `build` runs `plan_goal` as a background event so each step appears live |
| `plan.py` | week and month views, reminders, the session sheet (move, skip, restore) |
| `profile.py` | onboarding steps, free slots, fitness, skills, privacy, account deletion |
| `connect.py` | Connect: hobby matches, friend requests, invite links, and the week shared with friends |
| `scores.py` | leaderboard filters |
| `assistant.py` | the Hobby Assistant: asks the guard, builds the context, runs the model and its tools, asks the guard about the answer |
| `admin.py` | the admin page, unlocked with `ADMIN_PASSWORD` (limited tries per address) |

## 5. The logic: `project5/agents/`

### Building a plan: `__init__.py` → `plan_goal`

1. **Check the input** (`precheck`): a target, a deadline 1 to 16 weeks away, at least one free
   slot.
2. **Research.** `researcher.research(goal)` gives the built-in learning path (eight stages,
   skipping early ones for higher levels), session types and guides. With a key, the web
   research replaces the guides with checked links (next section).
3. **Plan.** With a key, `ai_planner.run` lets the model draft the plan and checks it; without
   one, or if it fails, `planner.build_plan` places the sessions with plain rules.
4. **Connect.** `connector.suggest_people` picks people with the same hobby and level.

Each step is reported through `on_step`, which the New goal page shows as a live trace.

### `web_research.py`: the search agent and the link checker

`search` sends one request with the `web_search` tool and a strict JSON schema, so the answer is
a list of `{title, url, kind, source, why}`. `check_links` cleans each item (https, sane length,
known kind), drops duplicates, and opens every link at the same time with an 8-second limit:
the host must resolve to public addresses only (`calendar.public_host`), a HEAD request (or a GET
when the site refuses HEAD) must answer below 400, and redirects are not followed. The first 5
working links are kept. `find` adds the 14-day cache and the fallbacks; `search_text` formats
the same checked results for the assistant.

### `ai_planner.py`: draft, check, repair

Code turns the free slots into a calendar of slot ids (`W02-Wed`), works out the weekly time
budget, and gives the model one strict tool, `submit_plan`. The model returns milestones and
sessions that point at slot ids. `find_problems` checks the draft (unknown slot, slot used
twice, too long, over the weekly time, an empty week, back-to-back runs, unknown resource) and
sends every problem back. After 4 drafts or the time limit, `salvage` removes the broken
sessions from the best draft, and it is used only if it then passes.

### `health.py`: the plan health check

Plain functions, one per kind of problem (see [interfaces.md](interfaces.md#plan-health-check)).
`check` runs them all and sorts by urgency; `fix` applies one fix in place and returns how many
sessions changed. Moves reuse `planner.open_slots` and `adjust.best_option`, so a fixed session
always lands in free time, at a time the user tends to keep, before the deadline. The state
copies the sessions, fixes the copy, and saves it only if something changed.

### The rest

| File | What it does |
| --- | --- |
| `planner.py` | the built-in planner, plus `open_slots` (free windows with no session yet) used by Move, the assistant and the fixes |
| `llm.py` | the live assistant: model settings per task (chat, planner, research), the instructions, the tools, the streaming loop |
| `assistant.py` | the offline assistant: understands "move tonight's session to tomorrow" in English and Russian |
| `streak.py` | the daily streak: days in the user's own time zone, two freezes every Monday |
| `habits.py` | counts what the user finishes, skips and moves, by weekday and part of day |
| `google_calendar.py` | the Hobby Lifestyle calendar in Google: make it, push sessions as events with fixed ids, pull changes with a sync token, apply them to the plan, read busy times |
| `guard.py` | the yes/no guard model for the assistant and the AI planner |
| `calendar.py` | the `.ics` feed for other calendar apps, reading busy times from a calendar link |
| `adjust.py` | moves sessions out of busy times, to the times kept most often |
| `connector.py` | people with the same hobby and level |

## 6. Screens: `pages/` and `components/`

Each page is one function in `pages/`. Shared pieces live in `components/`: `ui.py` (buttons,
fields, segmented controls, sections), `layout.py` (sidebar, tab bar, account sheet, quick tour),
`session.py` (a session row with Done), `streak.py` (the fire and the streak calendar),
`calendar_card.py` (Google Calendar and other calendar apps), `install.py` (the install help on
phones), `health.py` (the plan health card and its line on Today),
and `icons.py` (Phosphor icons wrapped for Reflex).

## 7. Text and languages: `i18n.py`

Every text on screen is English in the code, wrapped in `t("...")` (pages) or `self._t("...")`
(state). `i18n.py` maps each one to Russian. `tests/test_i18n.py` reads the code and fails when
a text has no translation, including the texts the health check, sign-up checks and web
research produce.

## 8. Browser files: `assets/`

`styles.css` is the whole design system: colour tokens for light and dark mode, the "liquid
glass" surfaces, layout, and fallbacks for reduced motion and reduced transparency.
`motion.js` (with GSAP) adds entrance animations, sparks on Done and the streak count-up;
the flame, the freeze and the logo are CSS. Everything stops under `prefers-reduced-motion`.
`streak.js` runs the midnight countdown; `pwa.js` shows the install help and drives the calendar
sync; `sw.js` and `manifest.json` make the app installable.

## 9. Tests: `tests/`

`conftest.py` gives every test its own empty data folder, so tests never touch your database.

| File | What it covers |
| --- | --- |
| `test_accounts.py` | password hashing, sign-up rules, try limits, sessions, handoff codes, saving progress, demo accounts, Google sign-in with a fake Google, encrypted tokens |
| `test_google_calendar.py` | the two-way sync against a fake Google: the app's calendar, push, pull, changes back to the plan, busy times, removed access |
| `test_connect_guard.py` | friends, invites, matches, the guard, encryption keys |
| `test_planner.py` | the built-in planner: free slots only, milestones, rest days |
| `test_ai_planner.py` | the AI planner with a fake model: the check, repairs, salvage, fallback |
| `test_research_health.py` | the link checker, the search cache, web results in the plan, every health check and fix |
| `test_assistant.py` | the offline assistant in English and Russian |
| `test_streak_calendar.py` | the streak and freezes, the calendar feed, busy times |
| `test_features.py` | rules, habits and other features end to end |
| `test_i18n.py` | every text has a Russian version with the same placeholders |
