# Code walkthrough

This explains how every file works, block by block, with line numbers, so anyone on the team
can change the code without guessing. Read it top to bottom once; after that, jump to the file
you are editing. Line numbers are for the commit that adds this document.

**The big picture in one paragraph.** Reflex runs a Python server. Each browser tab gets its own
*state* object on that server (`AppState` and its children). The page is built from Python
functions that return components (`rx.el.div(...)`), and Reflex turns them into a React page.
When you click something, the browser sends an *event* over a websocket; Python runs the
*event handler*, changes the state, and Reflex sends back only what changed. The plan itself is
made by plain Python in `project5/agents/`, which knows nothing about the web.

```
browser ──click──▶ event handler (state/*.py) ──calls──▶ agents/*.py (pure logic)
   ▲                         │
   └──── changed vars ◀──────┘   pages/*.py + components/*.py describe what to draw
```

---

## 1. Configuration and running

### `rxconfig.py`

| Lines | What it does |
| --- | --- |
| 1 | Imports Reflex. |
| 3-10 | `rx.Config(...)` is read by the `reflex` command. `app_name="project5"` tells Reflex the app lives in `project5/project5.py`. `SitemapPlugin` writes `sitemap.xml` so search engines find every page. No Tailwind or Radix theme plugin: the look comes from our own `assets/styles.css`. `show_built_with_reflex=False` hides Reflex's floating badge, which covered the Profile tab (allowed for self-hosted apps). |

### `requirements.txt` / `requirements-dev.txt`

Runtime packages, pinned so every clone gets the same versions: `reflex` (the web framework),
`openai` (the official client for the Hobby Assistant) and `python-dotenv` (reads `.env`). The
dev file adds `pytest` for the tests (`-r requirements.txt` means "everything in that file too").

`pytest.ini` has two settings: `pythonpath = .` lets the tests write `import project5` from the
repo root, and `testpaths = tests` tells pytest where the tests live.

### `Dockerfile`

One stage, one process, one port. Reflex serves both the pages and the live backend on 8080.

| Part | What it does |
| --- | --- |
| `FROM python:3.13-slim` | The small official Python image. |
| `ENV` | No `.pyc` files, unbuffered logs, no pip cache, Reflex telemetry off, `DATA_DIR=/data`. |
| `COPY --from=oven/bun` | The `bun` program, which Reflex uses to build the React pages it generates from our Python. |
| `useradd ... app` | The app runs as a normal user, never as root; `/data` belongs to it. |
| `COPY requirements.txt` + `pip install` | Installed before the code is copied, so Docker caches it and code changes do not reinstall packages. |
| `COPY . .` | The app only: `.dockerignore` leaves out secrets, tests, docs, scripts and local folders. |
| `reflex export --frontend-only` | Builds the pages once while building the image, so the container starts in seconds. |
| `VOLUME /data` | Admin rules and calendar feeds; compose mounts a named volume so they survive restarts. |
| `HEALTHCHECK` | Asks `/ping` every 30 seconds. |
| `CMD` | `--env prod` is the fast production mode; `--single-port` serves pages, the websocket, `/ping` and `/calendar/...` on 8080. |

### `compose.yaml`

`docker compose up --build` reads this file: build the image from `.`, map port 8080 to your
machine, keep `/data` in the `hobby-data` volume, restart it if it crashes. `REFLEX_API_URL` is
the address the browser uses to reach the app; it defaults to `http://localhost:8080` and is read
when the container starts, so opening the app from a phone only needs
`API_URL=http://<your-ip>:8080 docker compose up`, no rebuild. `env_file` passes `.env` (the
OpenAI key, `ADMIN_PASSWORD`, `PUBLIC_URL`) into the container when the file exists.

### `.env.example`

The settings for the Hobby Assistant, with comments. Copy it to `.env` and add your key. `.env`
is ignored by git and by Docker builds, so the key never lands in the repo or in the image.
`scripts/check_model.py` tries the strongest reasoning settings first (effort `max`, mode `pro`),
steps down until the model accepts one, and writes that into `.env`. It never prints the key.

### `.dockerignore`, `.gitignore`

Lists of paths to leave out of the image and out of git: virtual environments, build output
(`.web`, `.states`), caches, secrets (`.env`), editor and agent folders, and the local
`_site/` and `learning/` folders that are not part of the product.

### `reflex.lock/`

Written by Reflex. It pins the exact JavaScript packages (React, React Router, Phosphor icons,
sonner for toasts). Commit it, like a lock file in any project, so every build gets the same
versions. Do not edit it by hand.

---

## 2. Entry point: `project5/project5.py`

| Lines | What it does |
| --- | --- |
| 1-5 | Module docstring: Reflex imports this file because of `app_name` in `rxconfig.py`. |
| 7 | `from __future__ import annotations` lets type hints refer to classes defined later. Used in every file. |
| 9-12 | Imports Reflex, the `pages` package and the state classes that some pages need on load. |
| 14-17 | `DESCRIPTION`: the meta description search engines show. It uses the search phrases naturally (hobby planner app, learn a new hobby, skill goal planner, weekly practice schedule). |
| 21-40 | `HEAD`: tags added to every page's `<head>`. `viewport` with `viewport-fit=cover` lets the layout use the whole phone screen and the safe-area padding. Two `theme-color` tags colour the phone's status bar for light and dark mode. The `apple-mobile-web-app-*` and `mobile-web-app-capable` tags make "Add to Home Screen" open like an app. `manifest` points to the PWA manifest. Then the favicon, the iOS icon, the Google Fonts for Outfit and Geist Mono, and `pwa.js` (service worker + speech input), loaded with `defer` so it does not block the page. |
| 42-47 | `app = rx.App(...)`: our stylesheet, the head tags, `lang="en"` for screen readers and SEO, and the toast area at the top centre with `rich_colors=False` so success toasts are not green (only one accent colour is allowed). |
| 51-61 | `ROUTES`: one row per screen: the URL, the function that draws it, the browser tab title (also the search result title), and extra events to run when the page opens (reset the goal form, start onboarding at step 1, set leaderboard filters). |
| 63-71 | Registers every page. `on_load=[AppState.load, *extra]` means: whatever page opens first, the data is loaded first. `image` is the preview picture for link sharing. |

