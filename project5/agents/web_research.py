"""Web research: two helpers find real guides, videos and drills for a goal.

1. The search agent (an OpenAI model with the web_search tool) looks for
   resources that fit the hobby, level and target, and answers in a fixed
   JSON shape: title, link, kind, source and why it helps.
2. The link checker (plain code, no model) keeps only links that are https,
   point at a public host, and answer when opened. Duplicates and extra
   links are dropped, so a made-up or dead link never reaches the plan.

Checked results are kept in the database for two weeks, so the same goal
does not search twice. Without an API key, or when nothing passes the
check, the Researcher uses its built-in list instead.
"""

from __future__ import annotations

import asyncio
import dataclasses
import json
import logging
import os
from urllib.parse import urlparse

import httpx

from project5 import store
from project5.agents import llm
from project5.agents.calendar import public_host
from project5.models import Goal, Resource

log = logging.getLogger(__name__)

KINDS = ["Video", "Article", "Drill", "Book", "App"]
MAX_RESULTS = 5  # links kept for one goal
CACHE_DAYS = 14
CHECK_SECONDS = 8  # per link
DEFAULT_TIME_LIMIT = 90  # seconds for the whole search
USER_AGENT = "HobbyLifestyle-LinkChecker/1.0"

SCHEMA = {
    "type": "object",
    "properties": {
        "resources": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string", "description": "The page or video title, short"},
                    "url": {"type": "string", "description": "The exact https address you found"},
                    "kind": {"type": "string", "enum": KINDS},
                    "source": {"type": "string", "description": "Site or author, e.g. JustinGuitar"},
                    "why": {"type": "string", "description": "One sentence: why it helps with this goal"},
                },
                "required": ["title", "url", "kind", "source", "why"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["resources"],
    "additionalProperties": False,
}


@dataclasses.dataclass
class Found:
    """What the two helpers did; `resources` is empty when the caller must fall back."""

    resources: list[Resource]
    proposed: int = 0  # links the search agent sent
    cached: bool = False
    reason: str = ""  # why nothing was found


def cache_key(goal: Goal, lang: str) -> str:
    return "|".join([goal.hobby, goal.level, " ".join(goal.target.lower().split()), lang])


def _prompt(hobby: str, level: str, target: str, lang: str) -> str:
    language = "Russian" if lang == "ru" else "English"
    return (
        f"Find 6 to 8 of the best free learning resources for a {level.lower() + ' ' if level else ''}"
        f"learner of {hobby.lower()}. What they want: {target}.\n"
        "Mix kinds: at least one video, one article or guide, and one drill or practice tool. "
        "Prefer well-known teachers and sites, and pages that are free to open. "
        f"Write the titles and the 'why' line in {language}; resources may be in any language "
        "but prefer ones in that language when they are as good.\n"
        "Only list pages you actually opened in the search, with their exact address. "
        "No shops, no sign-up walls, no search result pages."
    )


async def search(hobby: str, level: str, target: str, lang: str = "en", api=None) -> list[dict]:
    """The search agent: one request with web search, answered as JSON."""
    api = api or llm.client()
    options = llm.request_options("research")
    response = await api.responses.create(
        input=_prompt(hobby, level, target, lang),
        instructions="You find learning resources on the web for a hobby app. Answer only with the JSON asked for.",
        tools=[{"type": "web_search"}],
        text={**options.pop("text", {}), "format": {"type": "json_schema", "name": "resources", "schema": SCHEMA,
                                                    "strict": True}},
        **options,
    )
    data = json.loads(getattr(response, "output_text", "") or "{}")
    items = data.get("resources") if isinstance(data, dict) else None
    return [item for item in items or [] if isinstance(item, dict)]


def _clean(item: dict) -> dict | None:
    """Shape and length checks before any network request."""
    url = str(item.get("url", "")).strip()
    parts = urlparse(url)
    if parts.scheme != "https" or not parts.hostname or len(url) > 500 or parts.username or parts.password:
        return None
    title = " ".join(str(item.get("title", "")).split())[:90]
    if not title:
        return None
    kind = item.get("kind") if item.get("kind") in KINDS else "Article"
    source = " ".join(str(item.get("source", "")).split())[:40] or parts.hostname.removeprefix("www.")
    why = " ".join(str(item.get("why", "")).split())[:160]
    return {"title": title, "url": url, "kind": kind, "source": source, "why": why}


async def _alive(url: str, http: httpx.AsyncClient) -> bool:
    """True when the link is on a public host and opens (2xx, or a redirect)."""
    if not await asyncio.to_thread(public_host, url):
        return False
    try:
        response = await http.head(url)
        if response.status_code in (403, 405, 501):  # some sites refuse HEAD but serve GET
            async with http.stream("GET", url) as streamed:
                return streamed.status_code < 400
        return response.status_code < 400
    except httpx.HTTPError:
        return False


async def check_links(items: list[dict], http: httpx.AsyncClient | None = None) -> list[Resource]:
    """The link checker: clean, de-duplicate, open each link, keep the first MAX_RESULTS that work."""
    seen: set[str] = set()
    candidates = []
    for item in items:
        cleaned = _clean(item)
        if cleaned is None:
            continue
        key = cleaned["url"].rstrip("/").lower()
        if key in seen:
            continue
        seen.add(key)
        candidates.append(cleaned)

    own = http is None
    # Redirects are not followed: a link must not be able to send the server somewhere private.
    http = http or httpx.AsyncClient(timeout=CHECK_SECONDS, follow_redirects=False,
                                     headers={"User-Agent": USER_AGENT})
    try:
        alive = await asyncio.gather(*[_alive(c["url"], http) for c in candidates])
    finally:
        if own:
            await http.aclose()
    kept = [c for c, ok in zip(candidates, alive, strict=True) if ok][:MAX_RESULTS]
    return [Resource(c["title"], c["kind"], c["source"], url=c["url"], note=c["why"]) for c in kept]


async def find(goal: Goal, lang: str = "en", api=None, http: httpx.AsyncClient | None = None) -> Found:
    """Cached results, or a new search checked link by link."""
    key = cache_key(goal, lang)
    cached = await asyncio.to_thread(store.cached_research, key, CACHE_DAYS)
    if cached and cached.get("resources"):
        return Found(store.resources_from(cached["resources"]), proposed=cached.get("proposed", 0), cached=True)
    if not llm.enabled() and api is None:
        return Found([], reason="no API key")
    limit = float(os.getenv("RESEARCH_TIME_LIMIT", DEFAULT_TIME_LIMIT))
    try:
        items = await asyncio.wait_for(search(goal.hobby, goal.level, goal.target, lang, api), timeout=limit)
    except TimeoutError:
        return Found([], reason="the search took too long")
    except Exception as error:  # network, key, quota, bad JSON: the built-in list takes over
        log.warning("Web research error: %r", error)
        return Found([], reason="the search failed")
    resources = await check_links(items, http)
    if resources:
        await asyncio.to_thread(store.save_research, key, {"resources": store.to_json(resources),
                                                           "proposed": len(items)})
    return Found(resources, proposed=len(items), reason="" if resources else "no link passed the check")


async def search_text(hobby: str, query: str, lang: str = "en", api=None,
                      http: httpx.AsyncClient | None = None) -> str:
    """For the assistant's search tool: checked links as a short markdown list."""
    try:
        items = await asyncio.wait_for(search(hobby, "", query, lang, api), timeout=60)
    except Exception as error:
        log.warning("Web research error: %r", error)
        return "Web search is not available right now."
    resources = (await check_links(items, http))[:3]
    if not resources:
        return "No working links found for that. Try asking in other words."
    return "Checked links (share only these):\n" + "\n".join(
        f"- [{r.title}]({r.url}) ({r.kind}, {r.source}): {r.note}" for r in resources)
