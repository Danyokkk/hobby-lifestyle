"""Small building blocks used on every screen.

Each function returns plain HTML elements (rx.el.*) with a class from
assets/styles.css, so the look lives in one stylesheet and the Python
stays about structure and behaviour.
"""

from __future__ import annotations

import reflex as rx
from reflex_components_core.react_router.dom import ReactRouterLink

from project5.components.icons import icon
from project5.i18n import RU


def t(text: str):
    """Screen text in the user's language. Returns a Var that follows the
    language switch, or the plain text when there is nothing to translate."""
    if text not in RU:
        return text
    from project5.state.app import AppState  # here, to avoid an import loop

    return AppState.texts[text]


def link(href: str, *children, **props):
    """In-app link: switches screens without reloading the page."""
    return ReactRouterLink.create(*children, to=href, **props)


def button(label, *, icon_name: str = "", variant: str = "", size: str = "", **props):
    """variant: '' | 'primary' | 'ghost' | 'danger'; size: '' | 'sm' | 'block'."""
    classes = ["btn"]
    if variant:
        classes.append(f"btn-{variant}")
    if size:
        classes.append(f"btn-{size}")
    children = [icon(icon_name, 18)] if icon_name else []
    props.setdefault("type", "button")
    return rx.el.button(*children, label, class_name=" ".join(classes), **props)


def icon_button(name: str, label: str, *, plain: bool = False, **props):
    """A round button with only an icon; `label` is read by screen readers."""
    props.setdefault("type", "button")
    return rx.el.button(
        icon(name, 20),
        class_name="icon-btn plain" if plain else "icon-btn",
        custom_attrs={"aria-label": label, "title": label},
        **props,
    )


def chip(label, pressed, **props):
    return rx.el.button(label, class_name="chip", type="button", custom_attrs={"aria-pressed": pressed}, **props)


def tag(*children, extra: str = "", **props):
    return rx.el.span(*children, class_name=f"tag {extra}".strip(), **props)


def section(title: str, *children, action=None, **props):
    head = [rx.el.h2(title)]
    if action is not None:
        head.append(action)
    return rx.el.section(
        rx.el.div(*head, class_name="section-head"),
        *children,
        class_name="stack",
        **props,
    )


def error_text(message):
    """Shows a red message with an icon, only when `message` is not empty."""
    return rx.cond(
        message != "",
        rx.el.p(icon("WarningCircle", 16), rx.el.span(message), class_name="error", role="alert"),
    )


def field(label, control, *, error=None, hint=None, html_for: str = ""):
    children = [rx.el.label(label, class_name="label", html_for=html_for), control]
    if hint is not None:
        children.append(rx.el.p(hint, class_name="tiny muted"))
    if error is not None:
        children.append(error_text(error))
    return rx.el.div(*children, class_name="field")


def select(options, value, on_change, **props):
    """Native <select>: the phone's own picker, with our caret on top.

    `options` is a list of strings or (value, label) pairs."""
    items = []
    for option in options:
        val, text = option if isinstance(option, tuple) else (option, option)
        items.append(rx.el.option(text, value=str(val)))
    return rx.el.div(
        rx.el.select(*items, value=value, on_change=on_change, class_name="input", **props),
        icon("CaretDown", 16),
        class_name="select-wrap",
    )


def switch(checked, on_change, label):
    """Accessible on/off switch. `on_change` gets the new value."""
    return rx.el.button(
        class_name="switch",
        type="button",
        role="switch",
        on_click=on_change(~checked),
        custom_attrs={"aria-checked": checked, "aria-label": label},
    )


def segmented(options: list[tuple[str, str]], current, on_select, label: str):
    return rx.el.div(
        *[
            rx.el.button(
                text,
                type="button",
                on_click=on_select(value),
                custom_attrs={"aria-pressed": current == value},
            )
            for value, text in options
        ],
        class_name="segmented",
        role="group",
        custom_attrs={"aria-label": label},
    )


def flag(country: str) -> rx.Component:
    """A small flag drawn in SVG (emoji flags do not show on Windows)."""
    svg = rx.el.svg
    if country == "ru":
        shapes = [svg.rect(width="24", height="6", y="0", fill="#fff"),
                  svg.rect(width="24", height="6", y="6", fill="#0039a6"),
                  svg.rect(width="24", height="6", y="12", fill="#d52b1e")]
    else:  # the United Kingdom
        shapes = [svg.rect(width="24", height="18", fill="#012169"),
                  svg.path(d="M0 0L24 18M24 0L0 18", stroke="#fff", stroke_width="3.6"),
                  svg.path(d="M0 0L24 18M24 0L0 18", stroke="#c8102e", stroke_width="1.4"),
                  svg.path(d="M12 0V18M0 9H24", stroke="#fff", stroke_width="6"),
                  svg.path(d="M12 0V18M0 9H24", stroke="#c8102e", stroke_width="3.4")]
    return rx.el.span(
        svg(*shapes, view_box="0 0 24 18", width=20, height=15, preserve_aspect_ratio="none",
            custom_attrs={"aria-hidden": "true", "focusable": "false"}),
        class_name="flag",
    )