---

## 3. The data model: `project5/models.py`

Everything the app stores is a `@dataclasses.dataclass`: a class with named fields and an
automatic constructor, so `FreeSlot("f1", "Mon", "18:30", "19:30")` just works. No Reflex import
here, so tests and the planner use it without a web server.

| Lines | What it does |
| --- | --- |
| 14-18 | Fixed lists (tuples so they cannot be changed by accident): week days, levels, fitness levels, hobbies, session lengths. The UI builds its dropdowns and buttons from them. |
| 21-28 | `FreeSlot`: one window of free time, e.g. Monday 18:30-19:30. Times are `"HH:MM"` text, easy to show and to compare. |
| 31-40 | `Profile`: what onboarding asks: fitness, preferred session length, skills, free slots, and the privacy switch `show_on_leaderboard`. |
| 43-51 | `Goal`: hobby, target text, starting level, start date (always a Monday, so weeks line up) and deadline. Dates are ISO text (`"2026-11-14"`), which sorts correctly as text. |
| 54-60 | `Resource`: one guide or drill the Researcher found. |
| 63-69 | `Milestone`: what one week aims for. |
| 72-85 | `Session`: one practice block in the timetable. `status` is `planned`, `done` or `skipped`; `reminder` is the per-session notification switch. |
| 88-96 | `Plan`: the whole generated plan. |
| 99-104 | `AgentStep`: one line of the "how this plan was built" trace. |
| 107-114 | `PlanResult`: what `make_plan` returns: a plan or a readable error, plus the trace. |
| 117-131 | `Member`: another user. Only public fields; there is deliberately no timetable field, so another user's schedule cannot leak. |
| 133-150 | `ChatMessage` and `ChatRoom`. `mine=True` marks your own messages so they are drawn on the right. |

---

## 4. The helpers: `project5/agents/`

### `researcher.py`

| Lines | What it does |
| --- | --- |
| 15-24 | `Research`: what the Researcher hands to the Planner: resources, the learning path (`stages`, each a title and a detail) and the session types to rotate through (`tasks`). `{milestone}` and `{tempo}` in a task are filled in later. |
| 27-124 | `CATALOG`: a curated research result per hobby. Real, well-known sources (JustinGuitar, NHS Couch to 5K, Drawabox, Lichess) so the advice is genuinely useful. Eight stages each, from first steps to the goal. |
| 127-136 | `research(goal)`: picks the hobby's entry (Guitar if unknown) and skips early stages for higher levels: `LEVELS.index("Intermediate")` is 1, so an intermediate player starts at stage 2. Returns copies (`list(...)`) so the catalog itself is never changed. |

### `planner.py`

| Lines | What it does |
| --- | --- |
| 15-21 | Rules as constants: a slot must be at least 15 minutes; plans are at most 16 weeks; sessions per week by level; for running the fitness level decides instead (more runs for fitter people). |
| 26-29 | `to_minutes("18:30")` = 1110. Turning times into numbers makes comparing and subtracting easy. |
| 32-33 | `slot_minutes`: length of a free slot. |
| 36-37 | `monday_of`: `weekday()` is 0 on Monday, so subtracting it gives that week's Monday. |
| 40-45 | `count_weeks`: days from the start Monday to the deadline, divided by 7 and rounded **up** (`math.ceil`), kept between 1 and 16. |
| 50-58 | `sorted_slots`: drops unknown days and too-short slots, keeps the longest slot per day (one session per day), and sorts them Monday→Sunday, then by time. |
| 61-80 | `pick_spread`: chooses which slots to use. For running, walks the week and only takes a slot if no chosen slot is on the day before or after, so there is always a rest day. Otherwise, if there are more slots than needed, it picks evenly spaced ones (`round(i * step)`), e.g. 4 out of 6 slots gives indexes 0, 2, 3, 4, so practice is spread through the week rather than bunched at the start. |
| 85-99 | `build_milestones`: stretches or squeezes the stages over the weeks. The formula maps week 1 to the first stage and the last week to the last stage, so the plan always ends on the goal itself. |
| 102-147 | `build_plan`: the core. Lines 104-106 work out weeks, milestones and slots. 108-112 choose sessions per week. 114-117 set up dates. The loop (118-145) goes week by week and slot by slot: the date is that week's Monday plus the slot's day index; sessions after the deadline are left out; the task rotates through the hobby's session types (`n % len(...)`); the metronome tempo rises 6 bpm per week; a resource is picked in rotation; the length is the user's preferred length but never longer than the slot (`min(...)`). The session id `s032` means week 3, session 2. |
| 152-174 | `open_slots`: free windows from a date onwards that have no session yet (skipped sessions free their day). Used by Move, by "Next free slot" and by the voice planner. Returns `(date, start, minutes available)` tuples. |

