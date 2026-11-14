"""Tests for the 'talk to your planner' parser."""

import datetime as dt

from project5 import seed
from project5.agents.assistant import understand

TODAY = dt.date(2026, 11, 14)  # Saturday; the seeded plan has a session today


def ask(text):
    return understand(text, seed.profile(), seed.plan(TODAY).sessions, TODAY)


def test_move_tonight_to_tomorrow():
    reply = ask("Move tonight's session to tomorrow")
    assert reply.action == "move"
    assert reply.date == "2026-11-15"


def test_skip_and_done():
    assert ask("skip today").action == "skip"
    assert ask("I finished today's session").action == "done"


def test_change_length_and_bounds():
    assert ask("make sessions 30 minutes").minutes == 30
    assert ask("make sessions 300 minutes").action == "none"


def test_reminders_off():
    reply = ask("turn reminders off")
    assert reply.action == "reminders" and reply.enabled is False


def test_question_does_not_change_anything():
    assert ask("what's next?").action == "none"


def test_unknown_request_explains_options():
    reply = ask("bake a cake")
    assert reply.action == "none" and "move" in reply.text


def test_tonight_with_nothing_left_today_changes_nothing():
    friday = dt.date(2026, 11, 13)  # the seeded plan has no Friday sessions
    reply = understand("skip tonight's session", seed.profile(), seed.plan(friday).sessions, friday)
    assert reply.action == "none" and reply.text.startswith("Nothing left today")


def ask_ru(text):
    return understand(text, seed.profile(), seed.plan(TODAY).sessions, TODAY, "ru")


def test_russian_requests():
    assert ask_ru("Сделай занятия по 30 минут").action == "length"
    assert ask_ru("Пропусти сегодня").action in ("skip", "none")
    move = ask_ru("Перенеси занятие на завтра")
    assert move.action == "move" and move.text.startswith("Перенесено")
    assert ask_ru("Выключи напоминания").enabled is False
    assert ask_ru("Что дальше?").text.startswith("Дальше:")
    assert ask_ru("Привет").text.startswith("Я могу")
