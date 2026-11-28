# Hobby Lifestyle

A hobby planner for people who want to learn something new but cannot find the time.
Tell it when you are free and what you want to reach ("Play 5 songs on guitar in 2 months"),
and it builds a weekly practice plan that fits into your free time, puts it in your Google
Calendar, finds real guides on the web, and keeps you going with a daily streak and friends who
practise the same thing.

Built with Python and [Reflex](https://reflex.dev). An AI model (through the OpenAI API) writes the
parts that need language; plain code checks everything the model does.

**Live app:** <https://hobby.daan1k.xyz> (press **Try the demo**) ·
**Project page:** <https://danyokkk.github.io/hobby-lifestyle/>

![Today screen on a computer](docs/screenshots/desktop-today.jpg)

<p>
  <img src="docs/screenshots/desktop-plan.jpg" width="49%" alt="Week view of the training plan">
  <img src="docs/screenshots/desktop-goal.jpg" width="49%" alt="New goal page that explains how the plan is made">
</p>

<p>
  <img src="docs/screenshots/login-dark.jpg" width="240" alt="Sign-in page on a phone, dark mode">
  <img src="docs/screenshots/today-dark.jpg" width="240" alt="Today screen on a phone, dark mode">
  <img src="docs/screenshots/plan-light.jpg" width="240" alt="Week plan on a phone, light mode">
</p>

## Quick start

```bash
git clone https://github.com/Danyokkk/hobby-lifestyle.git
cd hobby-lifestyle
cp .env.example .env        # optional: add your keys here (see Settings)
docker compose up --build
```

Open <http://localhost:8080> and press **Try the demo**, or sign up. The first build takes a few
minutes. Every key is optional: without any, the app runs with its built-in planner and offline
assistant.

## What it does

- **Plans that fit your week.** An AI planner drafts the sessions, and a checker in plain code
  sends every problem back until the plan uses only your free slots, never uses a slot twice,
  stays within your weekly time and covers every week. If the model fails, a built-in planner
  takes over, so every plan passes the same checks. The New goal page explains who does what
  before you start, and ends with a summary: sessions, weeks, dates, the first weeks day by day,
  and where the sessions went in your calendar.
- **Google Calendar, both ways.** Sign in with Google (or connect it later from Profile) and the
  app keeps its own **Hobby Lifestyle** calendar in your Google account. New, moved, skipped and
  finished sessions show up there within seconds. Drag a session to another time in Google
  Calendar, rename it or delete it, and the plan follows. Events you add to that calendar become
  sessions. Your other calendars are only checked for busy times, so sessions move out of
  meetings. No links to paste and no import buttons.
- **Connect.** People who practise the same hobbies at your level, friend requests, an invite
  link to share, and a shared week that shows when you and your friends practise (with a switch
  to stop sharing).
- **Live web research.** For each new goal a search agent looks for guides, videos and drills,
  and a link checker opens every link and drops dead, private or duplicate ones.
- **Plan health check.** Sessions outside your free time, calendar clashes, overloaded weeks,
  times you keep skipping, and a pace that will miss the deadline, each with a one-tap fix.
- **Hobby Assistant.** A chat, typed or spoken, that knows your plan and can move, skip or add
  sessions. A separate small **guard** model answers only "yes" or "no" on every message going
  in and every answer coming out, so off-topic requests and prompt injection stop there.
- **Daily streak with freezes.** One session or the 10-minute daily practice keeps the flame lit.
  Two freezes arrive every Monday and cover missed days automatically.
- **A guided start.** A new account sees a live three-step guide (your week, your goal, your plan)
  while the rest of the app is faded out and says why when tapped; everything opens as soon as the
  first plan is built.
- **Your avatar.** Upload a photo (cropped and shrunk on the server) or pick and shuffle one of the
  generated avatars, like in Claude.
- **Works on phones.** Installs as an app (PWA), with step-by-step install help for iPhone and
  Android. English and Russian.

## Screens

| Screen | What you can do |
| --- | --- |
| **Sign in** | Log in, sign up, continue with Google, or try the demo |
| **Today** | Today's sessions and daily practice with one **Done** button, a coach note, plan health, goal progress |
| **Plan** | Week and month views (the month says how many sessions it holds), reminders, move or skip sessions, plan health with fixes, milestones, guides |
| **New goal** | Pick a hobby, target, level and deadline, and watch the research, planner and checker work live |
| **Connect** | Hobby matches, friend requests, invite link, your week with friends |
| **Scores** | Points, level, streak, how points work, leaderboard by hobby and level |
| **Profile** | Photo, generated avatar or colour, hobbies, free time, Google Calendar, what the assistant learned, language, privacy, delete account |
| **Admin** | Points, levels, streak freezes and warning hours for everyone (password protected) |

## How it works

```mermaid
flowchart LR
    B[Browser] <-- WebSocket --> S[Reflex server<br/>state per tab]
    S <--> DB[(SQLite<br/>hobby.db)]
    S --> G[New goal]
    G --> R[Search agent] --> L[Link checker<br/>code] --> P[AI planner]
    P <--> C[Checker<br/>code]
    S --> H[Plan health check<br/>code]
    S --> A[Assistant]
    A <--> GD[Guard<br/>yes / no]
    S <-- Calendar API --> GC[Google Calendar<br/>Hobby Lifestyle calendar]
    R -. OpenAI .-> AI((model))
    P -. OpenAI .-> AI
    A -. OpenAI .-> AI
```

**Code checks the model.** The model writes what to practise each week and which guides to read.
Code builds the calendar of free slots, enforces the weekly time budget and every plan rule,
opens every link and runs every health check.

**How the calendar sync runs.** While the app is open, the tab asks the server every few seconds
whether anything changed. When the plan changed, or every 45 seconds otherwise, the server pulls
the changes from Google (with a sync token, so only what changed comes back), applies them to the
plan, and pushes the plan's sessions back. Each session has a fixed event id, so two open tabs
never create duplicates. Anything changed in Google while the app was closed arrives the next
time it opens.

```
project5/
  project5.py        the app: pages, routes (Google sign-in, calendar feed), <head> tags
  auth.py            passwords (scrypt), sign-in limits, Google OAuth
  store.py           the database: accounts, sessions, Google links, friends, invites, research cache
  secret.py          encrypts stored Google tokens
  models.py          the data model (dataclasses): Profile, Goal, Session, Member, ...
  seed.py            the demo account, and example data for tests
  rules.py           scoring and streak rules, set by the admin
  i18n.py            English → Russian
  agents/            the logic, plain Python, no web code
    __init__.py        plan_goal(): research → link checker → planner + checker → people
    google_calendar.py the Hobby Lifestyle calendar in Google: push, pull, busy times
    guard.py           the yes/no guard model
    researcher.py      built-in learning paths and guides for each hobby
    web_research.py    search agent + link checker, cached in the database
    ai_planner.py      the AI planner: the model drafts, code checks, the model repairs
    planner.py         the built-in planner and free-slot helpers
    health.py          plan health check: problems and one-tap fixes
    llm.py             the Hobby Assistant: model settings, instructions, tools
    assistant.py       the offline assistant (EN/RU)
    streak.py          daily streak with weekly freezes
    habits.py          what the app learns from your history
    calendar.py        the .ics feed for other calendar apps, safe fetching of calendar links
    adjust.py          moves sessions out of busy times
    connector.py       people with the same hobby and level
  state/             Reflex state, one file per screen (app.py owns the account data and the sync)
  components/        reusable UI
  pages/             one file per screen
assets/              styles.css, motion.js (GSAP), streak.js, PWA files
scripts/             set_key.py and check_model.py (AI settings), set_google.py (Google keys), make_icons.py
tests/               pytest, no network needed
docs/                code walkthrough, interfaces
```

More detail: [docs/CODE_WALKTHROUGH.md](docs/CODE_WALKTHROUGH.md) (a guided tour of the code) and
[docs/interfaces.md](docs/interfaces.md) (how the parts talk to each other).

## Run it

### With Docker

```bash
docker compose up --build
```

Open <http://localhost:8080>. Accounts and progress are kept in the `hobby-data` volume, so they
survive restarts. Without the Compose plugin (for example with Colima), plain Docker works too:

```bash
docker build -t hobby-lifestyle .
docker run --rm -p 8080:8080 -v hobby-data:/data --env-file .env hobby-lifestyle
```

### Without Docker (for development)

Needs Python 3.11 to 3.14.

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
reflex run
```

Open <http://localhost:3000>. The backend runs on port 8000.

### Turn on the AI

```bash
python scripts/set_key.py
```

Paste your OpenAI key when asked (the input stays hidden). The script writes it to `.env`, which
only your user can read and which is never committed or copied into the Docker image, then finds
the strongest settings your key and model accept. Restart the app afterwards.

### Google sign-in and Calendar

The quickest way: run `python scripts/set_google.py`. It prints the steps below with the
console links and your redirect addresses, asks for the client ID and secret (the secret is
hidden), and writes them to `.env`. Restart the app, and Profile shows **Connect Google
Calendar**. Until the keys are set, Profile says Google is not set up, and a calendar's secret
iCal link (with step-by-step help) still moves sessions out of busy times.

By hand:

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and enable
   the **Google Calendar API** (APIs & Services → Library).
2. **OAuth consent screen:** add the scopes `.../auth/calendar.app.created` (the app's own
   calendar only) and `.../auth/calendar.freebusy` (busy times, no event details). While the app
   is in *Testing*, add your Google account under **Test users**.
3. **Credentials → Create credentials → OAuth client ID**, type *Web application*. Add the
   authorised redirect URI for where the backend runs:
   - Docker: `http://localhost:8080/auth/google/callback`
   - `reflex run`: `http://localhost:8000/auth/google/callback`
   - `reflex run --env prod --single-port`: `http://localhost:3000/auth/google/callback`
   - deployed: `{PUBLIC_URL}/auth/google/callback`
4. Put the client ID and secret in `.env` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and
   restart. The sign-in page shows **Continue with Google**, and Profile shows **Connect Google
   Calendar** for email accounts.

Google shows a consent screen that lists the calendar. If someone unticks it, they are still
signed in and can connect the calendar later from Profile.

### Settings

All settings go in `.env` (copy [.env.example](.env.example)). Every one is optional.

| Setting | What it does |
| --- | --- |
| `OPENAI_API_KEY` | Turns on the AI planner, web research and the live assistant |
| `MODEL`, `OPENAI_REASONING_EFFORT`, `OPENAI_REASONING_MODE`, `OPENAI_VERBOSITY` | Model and settings for the assistant |
| `GUARD_MODEL`, `GUARD_REASONING_EFFORT` | The yes/no guard. Empty: the main model at low effort. A small, cheap model is best |
| `PLANNER_REASONING_EFFORT`, `PLANNER_REASONING_MODE`, `PLANNER_TIME_LIMIT` | Faster settings for drafting plans (default time limit 120 s) |
| `RESEARCH_REASONING_EFFORT`, `RESEARCH_REASONING_MODE`, `RESEARCH_TIME_LIMIT` | Settings for web research (default 90 s) |
| `OPENAI_BASE_URL` | A compatible gateway instead of api.openai.com |
| `PRICE_IN`, `PRICE_OUT` | Price per million tokens, used to work out what a plan run cost (not shown in the app) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in and Calendar sync (see above) |
| `APP_SECRET` | Key that encrypts stored Google tokens. Empty: one is made in `DATA_DIR/secret.key` |
| `PUBLIC_URL` | The address people open the app at. Used for Google, invite links and the calendar feed; with https the sign-in cookie is https-only |
| `ADMIN_PASSWORD` | Unlocks `/admin`. Without it the admin page stays locked |
| `DATA_DIR` | Where the database, admin rules and calendar feeds live (default `./data`, `/data` in Docker) |

### Checks

```bash
pytest
ruff check .
reflex compile --dry
```

CI (`.github/workflows/ci.yml`) runs all three on every push and pull request, runs the tests a
second time on Postgres, builds and starts the Docker image, and scans the whole git history for
leaked keys with gitleaks.

## Hosting

GitHub Pages serves static files only, and Actions runners stop after each job, so neither can
run this app or its database: every tab keeps its state on a Python server over a WebSocket.
The setup is three parts:

| Part | Where | What it does |
| --- | --- | --- |
| Database | **Supabase** (Postgres) | Accounts, progress, friends, rules, calendar feeds. Set `DATABASE_URL`. |
| App | **Render** (or any Docker host) | Runs the `Dockerfile`. Keeps no data itself, so the free plan is fine. |
| Website | **GitHub Pages** | The project page in `site/`, linking to the app: <https://danyokkk.github.io/hobby-lifestyle/> |

Without `DATABASE_URL` the app uses a SQLite file in `DATA_DIR` (local runs and Docker).

1. **Database.** Create a Supabase project, then run `python scripts/setup_secrets.py` and paste
   the Session pooler address (Connect -> Connection string -> Session pooler). It saves every
   secret to `.env` in hidden prompts, makes `APP_SECRET`, and creates the tables.
2. **App.** Open
   <https://render.com/deploy?repo=https://github.com/Danyokkk/hobby-lifestyle>, sign in with
   GitHub and apply the Blueprint (`render.yaml`). Render asks for `DATABASE_URL`, `APP_SECRET`
   (the same value as in `.env`) and the optional keys, builds the `Dockerfile` and gives the
   app an `onrender.com` address, which the app picks up by itself. For Google sign-in, add
   `<that address>/auth/google/callback` to the Google client's redirect URIs.
   To use your own domain (Google's verification needs one you can prove you own), add it under
   the service's Custom Domains, point a CNAME at the `onrender.com` address (DNS only, no
   proxy), and set `PUBLIC_URL` to it; this project runs on `https://hobby.daan1k.xyz`.
3. **Deploys.** Render deploys every push to main once CI passes, so a failing build never goes
   live. `deploy.yml` then checks that the live app answers.
   The free plan sleeps after 15 minutes without a visit; `keepalive.yml` pings `/ping` every
   10 minutes (when `APP_URL` is set) so nobody waits for it to wake up. One always-on free
   service fits in Render's 750 free hours a month.
4. **Website.** Set the GitHub Actions variable `APP_URL` to the app's address and run the
   Website workflow: <https://danyokkk.github.io/hobby-lifestyle/> then opens the live app,
   and the project page moves to `about.html`.

The image builds the pages once; `scripts/serve.py` starts the server without building them
again (about 2 seconds and 150 MB in a test with a 512 MB limit), which suits the free plan.

The app also serves its own public pages without a sign-in: `/about` (home page),
`/privacy` and `/terms`, the addresses Google's consent screen needs on the app's
own verified domain. They are built from `site/` by `python scripts/build_site.py` into
`assets/`; a test fails when you edit `site/` and forget to rebuild.

## Security

- Passwords are hashed with scrypt and a random salt. The sign-in cookie holds a random token;
  the database keeps only its SHA-256 hash.
- Wrong passwords are limited to 5 per email (and 5 per address for the admin page) every
  15 minutes. Login errors never say whether an email exists.
- Google sign-in uses the authorization code flow with a one-time `state` stored in the
  database. It links to an existing account only when Google says the email is verified.
- The app asks Google for the narrowest calendar access there is: its own calendar, and busy
  times (no titles or details) for the rest. Refresh tokens are encrypted before they are stored,
  and disconnecting or deleting the account revokes them and removes the app's calendar.
- The guard model sees each message as data inside tags, has no tools, and can only say yes or
  no. If it cannot be reached, nothing goes to the main model.
- Keys live only in `.env` (git-ignored, Docker-ignored, readable by its owner only), and CI
  scans the history for leaks.
- The app only fetches public https addresses (calendar links, research links) and never follows
  redirects, so a link cannot make the server reach its own network.
- Demo accounts are removed after 7 days, cannot be added as friends and never appear on the
  leaderboard.

Found a problem? See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE).

## Credits

Project 5 by Sasha, Igor and Danylo. Icons by [Phosphor](https://phosphoricons.com), fonts
Outfit and Geist Mono, animation with GSAP.

## Working together

- `main` is the product. Changes reach it only through pull requests that someone else has read.
- One branch per change: `feature/<what>`, `fix/<what>`, `docs/<what>`.
- Before opening a pull request: `pytest` and `ruff check .` pass, and `docker compose up --build` starts.