### `connector.py`

| Lines | What it does |
| --- | --- |
| 12-22 | `suggest_people`: keeps members with the same hobby who chose to be visible, keeps those at most one level away, and sorts by level distance first and then by points (the `-` puts the highest first). `[:limit]` keeps the top few. |

### `ai_planner.py` (the AI planner: draft, check, repair)

The model writes the plan; plain code decides what is allowed and checks it.

| Part | What it does |
| --- | --- |
| `Slot`, `slot_calendar` | Code lists every usable free slot from today to the deadline with an id like `W02-Wed`, its date, start and length. The model only ever chooses from this list. |
| `Budget`, `weekly_budget` | The weekly load, same as the built-in planner: sessions per week by level (by fitness for running), minutes per week = sessions x preferred length, rest days for running. |
| `find_problems` | The check, in plain Python: every milestone week 1..N exactly once; each session in a listed slot, no slot twice, at least 15 minutes and no longer than the slot, a known resource; every week with free slots has a session; weekly count and minutes within budget; no back-to-back runs. Returns `(template, values)` pairs so the same problem is sent to the model in English and shown in the trace in the user's language. `check_plan` is the English version. |
| `salvage` | When the loop ends without a clean draft: keeps the sessions of the best draft that break no rule (in date order, within budget), fills missing milestones from the learning path. Nothing is invented. |
| `to_plan` | Turns a checked draft into `Plan`/`Session` objects; ids `sNNk`, dates and times come from the slot, never from the model. |
| `submit_tool` | The one tool, a strict JSON schema: milestones (week, title, detail) and sessions (slot, minutes, title, detail, resource; resource is an enum of the researched resources). |
| `PLANNER_INSTRUCTIONS`, `brief` | The rules (the same ones the check enforces) and the input: goal, learner, learning path, session types, resources and the calendar. |
| `run` | The loop. Each round sends the brief (or the problems) with `tool_choice="required"` and `previous_response_id`, parses the `submit_plan` call, checks it, keeps the draft with the fewest problems, and reports each step through `report`. It stops when the check passes, after `MAX_ROUNDS` (4) drafts, or at the time limit (`PLANNER_TIME_LIMIT`, 120 s, enforced with `asyncio.wait_for`). Network, key and quota errors become a short reason (`readable_error`), never a crash. Counts tokens and the cost from `PRICE_IN`/`PRICE_OUT` (dollars per million tokens). |

### `__init__.py` (the `plan_goal` and `make_plan` entry points)

`plan_goal` (async) is what the New goal page calls: Researcher, then the AI planner when a key
is set (with its Planner and Checker steps), else or on failure the built-in planner, then the
Connector. Every step goes to `on_step` as it happens and the "working on it" line to
`on_status`. The result says which engine made the plan and how many drafts, seconds, tokens
and dollars it took. `make_plan` is the same flow without a model (tests, seed data).
`problem_text` shortens the Checker's list for the trace: one example per kind, "(+17 like it)".


| Lines | What it does |
| --- | --- |
| 1-12 | Docstring with the map of the three helpers and how to replace them with real agents. |
| 22-36 | `validate_goal`: returns a sentence describing the first problem (empty target, too long, no date, under a week, over 16 weeks) or `""`. The screen shows that sentence in red. |
| 39-51 | `make_plan` starts by validating; with no usable free slot it returns an error instead of an empty plan. |
| 53-60 | Researcher step, and its line in the trace. |
| 62-69 | Planner step; `per_week` is total sessions divided by weeks, for the trace text. |
| 71-77 | Connector step. |
| 78 | Returns the successful result. |

### `assistant.py` (the offline planner)

Answers simple requests without any AI service, in English and Russian. Used when there is no
OpenAI key, or when the AI service fails.

| Part | What it does |
| --- | --- |
| `WEEKDAYS`, `WEEKDAYS_RU`, `EXAMPLES` | Weekday names (Russian as word stems, so "среда" and "среду" both match) and the example requests shown as buttons. |
| `WORDS`, `has()` | The words it listens for, grouped by meaning ("move": move, push, перенеси, отложи...). `has(said, "move")` is true when any of them appears. |
| `Reply` | The text to show plus at most one change (`action`) and its details. The parser never edits data itself; the state applies the reply. That keeps it testable. |
| `describe` | "Run-through (Sat 10:00, 45 min)", in the chosen language. |
| `next_planned` | The earliest planned session from today on. |
| `target_day` | Reads "tomorrow"/"завтра" or a weekday and returns the next such date. |
| `understand` | Checks the request types in a fixed order: session length (10-120 min), reminders on/off, a question (only if no change word is present), then changes to the next session: done, skip, move (first open slot on the asked day or after it). "Tonight" with nothing left today changes nothing. Every reply goes through `tr()`, so it comes back in the app's language. |

### `llm.py` (the live Hobby Assistant)

