# Hobby Lifestyle

A hobby planner for people who want to learn something new but cannot find the time.
Tell it when you are free and what you want to reach ("Play 5 songs on guitar in 2 months"),
and it builds a weekly practice plan that fits only into your free time, finds real guides on
the web, checks the plan for problems as you go, and keeps you going with a daily streak,
points and people at your level.

Built with Python and [Reflex](https://reflex.dev), an OpenAI model for the AI parts, and plain
code that checks everything the model does.

<p>
  <img src="docs/screenshots/login-dark.jpg" width="250" alt="Sign-in page in dark mode">
  <img src="docs/screenshots/today-dark.jpg" width="250" alt="Today screen in dark mode">
  <img src="docs/screenshots/plan-light.jpg" width="250" alt="Plan with the health check, in light mode">
</p>

**Try it in one minute:** `docker compose up --build`, open <http://localhost:8080> and press
**Try the demo**. That opens a private copy with eight weeks of sample progress, and no sign-up.

## Highlights

- **Accounts and saved progress.** Sign up with an email and a password, or with Google when it
  is set up. Plans, streaks, points, habits and chat are kept in a SQLite database, so they
  survive restarts and follow you to any device. A demo account can be turned into a real one
  without losing its progress.
- **Plans that fit your week.** An AI planner drafts the sessions, and a checker in plain code
  sends every problem back until the plan only uses your free slots, never uses a slot twice,
  stays within your weekly time and covers every week. If the model fails, a built-in planner
  takes over, so every plan passes the same checks.
- **Live web research.** For each new goal a search agent looks on the web for guides, videos
  and drills that fit your hobby, level and target. A link checker then opens every link and
  drops dead, private or duplicate ones before anything reaches your plan. Results are cached
  for two weeks.
- **Plan health check.** The app looks for problems as your week changes: sessions outside your
  free time, clashes with your own calendar, two sessions on one day, an overloaded week, times
  you keep skipping, past sessions left open, and a pace that will miss the deadline. Each
  problem has a one-tap fix, and the assistant can apply the fixes for you.
- **Hobby Assistant.** A chat, typed or spoken, that knows your plan. It moves, skips or adds
  sessions, learns which days and times you really keep, and finds hobby resources with the
  same checked web search. Without an API key, a built-in offline planner answers simple requests.
- **Daily streak with freezes.** A day counts when one session or the 10-minute daily practice
  is done. Two streak freezes arrive every Monday and cover missed days automatically.
- **Google Calendar, both ways.** Subscribe once to a calendar the app keeps up to date, and
  connect your own calendar so sessions move out of busy times.
- **Community, scores, admin.** Chatrooms by hobby and level, a leaderboard, and an admin page
  for the scoring rules. The app is in English and Russian, and installs as an app (PWA).

## Screens

| Screen | What you can do |
| --- | --- |
| **Sign in** | Log in, sign up, continue with Google, or try the demo |
| **Today** | Today's sessions and daily practice with one **Done** button, a coach note, plan health, goal progress |
| **Plan** | Week and month views, reminders, move or skip sessions, plan health with fixes, milestones, the guides found for you |
| **New goal** | Pick a hobby, target, level and deadline, and watch the Researcher, link checker, Planner, Checker and Connector work live |
| **Community** | Hobby chatrooms by level, and people to connect with |
| **Scores** | Points, level, streak, how points work, leaderboard by hobby and level |
| **Profile** | Free time, Google Calendar, what the assistant learned, language, privacy, sign out, delete account |
| **Admin** | Points, levels, streak freezes and warning hours for everyone (password protected) |

## How it works

```mermaid
flowchart LR
    B[Browser] <-- WebSocket --> S[Reflex server<br/>state per user]
    S <--> DB[(SQLite<br/>hobby.db)]
    S --> G[New goal]
    G --> R[Search agent<br/>web search]
    R --> L[Link checker<br/>code]
    L --> P[AI Planner]
    P <--> C[Checker<br/>code]
    C --> N[Connector]
    S --> H[Plan health check<br/>code]
    R -. OpenAI .-> AI((model))
    P -. OpenAI .-> AI
    S --> F[Calendar feed<br/>.ics]
    S <-. OAuth .-> GG[Google sign-in]
```

**Code checks the model.** The model writes the parts that need language: what to practise each
week, and which guides to read. Code does everything that must be right: the calendar of free
slots, the weekly time budget, every plan rule, every link, and every health check. When the
model breaks a rule, the checker sends the exact problem back; when it cannot fix it, code
removes the broken parts or falls back to the built-in planner.

```
project5/
  project5.py        the app: pages, routes (Google sign-in, calendar feed), <head> tags
  auth.py            passwords (scrypt), sign-in limits, Google OAuth
  store.py           the database: accounts, sessions, progress, chat, research cache
  models.py          the data model (dataclasses): Profile, Goal, Session, Plan, ...
  seed.py            sample people, chat and the demo account
  rules.py           scoring and streak rules, set by the admin
  i18n.py            English → Russian
  agents/            the logic, plain Python, no web code
    __init__.py        plan_goal(): Researcher → link checker → Planner + Checker → Connector
    researcher.py      built-in learning paths and guides for each hobby
    web_research.py    search agent (web search) + link checker, cached in the database
    ai_planner.py      the AI planner: the model drafts, code checks, the model repairs
    planner.py         the built-in planner (no AI), and free-slot helpers
    health.py          plan health check: problems and one-tap fixes
    llm.py             the Hobby Assistant: model settings, instructions, tools
    assistant.py       the offline planner for the assistant (EN/RU)
    streak.py          daily streak with weekly freezes
    habits.py          what the app learns from your history
    calendar.py        Google Calendar both ways, safe fetching of calendar links
    adjust.py          moves sessions out of busy times
    connector.py       people with the same hobby and level
  state/             Reflex state, one file per screen (app.py owns the account data)
  components/        reusable UI
  pages/             one file per screen
assets/              styles.css (design system), motion and streak scripts, PWA files
scripts/             set_key.py and check_model.py (AI settings), make_icons.py
tests/               pytest: accounts, planners, research, health, streak, calendar, assistant, translations
docs/                code walkthrough, interfaces
```

More detail: [docs/interfaces.md](docs/interfaces.md) (how the parts talk to each other) and
[docs/CODE_WALKTHROUGH.md](docs/CODE_WALKTHROUGH.md) (a guided tour of the code).

## Run it

### With Docker (recommended)

```bash
git clone https://github.com/the-league-students/project5.git
cd project5
docker compose up --build
```

Open <http://localhost:8080>. The first build takes a few minutes. Accounts and progress are
kept in the `hobby-data` volume, so they survive restarts. Stop with `Ctrl+C`.

Without the Compose plugin (for example with Colima), plain Docker works too:

```bash
docker build -t hobby-lifestyle .
docker run --rm -p 8080:8080 -v hobby-data:/data --env-file .env hobby-lifestyle
```

(Leave out `--env-file .env` if you have no `.env` file.)

### Without Docker (for development)

Needs Python 3.11 to 3.14.

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
reflex run
```

Open <http://localhost:3000>.

### Turn on the AI (optional)

```bash
python scripts/set_key.py
```

Paste your OpenAI key when asked (the input stays hidden). The script writes it to `.env`, which
only your user can read and which is never committed or copied into the Docker image. Then it
finds the strongest settings your key and model accept and saves those too. Restart the app
afterwards.

Without a key everything still works: the built-in planner makes the plan from the built-in
list of guides, and the assistant uses the offline planner.

### Settings

All settings go in `.env` (copy [.env.example](.env.example)). Every one is optional.

| Setting | What it does |
| --- | --- |
| `OPENAI_API_KEY` | Turns on the AI planner, web research and the live assistant |
| `MODEL`, `OPENAI_REASONING_EFFORT`, `OPENAI_REASONING_MODE`, `OPENAI_VERBOSITY` | Model and settings for the assistant |
| `PLANNER_REASONING_EFFORT`, `PLANNER_REASONING_MODE`, `PLANNER_TIME_LIMIT` | Faster settings for drafting plans (default time limit 120 s) |
| `RESEARCH_REASONING_EFFORT`, `RESEARCH_REASONING_MODE`, `RESEARCH_TIME_LIMIT` | Settings for web research (default medium, standard, 90 s) |
| `OPENAI_BASE_URL` | A compatible gateway instead of api.openai.com |
| `PRICE_IN`, `PRICE_OUT` | Price per million tokens, to show what a plan cost |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Turns on "Continue with Google" (see below) |
| `PUBLIC_URL` | The address people open the app at. Needed for Google sign-in and the live calendar; with https the sign-in cookie is https-only |
| `ADMIN_PASSWORD` | Unlocks `/admin`. Without it the admin page stays locked |
| `DATA_DIR` | Where the database, admin rules and calendar feeds live (default `./data`, `/data` in Docker) |

**Google sign-in.** In the [Google Cloud console](https://console.cloud.google.com/apis/credentials)
create an OAuth client of type *Web application*, and add `{PUBLIC_URL}/auth/google/callback` as
an authorised redirect URI (for local Docker: `http://localhost:8080/auth/google/callback`). Put
the client ID and secret in `.env` and restart: the sign-in page shows **Continue with Google**.

### Checks

```bash
pytest            # 88 tests, no network needed
ruff check .      # lint
reflex compile --dry
```

CI runs all three on every push, builds and starts the Docker image, and scans the whole git
history for leaked keys with gitleaks.

## Security

- Passwords are hashed with scrypt and a random salt. The database never holds a password.
- The sign-in cookie holds a random token. The database keeps only its SHA-256 hash, so a copy of
  the database cannot sign anyone in. Sessions last 30 days, and signing out ends them.
- Wrong passwords are limited to 5 per email (and 5 per address for the admin page) every
  15 minutes. Login errors never say whether an email exists.
- Google sign-in uses the authorization code flow with a one-time `state`. It links to an
  existing account only when Google says the email is verified.
- Keys live only in `.env` (git-ignored, Docker-ignored, readable by its owner only), and CI scans
  the history for leaks.
- The app only fetches public https addresses (calendar links, research links) and never
  follows redirects, so a link cannot make the server reach its own network.
- Demo accounts are removed after 7 days and never appear on the leaderboard.

Found a problem? See [SECURITY.md](SECURITY.md).

## Credits

Project 5 by Sasha, Igor and Danylo. Icons by [Phosphor](https://phosphoricons.com), fonts
Outfit and Geist Mono, animation with GSAP.

## Working together

- `main` is the product. Changes reach it only through pull requests that someone else has read.
- One branch per change: `feature/<what>`, `fix/<what>`, `docs/<what>`.
- Before opening a pull request: `pytest` and `ruff check .` pass, and `docker compose up --build` starts.
