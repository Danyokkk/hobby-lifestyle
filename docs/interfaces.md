# Interfaces

The screens never call the helpers directly. They go through one function and a few
dataclasses, so each part can be changed (or replaced by an AI agent) on its own.

## The entry point

```python
from project5.agents import plan_goal

result = await plan_goal(profile, goal, members, today, lang, on_step=..., on_status=...)
```

| Argument | Type | Meaning |
| --- | --- | --- |
| `profile` | `Profile` | free slots, fitness, preferred session length, skills |
| `goal` | `Goal` | hobby, target text, level, start Monday, deadline |
| `members` | `list[Member]` | public profiles the Connector may suggest |
| `today` | `datetime.date` | used to check the deadline and to skip slots already past |
| `lang` | `"en"` or `"ru"` | language of the trace and of AI-written sessions |
| `on_step` | `async (AgentStep) -> None` | called with each finished step, for the live trace |
| `on_status` | `async (str) -> None` | "The Planner is fixing the plan..." while the model works |
| `use_ai`, `api` | optional | force the AI planner on/off; pass a fake model in tests |
| `web` | optional | web research on/off (default: on whenever the model is used) |

It returns a `PlanResult`:

| Field | Type | Meaning |
| --- | --- | --- |
| `ok` | `bool` | `True` when a plan was made |
| `plan` | `Plan \| None` | weeks, milestones, sessions, resources |
| `steps` | `list[AgentStep]` | one line per step (`role`, `summary`, `ok`), shown on New goal |
| `error` | `str` | a sentence the user can read when `ok` is `False` |
| `engine` | `str` | `"ai"` (model + checks) or `"rules"` (built-in planner) |
| `rounds`, `seconds`, `tokens_in`, `tokens_out`, `cost` | numbers | what the AI planner spent |

`make_plan(profile, goal, members, today, lang)` is the same without a model (synchronous,
always the built-in planner). All types live in [`project5/models.py`](../project5/models.py).

## The helpers

| Helper | File | Input | Output |
| --- | --- | --- | --- |
| Researcher | `agents/researcher.py` | `Goal` | `Research` (resources, learning stages, session types) |
| Search agent | `web_research.search` | hobby, level, target, lang | raw results from the model's web search (JSON) |
| Link checker | `web_research.check_links` | raw results | `list[Resource]`: https, public host, opens, no duplicates, at most 5 |
| Web research | `web_research.find` | `Goal`, lang | `Found` (resources, how many were proposed, cached or not, why empty) |
| Planner (AI) | `agents/ai_planner.py` | `Profile`, `Goal`, today, `Research` | `Outcome` (a checked `Plan` or `None`) |
| Checker | `ai_planner.find_problems` | a draft, the calendar, the budget | list of problems (`[]` = passes) |
| Planner (built-in) | `agents/planner.py` | `Profile`, `Goal`, `Research` | `Plan` |
| Connector | `agents/connector.py` | hobby, level, `list[Member]` | `list[Member]` |

### The AI planner's contract with the model

- **Code gives** the calendar (`W02-Wed | Wed 2026-11-25 | 19:00 | 60`), the weekly budget and the
  rules, and one strict tool, `submit_plan(milestones, sessions)`.
- **The model gives** milestones (week, title, detail) and sessions (slot id, minutes, title,
  detail, resource). It never sets dates, times or ids.
- **Code checks** the draft and sends every problem back as the tool's output; the model sends
  the whole plan again. At most 4 drafts and `PLANNER_TIME_LIMIT` seconds.
- **At the limit** the best draft is cleaned up in code (`salvage`) and used only if it then
  passes the check; otherwise the built-in planner makes the plan and the trace says why.

### Web research

- **The model gives** 6 to 8 resources through a strict JSON schema (`title`, `url`, `kind`,
  `source`, `why`), using the `web_search` tool. It never decides what reaches the plan.