| Part | What it does |
| --- | --- |
| `load_dotenv()`, `settings()` | Reads `.env`: `OPENAI_API_KEY`, `MODEL` (default `gpt-6-luna`), reasoning effort and mode, verbosity, optional base URL. `enabled()` is true when a key is set. |
| `TOOLS` | What the model may do in the app, as strict JSON schemas: complete a session, complete the daily practice, skip, move (only to a listed free slot), reminders on/off, open a page, add an extra session in a free slot, remember a fact about the user, open the streak calendar, sync the user's calendar. |
| `INSTRUCTIONS` | Who the assistant is (a warm coach), how to be proactive (time left before midnight, freezes, cheering, using what it learned, saving lasting preferences), how the app works (streak and freezes, points set by the admin, both calendar features) and a `{context}` slot. The context has the local time, hours to midnight, streak and freezes, level, the admin's rules, the learned findings and notes, and busy times. |
| `request_options()` | Turns the settings into request options; empty settings are left out so the model uses its defaults. |
| `run_turn()` | One answer: sends the question with the instructions and tools, streams text pieces to `on_delta`, and when the model calls tools, runs them through `call_tool` and sends the results back (at most 5 rounds). Returns the response id, so the next question continues the same conversation (`previous_response_id`). |

### `streak.py` (the Duolingo-style streak)

`compute(active_days, today, freezes_per_week) -> StreakInfo` replays the rules day by day from
the first active day: an active day adds one; a missed day uses a freeze if the streak is running
and one is left (the day is `frozen`, the count stays); otherwise the streak ends (`missed`).
Every Monday the freezes refill to `freezes_per_week` (they never pile up). Today is `pending`
until something is done, so the streak never drops in the morning. `StreakInfo` also has the
freezes left, the longest streak and whether a freeze saved yesterday. `week()` and `month()`
turn it into the cells of the pop-up's week row and month calendar.

### `habits.py` (what the app learns)

Every Done, Skip, Move and daily practice is logged as `Event(kind, weekday, hour, minutes)` in
the browser (`hl_habits`, at most 400). `follow_through(events, weekday, hour)` is the share of
sessions done on that weekday and part of the day, smoothed so one skip does not rule out a whole
evening (0.5 with no data). `findings(events)` turns the log into up to six plain sentences
(completion rate, best part of the day, most reliable day, most skipped day, usual length, usual
streak time) as `(template, values)` so they can be translated.

### `calendar.py` (Google Calendar, both ways)

| Part | What it does |
| --- | --- |
| `google_link()` | A link that opens Google Calendar with one session filled in. |
| `_escape()`, `_fold()` | iCalendar rules: escape `\ ; , newline`, split lines longer than 75 bytes. |
| `plan_ics(events, name, live=False)` | Sessions as iCalendar text, with a 15-minute alarm when the reminder is on. `live=True` adds the hints that make calendar apps fetch it again every hour. Times have no time zone, so they stay at the same clock time. |
| `write_feed()`, `read_feed()`, `feed_path()` | The live "Hobby Lifestyle" calendar of one browser, stored as `DATA_DIR/feeds/<token>.ics`. The token is random (24 characters) and checked against a strict pattern, so no other file can be read. |
| `subscribe_links()` | The Google "add by URL" link (`calendar.google.com/calendar/render?cid=webcal://...`) and the `webcal://` link for Apple Calendar and Outlook. |
| `busy_from_ics()` | Reads the user's own calendar with `icalendar` and `recurring-ical-events` (repeating events included): busy minutes per day. All-day events and events marked free do not block anything. |
| `public_host()`, `fetch_busy()` | Downloads the calendar: https only, never an address inside the server's own network, at most 5 MB. |
| `free_part()`, `clashes()` | The longest free stretch of a slot on a day, and whether a session overlaps a busy time. |

### `adjust.py`

`fit_around_busy(profile, sessions, busy, today, events)` moves every planned session that clashes
with a busy time to a free time in the next week (`open_slots` with `busy`), choosing among the
first three days with room the time with the best `follow_through`. With no room at all the
session is skipped. Returns the list of changes for the toast.

---

## 5. Starting data: `project5/seed.py`

| Lines | What it does |
| --- | --- |
| 16-19 | You are Danylo. `EARLIER_POINTS` stands for points earned before this goal (an earlier finished goal). |
| 22-36 | Danylo's profile: six free slots across the week, moderate fitness, 45-minute sessions, three skills. |
| 39-47 | The active goal starts on the Monday two weeks before today, so today is always in **week 3 of 8**, and the deadline is 8 weeks later (about two months). |
| 50-65 | Other people with deliberately uneven points and streaks. Andrii chose to be hidden from leaderboards. |
| 68-77 | `plan(today)`: runs the real `make_plan` (so seeded data follows the same rules as new plans), then marks past sessions done except the 3rd and 8th, which are skipped: a realistic, imperfect history. |
| 80-105 | Chatrooms by hobby and level, and a short message history. |

---

## 6. State: `project5/state/`

**How Reflex state works.** A class that inherits `rx.State` holds *vars* (class attributes
with types). Methods decorated with `@rx.event` are *event handlers*: the browser calls them.
Methods decorated with `@rx.var` are *computed vars*: values derived from other vars that
Reflex recalculates when their inputs change. A child class (`PlanState(AppState)`) can read and
change its parent's vars. Pages use `AppState.points` (a reference, not the number) and Reflex
keeps the screen in sync.

### `app.py` (owns the data)

