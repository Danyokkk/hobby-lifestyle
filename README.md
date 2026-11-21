# Hobby Lifestyle

A hobby planner app for people who want to learn a new hobby but cannot find the time.
You tell it when you are free and what you want to reach ("Play 5 songs on guitar in 2 months"),
and it builds a weekly practice schedule that fits only into your free time slots,
with reminders, scores, leaderboards and chatrooms with people at your level.

Project 5 · Sasha, Igor, Danylo

<p>
  <img src="docs/screenshots/today-dark.jpg" width="260" alt="Today screen in dark mode">
  <img src="docs/screenshots/plan-light.jpg" width="260" alt="Weekly plan in light mode">
</p>

## What it does

| Screen | What you can do |
| --- | --- |
| **Today** | A coach note for today, today's sessions and the daily practice, each with one **Done** button; goal progress; the Hobby Assistant |
| **Plan** | Week and month timetable, reminders on/off, move / skip / reschedule a session, weekly milestones, **Google Calendar** |
| **New goal** | Pick a hobby, a target, your level and a deadline; watch the Researcher, the AI Planner, the Checker and the Connector build the plan live |
| **Community** | Hobby chatrooms by level, send messages, connect with people at your level |
| **Scores** | Points, level, daily streak, how points work and why, leaderboard filtered by hobby and level |
| **Profile** | Free time slots, Google Calendar, what the assistant learned, fitness, skills, session length, privacy, language |
| **Admin** | Points per session, practice and goal, points per level, streak freezes, warning hours, leaderboard on/off (password) |
| **Plans** | Basic (5 EUR/month) and Everything (15 EUR/month) |

On every screen:

- **Daily streak**, like Duolingo: the fire at the top counts the days in a row with something
  done (a session or the daily practice). A day runs from 00:00 to 24:00 in your own time zone.
  Tap the fire for the streak calendar: this week's checks, a month view, freezes left, your
  longest streak. The first thing done each day "fires up" the streak full screen.
- **Streak freezes**: 2 every Monday (they refill, they do not pile up). A missed day uses one
  automatically: the streak survives, the frozen day adds nothing. In the last 4 hours before
  midnight an open day starts to freeze over, with a countdown.
- **Hobby Assistant**: a chat (typed or spoken) that greets you with today's coach note, gives
  tips, cheers you on, explains the app and changes your plan ("move today's session to
  tomorrow", "plan an extra session this week"). It learns from what you finish, skip and move
  (which days and times you really follow through on) and remembers what you tell it. With an
  OpenAI key it is a live AI assistant; without one, a built-in offline planner answers simple
  requests.
- **English and Русский**, chosen in the quick tour or in Profile.
- **Quick tour**: four short steps on the first visit.
- Small, smooth animations (GSAP), switched off when the system asks for reduced motion.

**The AI planner** (with an OpenAI key) writes the plan itself, and plain code checks it:
sessions only in your free slots, no slot twice, within your weekly time, every week covered,
rest days between runs. Problems go back to the model to fix, at most 4 drafts or 2 minutes.
If it still breaks a rule, code drops the broken sessions; if the model fails, the built-in
planner makes the plan. So every plan passes the same checks. The New goal page shows each
step as it happens, and how many drafts, seconds and dollars the plan took.

**Google Calendar**, both ways, with no Google sign-in:

- **Hobby Lifestyle calendar**: "Add to Google Calendar" subscribes you once to a calendar the
  app keeps up to date by itself (sessions, reminders, a streak check-in on rest days). No more
  downloading and importing again after every change. Google fetches it from its own servers,
  so it updates once the app runs at a public address (`PUBLIC_URL`); Google refreshes
  subscribed calendars every few hours. Apple Calendar and Outlook work the same way.
- **Your own calendar**: paste its "Secret address in iCal format" (Google Calendar → Settings →
  your calendar → Integrate calendar) and sessions move out of the times you are busy, to the
  free times you most often keep. Read only; the app never changes your calendar.

**Points and why they exist**: points count the practice you actually did, give levels and a
place on the leaderboard with people at your level, and make slow progress visible. The admin
sets every number on `/admin` (unlocked with `ADMIN_PASSWORD`); they apply to everyone.

Without an API key everything still works: the built-in planner runs locally and gives the
same plan for the same input, and the assistant uses the offline planner. The app needs
**no database**: profiles, plans and chat live in the server's memory (a demo: they reset when the
app restarts), language, the habit log and calendar links stay in your browser, and the admin
rules and calendar feeds are small files in `DATA_DIR` (a Docker volume).
It also installs as an app (PWA) on phones and desktops.

## Run it

### With Docker (recommended, nothing else to install)

```bash
git clone https://github.com/the-league-students/project5.git
cd project5
docker compose up --build
```

Open <http://localhost:8080>. The first build takes a few minutes; later builds are fast.
Stop with `Ctrl+C`, or `docker compose down`.

If `docker compose` says "unknown command" (Docker without the Compose plugin, for example
Colima), the same thing with plain Docker:

