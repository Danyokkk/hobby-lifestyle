"""Phosphor icons, wrapped for Reflex.

Reflex ships Lucide icons; the design asks for one library with a steady
stroke, so we wrap @phosphor-icons/react instead. Every icon is its own React
export (GuitarIcon, BellIcon, ...), so we make one tiny component class per
name, the first time it is used, and reuse it after that.
"""

from __future__ import annotations

import reflex as rx


class PhosphorIcon(rx.Component):
    """Base wrapper: renders <XxxIcon size weight /> from the npm package."""

    library = "@phosphor-icons/react@2.1.10"
    size: rx.Var[int]
    weight: rx.Var[str]  # "regular" | "bold" | "fill" | ...


_classes: dict[str, type[PhosphorIcon]] = {}


def icon(name: str, size: int = 20, weight: str = "regular", **props) -> rx.Component:
    """icon("Guitar") -> <GuitarIcon size={20} weight="regular" aria-hidden />"""
    cls = _classes.get(name)
    if cls is None:
        cls = type(f"Ph{name}", (PhosphorIcon,), {"tag": f"{name}Icon", "__module__": __name__})
        _classes[name] = cls
    # Decorative by default: the button or label next to it carries the meaning.
    # An icon given its own aria-label is announced as an image instead.
    attrs = props.pop("custom_attrs", {})
    if "aria-label" in attrs:
        attrs.setdefault("role", "img")
    else:
        attrs.setdefault("aria-hidden", "true")
    return cls.create(size=size, weight=weight, custom_attrs=attrs, **props)


# Hobby -> icon name, used in static places (the goal form, rooms).
HOBBY_ICONS = {
    "Guitar": "Guitar",
    "Running": "PersonSimpleRun",
    "Drawing": "PaintBrush",
    "Chess": "Horse",
}


def hobby_icon(hobby, size: int = 20) -> rx.Component:
    """Works with a plain string or a state Var (picks with rx.match)."""
    if isinstance(hobby, str):
        return icon(HOBBY_ICONS.get(hobby, "Target"), size)
    return rx.match(
        hobby,
        *[(name, icon(icon_name, size)) for name, icon_name in HOBBY_ICONS.items()],
        icon("Target", size),
    )