| Lines | What it does |
| --- | --- |
| 28-29 | Goal bonus points and month abbreviations. |
| 32-34 | `session_points`: 10 points for showing up plus 1 per 5 minutes (`//` is whole-number division). A 45-minute session gives 19. |
| 37-40 | `end_time("18:30", 45)` = "19:15". `% 24` wraps past midnight. |
| 43-45 | `parse_day`: ISO text → date, with today as the fallback before data is loaded. |
| 48-57 | `day_label`: "Today", "Tomorrow", "Yesterday" or "Mon 16 Nov". |
| 60-75 | `SessionView`: a session with every label already formatted. Formatting in Python keeps the page code simple and avoids date maths in JavaScript. |
| 78-92 | `to_view`: builds a `SessionView` from a `Session`. |
| 95-113 | `AppState` vars: `ready` (false until data is loaded, so pages show skeletons), today's date, the profile, the goal, the plan pieces, people, rooms, messages, points from earlier goals, goals reached, subscription. Defaults are empty; `load` fills them. |
| 117-136 | `load`: runs on every page open (see `project5.py`), but only does work the first time (`if self.ready: return`). It fills everything from `seed.py` and sets `ready = True`, which swaps the skeleton for the real page. |
| 140-143 | `points`: earlier points plus the points of every done session. |
| 145-158 | `streak`: walks past sessions from newest to oldest, counting done ones until the first skipped one. Days without a planned session do not break it. |
| 161-166 | `current_week`: days since the start Monday divided by 7, plus 1, kept inside the plan. |
| 169-174 | `goal_progress`: done sessions as a percentage of all sessions in the plan. |
| 177-189 | Totals for the metrics: sessions done overall, done this week, planned this week. |
| 191-207 | Labels: this week's milestone, the deadline, and the date shown on Today ("Saturday, 14 Nov"). |
| 210-213 | `today_sessions`: today's sessions, sorted by time, as views. |
| 215-221 | `next_session`: the first planned session after today, as a one-item list (a list so the page can use `rx.foreach`, which also handles "nothing next"). |
| 224-234 | `my_rank`: 0 if you are hidden; otherwise 1 plus the number of visible people in your hobby and level with more points. |
| 236-238 | `initials`: first two letters of your name for the avatar. |
| 242-246 | `_find`: the session with a given id. The underscore means "helper, not an event". |
| 248-262 | `toggle_done`: done ↔ planned. Marking done turns its reminder off. When every non-skipped session is done the goal is reached: +1 goal, +150 points. Returns a toast (the small message at the top). |
| 264-271 | `skip_session`: marks skipped and turns its reminder off. |
| 273-278 | `restore_session`: undo a skip. |
| 280-289 | `move_session`: a plain method (no `@rx.event`) used by other states: sets the new date, time and length and re-sorts the list. |
| 291-295 | `set_reminder`: the per-session switch on the Reminders list. |
| 297-300 | `choose_subscription`: switches between Basic and Everything (no payment is taken). |

### `plan.py` (timetable, reminders, the session sheet)

| Lines | What it does |
| --- | --- |
| 16-46 | View dataclasses for the screen: a day column, a month cell, a "move to" option, a reminder row. |
| 50-55 | Vars: which view is shown, which week and month are on screen (`""` means "this week/month"), which session's sheet is open, and the chosen move option. |
| 57-60 | `set_view`: the segmented control can send a string or a one-item list; both are accepted. |
| 63-75 | Week navigation: `_monday` is the Monday on screen, `shift_week(+1/-1)` moves it, `this_week` jumps back. |
| 77-104 | `week_title` ("Week 3 of 8 · 9 Nov - 15 Nov") and `week_milestone` for the week on screen. |
| 106-127 | `week_days`: seven `DayView`s, each with that day's sessions. |
| 130-143 | Month navigation. `year * 12 + month` turns a month into one number so adding or subtracting months is simple arithmetic. `open_week_of` is used when you tap a day in the month view. |
| 146-187 | `month_title` and `month_cells`: a calendar grid starting on the Monday before the 1st, up to 6 rows, each cell knowing how many sessions are planned and done (skipped ones are not counted). |
| 189-201 | Opening and closing the session sheet, and the open session as a view. |
| 203-217 | `move_options`: up to 8 free slots in the next two weeks, from today or the session's date onwards, excluding its current place. The value `"2026-11-16|18:30|45"` packs date, time and minutes into one string for the `<select>`. |
| 219-231 | `set_move_choice` and `confirm_move`: checks a choice was made (error toast otherwise), unpacks the string, moves the session, closes the sheet. |
| 233-246 | `reschedule_next`: the "Next free slot" button: first open slot after the session's day. |
| 248-258 | `sheet_done` / `sheet_skip`: close the sheet and hand over to the shared handlers in `AppState`. |
| 262-284 | `reminders`: planned sessions in the next 7 days, each with its notification time 15 minutes before the start. |
| 286-290 | `reminders_on`: how many planned sessions still have reminders on. |
| 293-295 | `suggested_people`: the Connector's top 3 for the "How this plan was built" box. |

### `goal.py` (New goal form and the helpers trace)

| Lines | What it does |
| --- | --- |
| 15-20 | Example targets per hobby, used as the placeholder and by "Use example". |
| 23-31 | Form vars, the error text, whether a build is running, the trace steps, and whether it finished. |
| 33-43 | Placeholder and the allowed date range for the date picker (1 to 16 weeks from today). |
| 45-53 | `start_form`: runs when the page opens: clears old errors and suggests a deadline 8 weeks away. |
| 55-77 | One small setter per field; typing clears the error. |
| `build` | A **background** event (`@rx.event(background=True)`): it runs while the page stays live, and changes state only inside `async with self`. It validates first (error stays on the form), sets `building` and the `working` line, scrolls to the helpers list, then calls `plan_goal`. Each finished step is appended to `steps` the moment it happens (with a short pause so it can be read) and `working` shows what the model is doing now. Any unexpected error ends with a readable message instead of a stuck button. At the end it keeps the points already earned (`earlier_points = points`), marks sessions earlier this week as skipped, replaces the plan, fills `run_info` ("AI planner · 2 drafts · 53 s · $0.0040") and shows a success toast. |

