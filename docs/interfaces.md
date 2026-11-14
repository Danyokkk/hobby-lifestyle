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

## Talk to your planner

`agents/assistant.py::understand(text, profile, sessions, today)` returns a `Reply`:
the text to show and one action (`move`, `skip`, `done`, `length`, `reminders` or `none`).
The Reflex state applies the action. A language model can replace `understand` as long as it
returns the same `Reply`.

## Privacy rules the code keeps

- State is per browser tab; there is no shared store of other users' plans.
- `Member` holds only public fields (name, initials, hobby, level, points, streak, city).
- `Profile.show_on_leaderboard = False` removes you from every leaderboard and from your rank.
