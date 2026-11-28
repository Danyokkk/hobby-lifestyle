"""The streak, Duolingo style: the pill at the top, the pop-up calendar it
opens, and the full-screen "fire up" when today's first thing is done.

The flame is drawn here (three layers that flicker in CSS while lit). It is
grey until something is done today, and icy blue the day after a streak
freeze saved the streak. Styles: the "Flame" part of assets/styles.css."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.ui import button, icon_button, sheet, t
from project5.state import AppState
from project5.state.app import DayCell

WEEK_LETTERS = {"en": ("Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"), "ru": ("Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс")}


# Three tongues of fire, back to front (viewBox 0 0 64 80), and an ember line.
FLAME_PATHS = (
    ("outer", "M32 2C35 15 49 23 52 41C55 59 45 76 32 78C19 76 9 64 11 46C12 36 19 29 22 19C25 26 27 31 30 33C31"
              " 23 30 12 32 2Z"),
    ("mid", "M32 24C36 35 45 42 45 55C45 67 39 75 32 75C25 75 19 68 19 58C19 50 25 45 28 39C30 43 31 46 32 48C34"
            " 40 32 31 32 24Z"),
    ("core", "M32 46C35 53 39 57 39 64C39 70 36 74 32 74C28 74 25 70 25 65C25 59 30 55 32 46Z"),
)


def flame(size: int, extra: str = "", embers: bool = False):
    """The streak flame. Its look follows AppState.flame_state: lit, out (grey) or frozen."""
    parts = [rx.el.svg.path(d=d, class_name=f"flame-{name}") for name, d in FLAME_PATHS]
    children = [rx.el.svg(*parts, view_box="0 0 64 80", width=size, height=round(size * 1.25),
                          custom_attrs={"aria-hidden": "true", "focusable": "false"})]
    if embers:
        children += [rx.el.span(class_name=f"ember e{n}") for n in range(1, 5)]
        children += [rx.el.span(class_name=f"frost f{n}") for n in range(1, 7)]
    return rx.el.span(*children, class_name=f"flame is-{AppState.flame_state} {extra}".strip(),
                      style={"--flame-size": f"{size}px"})


def streak_pill():
    return rx.el.button(
        flame(18, "fire"),
        rx.el.span(AppState.streak, class_name="mono streak-count"),
        rx.el.span(rx.el.span(class_name="countdown", custom_attrs={"data-countdown": "short"}),
                   class_name="risk-only small"),
        rx.el.span(icon("Snowflake", 14, "fill"), AppState.freezes_left, class_name="freeze-mini mono tiny",
                   custom_attrs={"title": t("Streak freezes left this week")}),
        class_name="streak-pill",
        type="button",
        on_click=AppState.open_streak,
        custom_attrs={"aria-label": t("Daily streak: tap to see your streak calendar"),
                      "aria-haspopup": "dialog"},
    )


def day_dot(cell: DayCell, size: int = 16):
    """The circle for one day: check (done), snowflake (frozen), cross (missed)."""
    return rx.match(
        cell.status,
        ("done", icon("Check", size, "bold")),
        ("frozen", icon("Snowflake", size, "fill")),
        ("missed", icon("X", size - 4, "bold")),
        rx.fragment(),
    )


def week_row():
    def cell(c: DayCell, n):
        return rx.el.div(
            rx.el.span(c.label, class_name=rx.cond(c.is_today, "wk-label today", "wk-label")),
            rx.el.span(day_dot(c), class_name="wk-dot is-" + c.status, style={"--i": n}),
            class_name="wk-cell",
        )

    return rx.el.div(rx.foreach(AppState.streak_week, cell), class_name="wk-row")


def countdown_note():
    """Only while today is still open: time left until midnight."""
    return rx.cond(
        AppState.today_done,
        rx.el.p(icon("CheckCircle", 16, "fill"), t("Today counts. Your streak is safe."),
                class_name="streak-msg good"),
        rx.el.p(
            icon("Timer", 16), t("Do one thing before midnight:"), " ",
            rx.el.strong(rx.el.span(class_name="countdown", custom_attrs={"data-countdown": "long"}),
                         class_name="mono"),
            class_name="streak-msg pending",
        ),
    )


def freezes_card():
    return rx.el.div(
        rx.el.div(
            rx.el.div(
                rx.el.p(t("Streak freezes"), style={"font-weight": "600"}),
                rx.el.p(t("A missed day uses one automatically. You get a fresh set every Monday."),
                        class_name="small secondary"),
                class_name="grow",
            ),
            rx.el.div(
                rx.foreach(AppState.freeze_slots, lambda on: rx.el.span(
                    icon("Snowflake", 22, "fill"), class_name=rx.cond(on, "ice on", "ice used"),
                    custom_attrs={"title": rx.cond(on, t("Ready"), t("Used this week"))})),
                class_name="row", style={"gap": "6px"},
            ),
            class_name="row", style={"gap": "12px", "align-items": "center"},
        ),
        class_name="streak-card",
    )


def month_calendar():
    def cell(c: DayCell):
        return rx.cond(
            c.iso == "",
            rx.el.span(class_name="cal-cell empty"),
            rx.el.span(
                rx.cond(c.status == "frozen", icon("Snowflake", 12, "fill"), c.label),
                class_name=rx.cond(c.is_today, "cal-cell today is-" + c.status,
                                   "cal-cell is-" + c.status + " band-" + c.band),
                custom_attrs={"title": c.iso},
            ),
        )

    return rx.el.div(
        rx.el.div(
            icon_button("CaretLeft", t("Previous month"), plain=True, on_click=AppState.shift_streak_month(-1)),
            rx.el.p(AppState.streak_month_title, style={"font-weight": "600"}),
            icon_button("CaretRight", t("Next month"), plain=True, on_click=AppState.shift_streak_month(1),
                        disabled=~AppState.streak_can_go_forward),
            class_name="between",
        ),
        rx.el.div(
            rx.match(AppState.lang,
                     ("ru", rx.fragment(*[rx.el.span(d, class_name="cal-head") for d in WEEK_LETTERS["ru"]])),
                     rx.fragment(*[rx.el.span(d, class_name="cal-head") for d in WEEK_LETTERS["en"]])),
            rx.foreach(AppState.streak_calendar, cell),
            class_name="cal-grid",
        ),
        rx.el.div(
            rx.el.span(rx.el.span(class_name="key is-done"), t("Done")),
            rx.el.span(rx.el.span(class_name="key is-frozen"), t("Frozen")),
            rx.el.span(rx.el.span(class_name="key is-missed"), t("Missed")),
            class_name="row tiny secondary wrap", style={"gap": "14px"},
        ),
        class_name="streak-card stack",
    )


def stats():
    def stat(value, label):
        return rx.el.div(rx.el.p(value, class_name="mono stat-num"), rx.el.p(label, class_name="tiny secondary"),
                         class_name="stat")

    return rx.el.div(
        stat(AppState.longest_streak, t("Longest streak")),
        stat(AppState.streak_month_days, t("Days this month")),
        stat(AppState.streak_month_frozen, t("Frozen this month")),
        class_name="stats",
    )


def streak_sheet():
    return sheet(
        AppState.streak_open,
        AppState.set_streak_open(False),
        t("Daily streak"),
        rx.el.div(
            rx.el.div(
                rx.el.span(class_name="hero-glow"),
                flame(96, "hero-fire", embers=True),
                rx.el.p(AppState.streak, class_name="hero-count mono", custom_attrs={"data-count-up": "1"}),
                rx.el.p(AppState.streak_hero_label, class_name="hero-label"),
                class_name=f"streak-hero is-{AppState.flame_state}",
            ),
            rx.cond(
                AppState.frozen_recently,
                rx.el.div(
                    rx.el.span(icon("Snowflake", 22, "fill"), class_name="freeze-badge"),
                    rx.el.div(
                        rx.el.p(t("A streak freeze saved your streak"), style={"font-weight": "600"}),
                        rx.el.p(AppState.freeze_note, class_name="small secondary"),
                        class_name="grow",
                    ),
                    class_name="freeze-used row",
                ),
            ),
            countdown_note(),
            rx.el.div(week_row(), class_name="streak-card"),
            freezes_card(),
            month_calendar(),
            stats(),
            rx.el.p(t("A day runs from 00:00 to 24:00 your time. One finished session or the daily practice counts."),
                    class_name="tiny muted"),
            class_name="stack streak-sheet",
        ),
        label="Daily streak",
    )


def celebration():
    """Full screen, like Duolingo: the fire lights up and the number rolls over."""
    return rx.cond(
        AppState.celebrate,
        rx.el.div(
            rx.el.div(
                rx.el.div(
                    rx.el.span(class_name="burst"),
                    rx.el.span(*[rx.el.span(class_name=f"spark s{n}") for n in range(1, 9)], class_name="sparks"),
                    rx.el.span(
                        rx.el.svg(*[rx.el.svg.path(d=d, class_name=f"flame-{name}") for name, d in FLAME_PATHS],
                                  view_box="0 0 64 80", width=132, height=165,
                                  custom_attrs={"aria-hidden": "true", "focusable": "false"}),
                        class_name="flame is-lit ignite",
                    ),
                    class_name="ignite-wrap",
                ),
                rx.el.div(
                    rx.el.span(AppState.celebrate_from, class_name="roll-old"),
                    rx.el.span(AppState.streak, class_name="roll-new"),
                    class_name="roll mono",
                ),
                rx.el.p(AppState.streak_hero_label, "!", class_name="hero-label big"),
                rx.el.div(week_row(), class_name="streak-card"),
                rx.el.p(AppState.coach.text, class_name="secondary", style={"text-align": "center"}),
                button(t("Continue"), variant="primary", size="block", on_click=AppState.close_celebration,
                       auto_focus=True),
                class_name="celebrate-card stack",
            ),
            class_name="celebrate",
            role="dialog",
            custom_attrs={"aria-modal": "true", "aria-label": t("Streak extended")},
        ),
    )