### `community.py`

| Lines | What it does |
| --- | --- |
| 13 | Message length limit. |
| 16-20 | The open room, the draft text, the error, and the people you sent a request to. |
| 22-40 | The open room, its messages newest first (the CSS flips the list so the newest is at the bottom and in view), the Connector's suggestions, characters left. |
| 42-51 | Switch room; typing clears the error. |
| 53-75 | `send`: rejects empty or too-long messages with a readable error, otherwise adds the message with your name, initials and the current time, and clears the composer. |
| 77-84 | `connect`: toggles a connection request and confirms with a toast. |

### `scores.py`

| Lines | What it does |
| --- | --- |
| 12-20 | `Row`: one leaderboard line. |
| 23-35 | The two filters; `start_page` sets them to your own hobby and level the first time you open Scores. |
| 37-43 | Filter setters (the dropdowns call them). |
| 45-71 | `leaderboard`: visible members that match the filters, plus you if you opted in and match. Sorted by points, highest first; `enumerate` adds the rank. |

### `profile.py` (Profile and onboarding)

| Lines | What it does |
| --- | --- |
| 12 | The four onboarding steps. |
| 15-23 | The new-slot form, the new-skill input, their errors, and the onboarding step. |
| 26-32 | Slots sorted by day, and total free minutes a week. |
| 34-65 | `add_slot` validates (times present, at least 15 minutes, no overlap with another slot on that day: two ranges overlap when each starts before the other ends), then gives it the next free id and adds it. |
| 67-89 | Remove a slot; set fitness and session length; the leaderboard privacy switch. |
| 91-115 | Skills: add with validation (not empty, under 40 characters, no duplicates), remove. |
| 117-147 | Onboarding: titles, "Step 2 of 4", and Next/Back. Step 1 needs at least one free slot. The last step goes to New goal. |

### `assistant.py` (state for the Hobby Assistant)

| Part | What it does |
| --- | --- |
| `Line` | One message: `you`, `assistant` or `note` (a grey notice, for example "the offline planner answered"). |
| vars | Open or not, the draft, listening, `thinking` (while the model answers), the conversation, and `_response_id` (backend only, the underscore keeps it off the browser). |
| `examples` | Example chips, translated; chat-style examples when the AI is on. |
| `start_listening`, `heard` | Speech input through `window.hlListen()` in `pwa.js`, in Russian when the app is in Russian. |
| `_context()` | What the model knows each turn: today, profile, goal and week, streak, points, the sessions from yesterday to two weeks ahead (with ids), and the free slots. |
| `_run_tool()` | Runs a tool the model asked for, using the same helpers the buttons use. A move is only allowed into a real free slot. |
| `_offline()` | Asks `understand()` and applies its change. |
| `ask` | A **background** event, so the app stays usable while the model thinks. Without a key it answers offline straight away. With a key it adds an empty answer bubble and streams text into it (about 20 updates a second). If the old conversation expired it retries fresh once; if the service fails before any text, it shows a note and answers offline. Pages the model opened are visited at the end. |

### `__init__.py`

Re-exports the state classes so other files can write `from project5.state import PlanState`.

---

## 7. Components: `project5/components/`

### `icons.py`

