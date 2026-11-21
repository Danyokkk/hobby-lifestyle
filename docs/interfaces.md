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

## Hobby Assistant

Two paths, chosen by `agents/llm.py::enabled()` (is `OPENAI_API_KEY` set?):

- **Live**: `llm.run_turn(text, context, lang, previous_id, call_tool, on_delta)` streams the
  model's answer through `on_delta` and runs its tool calls through `call_tool(name, args) -> str`.
  The tools (`llm.TOOLS`) are the only way the model can change anything:
  `complete_session(session_id)`, `complete_daily_practice()`, `skip_session(session_id)`,
  `move_session(session_id, date, start)`, `set_reminders(enabled)`, `open_page(page)`.
  The state checks every call (a move must land in a free slot) and returns a short result text.
- **Offline**: `agents/assistant.py::understand(text, profile, sessions, today, lang)` returns a
  `Reply`: the text to show and one action (`move`, `skip`, `done`, `length`, `reminders` or
  `none`). The Reflex state applies the action.

To use another AI provider, keep `run_turn`'s signature and the tool names; the state and the
screens do not change.

## Daily streak and Google Calendar

- `agents/streak.py::daily_streak(active_days: set[str], today) -> int`. A day is active when a
  session was done that day or the daily practice was ticked.
- `agents/calendar.py::google_link(title, details, date, start, minutes) -> str` and
  `plan_ics(events, calendar_name) -> str` (events: `id, title, details, date, start, minutes,
  reminder`).

## Privacy rules the code keeps

- State is per browser tab; there is no shared store of other users' plans.
- `Member` holds only public fields (name, initials, hobby, level, points, streak, city).
- `Profile.show_on_leaderboard = False` removes you from every leaderboard and from your rank.