- **Code checks** each link: https only, no user name or password in it, a host that resolves to
  public addresses only (`calendar.public_host`), and a HEAD (or GET) answer below 400 without
  following redirects. Duplicates go, at most 5 stay.
- **Cache**: checked results are saved in the `research` table for 14 days, keyed by hobby,
  level, target and language. Nothing is cached when no link passed.
- **Fallback**: with no key, a failed or slow search (`RESEARCH_TIME_LIMIT`), or no working link,
  the built-in list from `researcher.py` is used and the trace says why.

## Plan health check

`agents/health.py`, plain code, runs on every change of the plan:

```python
health.check(profile, goal, sessions, today, busy, events) -> list[Issue]
health.fix(kind, profile, goal, sessions, today, busy, events) -> int   # sessions changed, in place
health.fix_all(...) -> int
```

`Issue` has `kind`, `severity` (`high`, `medium`, `low`), `text` and `values` (an English
template, translated by the app), `fix` (the button label) and `session_ids`.

| Kind | Found when | The fix |
| --- | --- | --- |
| `calendar` | a planned session overlaps a busy time in the user's own calendar | `adjust.fit_around_busy` |
| `outside_free` | a planned session is no longer inside a free slot | move it into free time, or skip it if none is left |
| `double_booked` | two planned sessions on one day | move the later one |
| `behind_pace` | fewer than 60% of at least 3 past sessions done | book a catch-up session this week |
| `heavy_week` | a week has 1.5 times the usual minutes and an hour more | move its longest session to the next week |
| `slipping` | a session sits at a day and time with a follow-through under 34% (3+ events) | move it to a time kept more often, within its week |
| `left_open` | a past session is still `planned` | mark it skipped |

Moves never go past the deadline and use the same free-slot search as everything else
(`planner.open_slots`, `adjust.best_option`). The assistant sees the issues in its context and
can apply them with the `fix_plan_problem(kind)` tool.

## Accounts and the database

`store.py` is the only module that talks to SQLite (`DATA_DIR/hobby.db`):

| Function | What it does |
| --- | --- |
| `create_user(name, email, password, google_sub, is_demo, data)` | a new account (`password` is already a scrypt hash) |
| `user_by_email`, `user_by_google`, `user_by_id` | find an account |
| `save_progress(user_id, data, board)` | the whole progress JSON plus the leaderboard row |
| `start_session(user_id) -> token`, `session_user(token)`, `end_session(token)` | sign-in sessions; only the token's SHA-256 is stored |
| `new_handoff(user_id) -> code`, `take_handoff(code) -> user_id` | one-time codes that finish Google sign-in |
| `board_members(exclude)` | leaderboard rows of real accounts |
| `new_oauth_state(purpose, user_id) -> state`, `take_oauth_state(state)` | one-time OAuth states (`login` or `calendar`) |
| `save_google`, `google_link`, `update_google`, `remove_google` | the Google link: encrypted refresh token, calendar id, sync token, pushed events |
| `request_friend`, `accept_friend`, `remove_friend`, `make_friends`, `friend_rows` | friends |
| `invite_code(user_id)`, `invite_owner(code)` | invite links |
| `cached_research`, `save_research` | the web research cache |
| `delete_user`, `claim_demo`, `remove_old_demos` | account lifecycle |

`auth.py` holds the rules around it: `hash_password` / `check_password` (scrypt),
`email_problem`, `password_problem`, `name_problem`, the wrong-password limit, and the Google
OAuth helpers (`google_start(base, state, calendar_only, consent)`, `google_profile(code, base)`,
`calendar_granted(scope)`, `refresh_access(refresh_token)`, `revoke(token)`).

HTTP routes besides the pages: `GET /auth/google` (to Google), `GET /auth/google/callback`
(back from Google, then `/login?code=<one-time code>`), `GET /calendar/<token>.ics`.

## Hobby Assistant

Two paths, chosen by `agents/llm.py::enabled()` (is `OPENAI_API_KEY` set?):