def language_switch():
    """English / Русский with their flags."""
    from project5.i18n import LANGS
    from project5.state.app import AppState

    return segmented([(code, rx.el.span(flag(code), name, class_name="lang-option")) for code, name in LANGS],
                     AppState.lang, AppState.set_lang, "Language")


def progress(percent, label: str):
    return rx.el.div(
        rx.el.div(style={"width": f"{percent}%"}),
        class_name="progress",
        role="progressbar",
        custom_attrs={
            "aria-valuenow": percent,
            "aria-valuemin": "0",
            "aria-valuemax": "100",
            "aria-label": label,
        },
    )


def metric(label: str, value, sub=None):
    children = [rx.el.span(label, class_name="small secondary"), rx.el.span(value, class_name="metric-value")]
    if sub is not None:
        children.append(rx.el.span(sub, class_name="tiny muted"))
    return rx.el.div(*children, class_name="metric")


def empty_state(icon_name: str, title: str, text: str, action=None):
    children = [icon(icon_name, 32), rx.el.h3(title), rx.el.p(text, class_name="small")]
    if action is not None:
        children.append(rx.el.div(action, style={"margin-top": "8px"}))
    return rx.el.div(*children, class_name="empty")


def avatar(initials, me=False, photo="", color="", size: str = ""):
    """A round avatar: the Google photo when there is one, else initials on a colour.

    `me`, `photo` and `color` may be plain values or state Vars."""
    sized = f" avatar-{size}" if size else ""
    me_class = rx.cond(me, " me", "") if isinstance(me, rx.Var) else (" me" if me else "")
    color_class = rx.cond(color != "", f" c-{color}", "") if isinstance(color, rx.Var) else \
        (f" c-{color}" if color else "")
    initials_view = rx.el.span(initials, class_name=f"avatar{sized}{me_class}{color_class}",
                               custom_attrs={"aria-hidden": "true"})
    if isinstance(photo, rx.Var):
        return rx.cond(photo != "", rx.el.img(src=photo, alt="", class_name=f"avatar photo{sized}",
                                              referrer_policy="no-referrer", loading="lazy"), initials_view)
    if photo:
        return rx.el.img(src=photo, alt="", class_name=f"avatar photo{sized}", referrer_policy="no-referrer")
    return initials_view


def sheet(is_open, on_close, title, *children, label: str = ""):
    """A bottom sheet on phones, a centred panel on wider screens.

    Tapping the dim background or the close button calls `on_close`."""
    return rx.cond(
        is_open,
        rx.fragment(
            rx.el.div(class_name="overlay", on_click=on_close),
            rx.el.div(
                rx.el.div(class_name="grabber"),
                rx.el.div(
                    rx.el.h2(title),
                    icon_button("X", t("Close"), plain=True, on_click=on_close),
                    class_name="between",
                ),
                *children,
                class_name="sheet",
                role="dialog",
                custom_attrs={"aria-modal": "true", "aria-label": label or "Panel"},
            ),
        ),
    )


# ---------- skeletons ----------

def skel(width: str = "100%", height: str = "16px", radius: str = "8px"):
    return rx.el.div(class_name="skel", style={"width": width, "height": height, "border-radius": radius})


def skeleton_page():
    """Same shapes as a real page: header, a card, a list, so nothing jumps
    when the data arrives."""
    row = rx.el.div(
        skel("28px", "28px", "50%"),
        rx.el.div(skel("60%", "16px"), skel("40%", "12px"), class_name="stack grow", style={"gap": "8px"}),
        class_name="list-row",
    )
    return rx.el.div(
        rx.el.div(skel("120px", "12px"), skel("220px", "30px"), class_name="stack", style={"gap": "10px"}),
        skel("100%", "72px", "999px"),
        rx.el.div(
            skel("40%", "14px"),
            skel("100%", "8px", "999px"),
            class_name="card stack",
        ),
        rx.el.div(row, row, row, class_name="list"),
        rx.el.div(*[rx.el.div(skel("50%", "12px"), skel("40%", "24px"), class_name="metric") for _ in range(4)],
                  class_name="metrics"),
        class_name="stack-lg",
        custom_attrs={"aria-busy": "true", "aria-label": "Loading"},
    )
