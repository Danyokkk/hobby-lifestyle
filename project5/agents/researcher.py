"""Researcher: finds guides, drills and a learning path for a hobby.

Today it reads from a small curated catalog in this file, so the app works
offline and gives the same answer every time. A real AI agent that searches
the web can replace it later: it only has to return a `Research` object.
"""

from __future__ import annotations

import dataclasses

from project5.models import LEVELS, Goal, Resource


@dataclasses.dataclass
class Research:
    """Everything the Planner needs to know about a hobby."""

    resources: list[Resource]
    # Learning path from first steps to the goal: (milestone title, detail).
    stages: list[tuple[str, str]]
    # Session types the Planner rotates through: (title, detail template).
    # The detail may use {milestone} and {tempo}.
    tasks: list[tuple[str, str]]


CATALOG: dict[str, Research] = {
    "Guitar": Research(
        resources=[
            Resource("Beginner course, grade 1", "Video", "JustinGuitar"),
            Resource("One-minute chord changes", "Drill", "JustinGuitar"),
            Resource("Chord sheets with strumming patterns", "Article", "Ultimate Guitar"),
            Resource("Metronome and tuner", "App", "Soundbrenner"),
        ],
        stages=[
            ("Open chords and clean strumming", "G, C, D and Em ringing clearly, down-strums only."),
            ("Song 1 with four chord changes", "Change chords on the beat without stopping."),
            ("Song 2 and faster changes", "One-minute changes drill every session."),
            ("Strumming pattern D-D-U-U-D-U", "Keep the hand moving, even on missed strings."),
            ("Songs 3 and 4 at full tempo", "Play along with the recording."),
            ("F chord and song 5", "Small barre first, then the full shape."),
            ("Run-throughs without stopping", "Mistakes are fine, stopping is not."),
            ("Play all songs start to finish", "Record a full set and listen back."),
        ],
        tasks=[
            ("Chord changes", "Two-minute changes on the hardest pair, then {milestone}."),
            ("Song practice", "Section by section: {milestone}."),
            ("Strumming with metronome", "Metronome at {tempo} bpm, then 10 bpm faster."),
            ("Play-through", "One recorded take. Note the two roughest spots."),
        ],
    ),
    "Running": Research(
        resources=[
            Resource("Couch to 5K plan", "Article", "NHS"),
            Resource("Easy-pace heart rate guide", "Article", "Runner's World"),
            Resource("Ten-minute mobility routine", "Video", "Yoga with Adriene"),
            Resource("Interval timer", "App", "Strava"),
        ],
        stages=[
            ("Run 1 min, walk 90 s", "Six rounds at a pace you can talk at."),
            ("Run 3 min, walk 90 s", "Keep it easy, the walking is part of it."),
            ("Run 5 min, walk 2 min", "Three rounds, steady breathing."),
            ("Run 8 min twice", "One walk break in the middle."),
            ("Run 20 minutes", "No walk breaks, slow is fine."),
            ("Run 25 minutes", "Add strides at the end."),
            ("Run 4 km", "Hold an even pace."),
            ("Run 5 km without stopping", "Start slower than you think."),
        ],
        tasks=[
            ("Easy run", "{milestone}"),
            ("Intervals", "Warm up 5 min, then {milestone}"),
            ("Mobility and strength", "Hips, calves and a short plank series."),
            ("Long easy run", "Slightly longer than last week: {milestone}"),
        ],
    ),
    "Drawing": Research(
        resources=[
            Resource("Lesson 1: lines, ellipses, boxes", "Article", "Drawabox"),
            Resource("Figure drawing fundamentals", "Video", "Proko"),
            Resource("Timed gesture references", "App", "Line of Action"),
            Resource("Drawing the Head and Hands", "Book", "Andrew Loomis"),
        ],
        stages=[
            ("Confident lines and ellipses", "Ghost each line before drawing it."),
            ("Boxes in two-point perspective", "Twenty boxes, check with extended lines."),
            ("Light and shadow on simple forms", "Sphere, cylinder, cube with one light."),
            ("Gesture drawing", "30-second poses, capture the line of action."),
            ("Proportions of the head", "Loomis head from three angles."),
            ("Hands and simple objects", "Break shapes down into boxes first."),
            ("Still life from observation", "Three objects, one light source."),
            ("Finished portfolio piece", "Plan, sketch, render, sign."),
        ],
        tasks=[
            ("Warm-up lines", "Five minutes of lines and ellipses, then {milestone}."),
            ("Study", "{milestone}"),
            ("Observation sketch", "Draw something on your desk, focus on {milestone}."),
            ("Timed gestures", "Twenty 30-second poses, then five 2-minute poses."),
        ],
    ),
    "Chess": Research(
        resources=[
            Resource("Puzzle training by theme", "App", "Lichess"),
            Resource("Opening principles", "Article", "Chess.com"),
            Resource("Logical Chess: Move by Move", "Book", "Irving Chernev"),
            Resource("Endgame practice", "Drill", "Lichess"),
        ],
        stages=[
            ("Opening principles", "Centre, develop, castle: no early queen moves."),
            ("Forks and pins", "Thirty themed puzzles, untimed."),
            ("King and pawn endgames", "Opposition and the square rule."),
            ("Choose one opening as White", "Learn the first six moves and the ideas."),
            ("Discovered attacks and skewers", "Themed puzzles, then mixed."),
            ("Rook endgames", "Lucena and Philidor positions."),
            ("Calculation", "Write down three candidate moves before moving."),
            ("Rated games with review", "Play, then find your biggest mistake."),
        ],
        tasks=[
            ("Tactics puzzles", "Twenty puzzles: {milestone}."),
            ("Opening review", "Replay three model games, then {milestone}."),
            ("Rapid game and review", "One 15+10 game, review it without an engine first."),
            ("Endgame drill", "{milestone}"),
        ],
    ),
}


def research(goal: Goal) -> Research:
    """Return the learning material for the goal's hobby, starting at the
    user's level: higher levels skip the earliest stages."""
    base = CATALOG.get(goal.hobby, CATALOG["Guitar"])
    skip = LEVELS.index(goal.level) if goal.level in LEVELS else 0
    return Research(
        resources=list(base.resources),
        stages=list(base.stages[skip:]),
        tasks=list(base.tasks),
    )