- **Live**: `llm.run_turn(text, context, lang, previous_id, call_tool, on_delta)` streams the
  model's answer through `on_delta` and runs its tool calls through `call_tool(name, args) -> str`.
  The tools (`llm.TOOLS`) are the only way the model can change anything:
  `complete_session(session_id)`, `complete_daily_practice()`, `skip_session(session_id)`,
  `move_session(session_id, date, start)`, `set_reminders(enabled)`, `open_page(page)`,
  `add_session(date, start, minutes, title, detail)`, `remember(note)`, `show_streak()`,
  `sync_calendar()`, `fix_plan_problem(kind)`, `search_hobby_resources(hobby, query)` (the
  checked web search; only links that opened are returned).
  The state checks every call (a move must land in a free slot) and returns a short result text.
- **Offline**: `agents/assistant.py::understand(text, profile, sessions, today, lang)` returns a
  `Reply`: the text to show and one action (`move`, `skip`, `done`, `length`, `reminders` or
  `none`). The Reflex state applies the action.

To use another AI provider, keep `run_turn`'s signature and the tool names; the state and the
screens do not change.

## Daily streak, rules and Google Calendar

- `agents/streak.py::compute(active_days: set[str], today, freezes_per_week) -> StreakInfo`
  (`count`, `days` iso -> done/frozen/missed/pending, `freezes_left`, `longest`, `today_done`,
  `frozen_recently`). A day is active when a session was done or the daily practice was ticked.
- `rules.py::load() -> Rules`, `save(rules) -> Rules` (clamped), `session_points(minutes, rules)`,
  `level(points, rules) -> (level, into, needed)`. Stored in `DATA_DIR/rules.json`.
- `agents/habits.py::follow_through(events, weekday, hour) -> float`, `findings(events)`.
- `agents/calendar.py`: `plan_ics(events, name, live)`, `write_feed(token, ics)`,
  `read_feed(token)`, `subscribe_links(url)`, `fetch_busy(url, start, days) -> {iso: [(start, end)]}`.
- `agents/adjust.py::fit_around_busy(profile, sessions, busy, today, events) -> [Change]`.
- HTTP: `GET /calendar/<token>.ics` serves the live calendar (`text/calendar`), 404 for unknown tokens.
- `agents/google_calendar.py`: `access_token(user_id, refresh_token, http)`,
  `ensure_calendar(http, token, calendar_id, tz) -> (id, made)`, `event_body(session, ...)`,
  `push(http, token, calendar_id, wanted, pushed, since) -> (pushed, changed)`,
  `pull(http, token, calendar_id, sync_token, tz) -> (changes, next_token)`,
  `apply_changes(sessions, changes, pushed, ...) -> (notes, pushed)`, `busy(http, token, start, days, tz)`.
  Raises `Revoked` when the user removed the app's access.
- `agents/guard.py::allowed(text, kind="input" | "output") -> bool` (raises if the model cannot
  be reached; callers treat that as "no").

## Privacy rules the code keeps

- A browser is signed in to one account through a random token in a cookie; the server finds the
  account by the token's hash. Each account sees only its own plan.
- Leaderboards are shared between real accounts. Demo accounts never appear on the
  leaderboard, cannot be added as friends, and are removed after 7 days.
- Friends see each other's sessions for the week only while both keep **Share my week with
  friends** on.
- Deleting an account removes its progress, sessions, friends, invites and live calendar,
  deletes the app's calendar in Google and revokes the Google token.
- The live calendar is only reachable with its random token; "Stop updating" switches to a new
  token so the old address stops working.
- Google access is limited to the app's own calendar and busy times. The user's other
  calendars are never read beyond free/busy, and never written. What the assistant learned is saved with the account and
  can be cleared on Profile.
- `Member` holds only public fields (name, initials, hobby, level, points, streak, city).
- `Profile.show_on_leaderboard = False` removes you from every leaderboard.
