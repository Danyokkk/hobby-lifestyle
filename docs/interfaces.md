# Interfaces

The screens never call the helpers directly. They go through one function and a few
dataclasses, so each part can be changed (or replaced by an AI agent) on its own.

## The entry point

```python
from project5.agents import make_plan

result = make_plan(profile, goal, members, today)
```

| Argument | Type | Meaning |
| --- | --- | --- |
| `profile` | `Profile` | free slots, fitness, preferred session length, skills |
| `goal` | `Goal` | hobby, target text, level, start Monday, deadline |
| `members` | `list[Member]` | public profiles the Connector may suggest |
| `today` | `datetime.date` | used to check the deadline |

It returns a `PlanResult`:

| Field | Type | Meaning |
| --- | --- | --- |
| `ok` | `bool` | `True` when a plan was made |
| `plan` | `Plan \| None` | weeks, milestones, sessions, resources |
| `steps` | `list[AgentStep]` | one line per helper, shown on the New goal screen |
| `error` | `str` | a sentence the user can read when `ok` is `False` |

All types live in [`project5/models.py`](../project5/models.py).

## The three helpers

| Helper | File | Input | Output |
| --- | --- | --- | --- |
| Researcher | `agents/researcher.py` | `Goal` | `Research` (resources, learning stages, session types) |
| Planner | `agents/planner.py` | `Profile`, `Goal`, `Research` | `Plan` |
| Connector | `agents/connector.py` | hobby, level, `list[Member]` | `list[Member]` |

### Swapping in a real AI agent

1. Keep the function name and its input and output types.
2. Inside, call the model, then turn its answer into the same dataclasses.
3. Keep the Planner's rule that a session must sit inside a free slot: check it in code
   (`tests/test_planner.py::test_sessions_sit_inside_free_slots` shows how) and send
   violations back to the model instead of trusting it.
4. Run `pytest`. The screens need no change.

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
