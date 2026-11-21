"""The Hobby Assistant: an OpenAI model with tools that act on your plan.

Settings come from environment variables (a local `.env` file works too):

    OPENAI_API_KEY            required; without it the offline planner answers
    MODEL                     e.g. gpt-6-luna
    OPENAI_REASONING_EFFORT   none | minimal | low | medium | high | xhigh | max
    OPENAI_REASONING_MODE     standard | pro (leave empty if the model has no modes)
    OPENAI_VERBOSITY          low | medium | high
    OPENAI_BASE_URL           optional, for a compatible gateway
    PLANNER_REASONING_EFFORT  optional, effort for drafting plans only
    PLANNER_REASONING_MODE    optional, mode for drafting plans only
    PLANNER_TIME_LIMIT        seconds the AI planner may take in total (default 120)

`run_turn` streams one reply. When the model calls a tool, the app runs it
(through `call_tool`, which changes the user's plan) and sends the result
back, until the model answers in words. Conversation memory lives on the
OpenAI side (previous_response_id), so failed turns are never replayed.
"""

from __future__ import annotations

import json
import os
from collections.abc import Awaitable, Callable

from dotenv import load_dotenv

load_dotenv()

MAX_TOOL_ROUNDS = 5


DEFAULT_BASE_URL = "https://api.openai.com/v1"


def settings() -> dict:
    return {
        "api_key": os.getenv("OPENAI_API_KEY", "").strip(),
        "model": os.getenv("MODEL", "gpt-6-luna").strip(),
        "effort": os.getenv("OPENAI_REASONING_EFFORT", "").strip(),
        "mode": os.getenv("OPENAI_REASONING_MODE", "").strip(),
        "verbosity": os.getenv("OPENAI_VERBOSITY", "").strip(),
        "base_url": os.getenv("OPENAI_BASE_URL", "").strip() or None,
    }


def enabled() -> bool:
    return bool(settings()["api_key"])


def _function(name: str, description: str, properties: dict, required: list[str]) -> dict:
    return {
        "type": "function",
        "name": name,
        "description": description,
        "strict": True,
        "parameters": {
            "type": "object",
            "properties": properties,
            "required": required,
            "additionalProperties": False,
        },
    }


SESSION_ID = {"type": "string", "description": "Session id from the plan in the instructions, e.g. s031."}

TOOLS = [
    _function("complete_session", "Mark a session as done (the user finished it).", {"session_id": SESSION_ID},
              ["session_id"]),
    _function("complete_daily_practice", "Mark today's 10-minute daily practice as done.", {}, []),
    _function("skip_session", "Skip a session the user will not do.", {"session_id": SESSION_ID}, ["session_id"]),
    _function(
        "move_session",
        "Move a session to one of the user's free slots. Only use a date and start time listed as free.",
        {
            "session_id": SESSION_ID,
            "date": {"type": "string", "description": "ISO date, YYYY-MM-DD"},
            "start": {"type": "string", "description": "Start time HH:MM, from the free slots list"},
        },
        ["session_id", "date", "start"],
    ),
    _function("set_reminders", "Turn reminders on or off for all upcoming sessions.",
              {"enabled": {"type": "boolean"}}, ["enabled"]),
    _function(
        "open_page",
        "Open a screen of the app for the user.",
        {"page": {"type": "string", "enum": ["today", "plan", "goal", "community", "scores", "profile", "plans"]}},
        ["page"],
    ),
]