```bash
docker build -t hobby-lifestyle .
docker run --rm -p 8080:8080 hobby-lifestyle
```

To open the app from your phone on the same Wi-Fi, start it with your computer's address:

```bash
API_URL=http://192.168.1.20:8080 docker compose up
```

(The service worker and "install app" need `localhost` or HTTPS; on a LAN address the app still
works, it just is not installable.)

### Turn on the AI assistant (optional)

```bash
python scripts/set_key.py
```

Paste your OpenAI key when it asks (it stays hidden) and press Enter. It saves the key to `.env`
(never committed or copied into the Docker image), then finds the strongest settings your key and
model accept (`OPENAI_REASONING_EFFORT`, `OPENAI_REASONING_MODE`) and saves those too. Restart the
app afterwards. `MODEL` in `.env` picks the model; `scripts/check_model.py` re-runs just the check.

The AI planner has its own, faster settings (`PLANNER_REASONING_EFFORT=high`,
`PLANNER_REASONING_MODE=standard`, `PLANNER_TIME_LIMIT=120`): a whole plan at max/pro takes
about 3 minutes, at high/standard about 20 to 50 seconds. Chat answers keep the top settings.

`docker compose up` reads `.env` by itself; with plain Docker add `--env-file .env` to
`docker run`.

Each person who runs the app uses their own key: the key is never in the repository or the
image, because anyone with it can spend the owner's credit.

### Other settings (optional, in `.env`)

| Setting | What it does |
| --- | --- |
| `ADMIN_PASSWORD` | Unlocks `/admin` to change points, levels and streak freezes for everyone |
| `PUBLIC_URL` | The app's public address, so Google Calendar can subscribe to the Hobby Lifestyle calendar |
| `DATA_DIR` | Where the admin rules and calendar feeds are kept (default `./data`, `/data` in Docker) |

### Without Docker (for development)

Needs Python 3.11 to 3.14.

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
reflex run
```

Open <http://localhost:3000>. The first run downloads the frontend packages.

### Tests

```bash
pytest
```

## How it is built

```
project5/
  project5.py      the app: pages, routes, <head> tags for SEO and PWA
  models.py        the data model (dataclasses): Profile, Goal, Session, Plan, ...
  seed.py          starting data: Danylo's guitar goal in week 3 of 8, people, chat
  agents/          the logic, plain Python, no web code
    researcher.py    finds guides and a learning path for the hobby
    planner.py       built-in planner: places sessions into free time slots (no AI)
    ai_planner.py    AI planner: the model drafts, code checks, the model repairs
    connector.py     suggests people with the same hobby and level
    assistant.py     offline planner: understands "move tonight's session to tomorrow" (EN/RU)
    llm.py           the live Hobby Assistant: OpenAI model, instructions, tools
    streak.py        the daily streak: local days, weekly freezes, week and month views
    habits.py        what the app learns from your history (follow-through by day and time)
    calendar.py      Google Calendar: live feed, one-session link, busy times from your calendar
    adjust.py        moves sessions out of busy times, to the times you keep best
    __init__.py      plan_goal(): Researcher -> AI Planner + Checker (or built-in) -> Connector
  rules.py         scoring and streak rules, set by the admin (DATA_DIR/rules.json)
  i18n.py          English → Russian text, day and month names, plurals
  state/           Reflex state, one file per screen; app.py owns the data
  components/      reusable UI: buttons, inputs, sheet, tab bar, icons
  pages/           one file per screen
assets/            styles.css (design system), motion.js + vendor/gsap.min.js, streak.js (midnight
                   countdown), PWA files, icons
scripts/           set_key.py, check_model.py (AI settings), make_icons.py
tests/             pytest tests: planner, AI planner (fake model), assistant, streak and freezes, rules,
                   habits, calendar both ways, translations
docs/              walkthrough of the code, interfaces
```

- **Reflex** (Python) renders the UI and keeps state on the server. Each browser tab is logged into
  one profile (switch at the top right) and sees only that profile's timetable and plan; the
  leaderboard and chatrooms are shared between profiles.
- **The helpers** sit behind one function, `plan_goal(profile, goal, members, today, lang)`,
  which reports each step as it happens. **Code vs model**: code builds the calendar of free
  slots, the weekly budget and every check; the model only writes the curriculum (milestones,
  session titles and details) and picks slots from the list. See
  [docs/interfaces.md](docs/interfaces.md).
- **Design**: one stylesheet, zinc neutrals, one burnt-orange accent, Outfit and Geist Mono fonts,
  Phosphor icons, light and dark mode from the system setting.

A line-by-line explanation of the code is in [docs/CODE_WALKTHROUGH.md](docs/CODE_WALKTHROUGH.md).

## Working together

- `main` is the product. Changes reach it only through pull requests that someone else has read.
- Make a branch per change: `feature/<what>`, `fix/<what>`, `docs/<what>`.
- Before opening a pull request: `pytest` passes and `docker compose up --build` starts.