| Lines | What it does |
| --- | --- |
| 14-20 | `PhosphorIcon`: tells Reflex to import from the npm package `@phosphor-icons/react` at a pinned version, and that it accepts `size` and `weight` props. |
| 23 | A cache so each icon class is created once. |
| 25-38 | `icon("Guitar")` creates (once) a subclass whose React tag is `GuitarIcon` and renders it. Icons are hidden from screen readers unless given their own label, because the text next to them already says what they mean. |
| 42-58 | Hobby → icon, and `hobby_icon` which works with plain text or with a state var (using `rx.match`, Reflex's `switch`). |

### `ui.py` (small building blocks)

Every function returns plain HTML elements with a CSS class from `styles.css`.

| Lines | What it does |
| --- | --- |
| 16-18 | `link`: React Router link, so changing screens does not reload the page. |
| 21-30 | `button`: label, optional icon, variant (`primary` uses the accent) and size. `type="button"` stops it from submitting forms by accident. |
| 33-41 | `icon_button`: round icon-only button; `aria-label` gives screen readers a name. |
| 44-49 | `chip` (toggle with `aria-pressed`) and `tag` (small grey label). |
| 52-61 | `section`: a heading with an optional action on the right, then content. |
| 64-69 | `error_text`: red message with an icon, only when the message is not empty; `role="alert"` makes screen readers read it at once. |
| 72-78 | `field`: label + control + optional hint + optional error. |
| 81-93 | `select`: the native `<select>` (so phones show their own picker) with our caret icon on top. |
| 96-104 | `switch`: a button with `role="switch"` and `aria-checked`; clicking sends the opposite value (`~checked`). Neutral colours, because the accent is reserved. |
| 107-121 | `segmented`: Week / Month / Reminders style control. |
| 124-135 | `progress`: the accent bar with the right ARIA attributes. |
| 138-155 | `metric`, `empty_state`, `avatar`. |
| 156-179 | `sheet`: when `is_open`, draws a dim overlay (tap it to close) and the panel with a grab handle, a title and a close button. It is a bottom sheet on phones and a centred panel on wider screens (CSS). |
| 182-207 | Skeletons: grey blocks in the same shapes as the real Today page, shown while data loads, so nothing jumps when it arrives. |

### `layout.py` (the app shell)

| Part | What it does |
| --- | --- |
| `TABS`, `sidebar()`, `tabbar()` | The five tabs; desktop sidebar with Plans and "Hobby Assistant" at the bottom; phone tab bar. The current tab gets `aria-current="page"`. |
| `topbar()` | The streak pill (from `components/streak.py`) and the points with your level; tapping the points opens Scores. |
| `TUTORIAL`, `tutorial()` | The quick tour: four steps (welcome and language, the streak, the plan, the assistant), dots, Skip / Back / Next / "Let's start". Seen once, remembered in the browser. |
| `assistant_sheet()` | The Hobby Assistant: answers drawn as Markdown, typing dots while it thinks, example chips when empty, mic, text box, Send (off while thinking). |
| `layout()` | Wraps every page: sidebar, top bar, content (or the skeleton until `ready`), tab bar, the sheets, the streak pop-up and the celebration. The shell carries `data-today-done`, `data-risk-hours` and `data-lang` for `assets/streak.js`. |

### `streak.py` (the streak on screen)

| Part | What it does |
| --- | --- |
| `streak_pill()` | The fire, the count, a countdown (only in the last hours) and the freezes left; tapping it opens the pop-up. |
| `streak_sheet()` | The pop-up: big fire and number, time left or "Today counts", the Mo-Su row (check, snowflake, cross, dashed ring for today), the freezes, a month calendar with arrows (done days join into one band, frozen days are blue), and three numbers. |
| `celebration()` | Full screen when today's first thing is done: the fire ignites, the old number rolls up into the new one, the week row and a cheer, then Continue. |

### `calendar_card.py`

`calendar_section()`: the Hobby Lifestyle calendar card (Add to Google Calendar, Apple or Outlook,
Copy address, a note when the app is not yet at a public address, Stop updating) and the "Your own
calendar" card (paste the secret iCal address, Sync now, Disconnect). `habits_section()`: what the
assistant learned and the notes it saved, each removable, and Clear.

### `session.py`

| Part | What it does |
| --- | --- |
| `status_tag` | Done / Skipped / Planned with icons, in neutral grey. |
| `done_button` | One pill: **Done**, filled with the accent once done (tap again to undo); **Restore** when skipped. |
| `session_row` | Time, length, title and what to do; tapping the text opens the sheet. |
| `session_sheet` | Details, Done/Undo, Skip/Restore, Next free slot, **Add to Google Calendar** (opens a new tab), and Move to a free slot. |

---

## 8. Pages: `project5/pages/`

Each file has one `*_page()` function that calls `layout(...)` with its content. They only
describe what to draw; all behaviour is in the state.

- **`today.py`**: the voice button (accent circle with a mic), the goal card (hobby icon, goal,
  points in Geist Mono, week X of Y, progress bar, current milestone and deadline), today's
  sessions or a "Rest day" empty state, the four metrics (sessions this week, streak, goal
  progress, rank or "Hidden"), and "Next up". `grid-2` puts metrics in a right column on desktop.
- **`plan.py`**: header with the goal and "New goal", the segmented control, then `rx.match`
  shows the week grid, the month calendar (dots: filled = done, ring = planned) or the reminders
  list with switches. Below: weekly milestones (Past / This week tags) and "How this plan was
  built" with the Researcher's resources, the Planner's summary and the Connector's people.
- **`goal.py`**: hobby chips, target input with "Use example", level, deadline (date picker
  limited to 1-16 weeks), the error line and "Build my plan". The trace shows each helper with a
  skeleton line until its result arrives, then a "See the timetable" button.
- **`community.py`**: room chips (scroll sideways on phones), the chat with message bubbles
  (yours dark, on the right), the composer with validation and a characters-left counter near
  the limit, and people at your level with Connect / Requested.
- **`scores.py`**: four metrics (the streak opens the pop-up), your level with a progress bar,
  how points work with the admin's numbers, what points are, what they give you and why we have
  them, and the leaderboard (if the admin turned it on) with your row highlighted.
- **`admin.py`**: locked until `ADMIN_PASSWORD` is entered (five wrong tries end the session's
  attempts; with no password set it explains how to turn it on). Unlocked: one number field per
  rule, the leaderboard switch, Save, Back to defaults and Lock.
- **`profile.py`**: four reusable sections (free time, fitness, skills, session length) plus
  privacy and subscription. `onboarding_page` shows the same sections one per step with
  Back/Continue.
- **`plans.py`**: the two subscriptions from the `PLANS` list, with what each includes and a
  Choose button (or "You are on this plan").

---

## 9. Browser files: `assets/`

### `styles.css`

- **Tokens (top of file)**: every colour, radius and font is a CSS variable on `:root`. The
  `@media (prefers-color-scheme: dark)` block swaps the colours when the phone or computer is in
  dark mode. The accent is `#D9541E` (light) / `#EE6A35` (dark); text on it is near-black
  `#0C0C0E`, which passes WCAG AA (4.8:1 and 6.3:1; white on `#D9541E` would only be 4.0:1).
  In dark mode error *text* uses a lighter red because `#DC2626` on `#18181B` is only 3.7:1.
- **Shell**: `.main` is a 560px column on phones with room for the tab bar and the iPhone home
  indicator (`env(safe-area-inset-bottom)`). From 1024px wide the tab bar hides, the sidebar
  shows and `.grid-2` makes two columns.
- **Components**: buttons and chips are fully rounded (`999px`), inputs 10px, cards 16px.
  Inputs use 16px text so iPhones do not zoom in when you tap them. `:active` scales give
  instant press feedback.
- **Timetable**: the week is a list of days on phones and a 7-column grid on desktop.
- **Sheet**: slides up from the bottom on phones, pops in centred on wider screens.
- **Skeletons**: soft pulsing grey blocks. `prefers-reduced-motion` turns animations off for
  people who ask their system for less motion.

### Liquid glass (end of `styles.css`)

The look follows iOS "liquid glass". Floating layers (the tab bar, the sidebar, the top bar pills,
panels) are thick glass: a see-through fill, `backdrop-filter: blur() saturate()`, a bright top
edge (`--sheen`) and a soft shadow. Cards are a lighter glass. Anything *inside* glass uses a
flat fill (`--fill`) instead of more glass, so text stays readable. The selected tab or segment is
a raised "lens" (`--lens`). A faint accent glow behind the page (`body::before`) gives the glass
something to show through. People who ask their system for less transparency or more contrast
get solid surfaces instead. Panels open over a dimmed, blurred page; Escape closes them
(`pwa.js`).

### `motion.js` and `vendor/gsap.min.js`

GSAP 3.15.1 is saved in the repo (no CDN, works offline). `motion.js` only decorates: if GSAP is
missing or the system asks for reduced motion, it does nothing.

1. New cards, rows and messages slide up and fade in once (a `MutationObserver` notices them;
   one batch per frame, with a small stagger).
2. Done, primary buttons and the mic get a quick springy press.
3. The fire pops when the streak goes up and breathes gently while lit.
4. Progress bars fill from the left.

Sheets keep their CSS animation, because on desktop they are centred with `transform`.

### `pwa.js`

Registers the service worker (silently skipped where not supported) and defines
`window.hlListen()`, which uses the browser's speech recognition and resolves with the text
heard, `""`, `null` (not supported) or `"error:..."`. `finish` makes sure it resolves only once.

### `sw.js` (service worker)

On install it caches the app shell (home page, CSS, JS, manifest, icons). On activate it
deletes caches from older versions. On fetch: never touches the backend routes or other
websites; pages are network-first (fresh when online, cached when offline); other files are
cache-first and refreshed in the background.

### `manifest.json`

Name, icons (including a "maskable" one Android can crop to a circle), colours, `standalone`
display (no browser bar when installed) and shortcuts for Today, Plan and New goal.

### Icons: `scripts/make_icons.py`

Draws the icons with only the standard library: for every pixel it samples 16 points to decide
how much of the pixel is background and how much is the orange ring and dot (smooth edges), then
writes PNG bytes by hand (`zlib` compression, `struct` for the header). The favicon is an `.ico`
that wraps a 32px PNG. Run it again after changing colours.

---

## 10. Languages: `project5/i18n.py`

The app is written in English; `RU` maps each English text to Russian. In Python, `tr(text,
lang)` translates. On the page, `t(text)` (in `components/ui.py`) reads `AppState.texts[text]`,
a dictionary the state sends once per language, so switching language redraws everything
without reloading. Day and month names are lists per language; `plural()` picks the Russian
form (1 день, 2 дня, 5 дней). The chosen language is kept in the browser (`hl_lang`).

To add a text: write `t("New text")`, add `"New text": "Новый текст"` to `UI_RU`, run
`pytest tests/test_i18n.py`.

## 11. Tests: `tests/`

- `test_planner.py`: same input gives the same plan; every session fits inside a free slot;
  one milestone per week ending on the goal; helpers report in order; running never on
  neighbouring days; no free time and too-close deadlines give readable errors; a short slot
  limits session length; open slots skip taken days; the Connector matches hobby and level; the
  seeded goal is in week 3 of 8 with an imperfect history.
- `test_assistant.py`: "move tonight's session to tomorrow" lands on tomorrow; skip, done,
  length (and its limits), reminders off, questions change nothing, unknown requests explain
  the options, "tonight" with nothing left today changes nothing, and the same in Russian.
- `test_streak_calendar.py`: the streak waits for today, a freeze covers a missed day and adds
  nothing, no freezes left ends it, freezes refill on Monday, week and month cells, the seeded
  history; admin rules save, load, clamp and recover from a broken file; points and levels; habits
  learn reliable times and survive junk; busy times from a calendar (repeats, all-day, free);
  sessions move out of busy times; the live feed is stored and can be subscribed; private
  calendar addresses are refused.
- `test_features.py`: the daily streak (counts today, waits for today, a missed day breaks it);
  the Google Calendar link and `.ics` file (escaping, reminders, crossing midnight, line length);
  one assistant turn with a fake model (a tool call, then streamed text).
- `test_ai_planner.py`: the AI planner with a fake model (no network): a good draft passes; the
  check catches each rule (unknown slot, slot twice, too long, empty week, missing milestone,
  weekly budget, back-to-back runs); a passing plan is used and code sets every date and time;
  problems go back as `function_call_output` and the repair is used; after 4 bad drafts code
  cleans up the best one; a failing model or nothing to save falls back to the built-in
  planner; the time limit stops the loop; the cost uses the prices per million tokens.
- `test_i18n.py`: every text on screen (and every Checker problem and stop reason) has a Russian
  translation with the same `{placeholders}`.

Run them with `pytest`. CI (`.github/workflows/ci.yml`) runs them on every push, checks every
page compiles (`reflex compile --dry`), builds the Docker image and checks the container answers.