INSTRUCTIONS = """You are the Hobby Assistant inside Hobby Lifestyle, an app that plans hobby practice
around the user's free time. You always help with their hobbies: practical tips for the next session,
small suggestions, honest encouragement when they are tired or behind, and help using the app.

Style: warm, short and concrete, like a good coach. Two to five sentences unless they ask for more.
Use markdown only for short lists. No emojis. {language}

You can change the plan with tools. Use them when the user asks for a change (done, skip, move,
reminders) and then confirm in one sentence what changed. Only move sessions into the free slots
listed below. Never invent sessions, ids or numbers.

How the app works (for questions):
- Today: today's sessions with a Done button, plus a 10-minute daily practice for any day.
- Daily streak (the fire at the top): days in a row with at least one thing done. A day with nothing
  done resets it. Points: 10 per session plus 1 per 5 minutes, 5 for the daily practice, 150 per goal.
- Plan: week and month views, reminders, and Google Calendar (export the plan or add one session).
  Tap a session to move, skip or reschedule it.
- Goal (New goal on Plan): hobby, target, level and deadline; the Researcher, Planner and Connector
  build a plan that only uses free slots.
- Community: chatrooms by hobby and level, people to connect with. Scores: points and leaderboard.
- Profile: free time slots, fitness, skills, session length, language, privacy, replay the quick tour.

The user right now:
{context}"""


def instructions(context: str, lang: str) -> str:
    language = "Answer in Russian." if lang == "ru" else "Answer in the language the user writes in."
    return INSTRUCTIONS.format(language=language, context=context)


def request_options(task: str = "") -> dict:
    """Model settings from the environment; empty values are left out.

    task="planner" lets PLANNER_REASONING_EFFORT / PLANNER_REASONING_MODE
    override the effort and mode for plan drafting only (a full plan at the
    highest settings can take minutes; chat replies stay at the top settings).
    """
    s = settings()
    options: dict = {"model": s["model"]}
    effort, mode = s["effort"], s["mode"]
    if task:
        effort = os.getenv(f"{task.upper()}_REASONING_EFFORT", "").strip() or effort
        mode = os.getenv(f"{task.upper()}_REASONING_MODE", "").strip() or mode
    reasoning = {}
    if effort:
        reasoning["effort"] = effort
    if mode:
        reasoning["mode"] = mode
    if reasoning:
        options["reasoning"] = reasoning
    if s["verbosity"]:
        options["text"] = {"verbosity": s["verbosity"]}
    return options


def client():
    from openai import AsyncOpenAI

    s = settings()
    # An empty OPENAI_BASE_URL= line in .env must mean "the normal OpenAI address":
    # passing None would make the SDK read that empty variable and fail to connect.
    return AsyncOpenAI(api_key=s["api_key"], base_url=s["base_url"] or DEFAULT_BASE_URL, timeout=300)


async def run_turn(
    text: str,
    context: str,
    lang: str,
    previous_id: str,
    call_tool: Callable[[str, dict], Awaitable[str]],
    on_delta: Callable[[str], Awaitable[None]],
    api=None,
) -> str:
    """Stream one assistant turn; returns the new response id to continue from."""
    api = api or client()
    options = request_options()
    payload: list | str = text
    response_id = previous_id or None
    for _ in range(MAX_TOOL_ROUNDS):
        stream = await api.responses.create(
            input=payload,
            instructions=instructions(context, lang),
            tools=TOOLS,
            previous_response_id=response_id,
            stream=True,
            **options,
        )
        final = None
        async for event in stream:
            if event.type == "response.output_text.delta":
                await on_delta(event.delta)
            elif event.type == "response.completed":
                final = event.response
            elif event.type in ("response.failed", "error"):
                message = getattr(getattr(event, "response", None), "error", None) or getattr(event, "message", "")
                raise RuntimeError(str(message) or "The model could not answer.")
        if final is None:
            raise RuntimeError("The answer stopped early.")
        response_id = final.id
        calls = [item for item in final.output if item.type == "function_call"]
        if not calls:
            return response_id
        payload = []
        for call in calls:
            try:
                arguments = json.loads(call.arguments or "{}")
            except json.JSONDecodeError:
                arguments = {}
            result = await call_tool(call.name, arguments)
            payload.append({"type": "function_call_output", "call_id": call.call_id, "output": result})
    return response_id or ""
