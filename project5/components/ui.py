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


def avatar(initials, me=False):
    return rx.el.span(initials, class_name=rx.cond(me, "avatar me", "avatar"))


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
