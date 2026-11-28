"""The "Choose an avatar" sheet, and the avatar button that opens it."""

from __future__ import annotations

import math

import reflex as rx

from project5.components.icons import icon
from project5.components.ui import avatar, button, error_text, sheet, t
from project5.state import AppState, AvatarState

ROWS = (5, 7, 9, 7, 5)  # 33 avatars, fanned out around the middle one
UPLOAD_ID = "avatar-upload"


def avatar_button(size: str = "xl"):
    """The user's avatar as a button: tapping it opens the picker."""
    return rx.el.button(
        avatar(AppState.initials, me=True, photo=AppState.profile.avatar_url, color=AppState.profile.avatar_color,
               size=size),
        rx.el.span(icon("Camera", 14, "fill"), class_name="avatar-edit-badge"),
        type="button",
        class_name="avatar-edit",
        on_click=AvatarState.open_avatar_picker,
        custom_attrs={"aria-label": t("Change avatar"), "aria-haspopup": "dialog"},
    )


def _grid():
    middle = len(ROWS) // 2
    rows, index = [], 0
    for r, count in enumerate(ROWS):
        cells = []
        for c in range(count):
            distance = math.hypot(c - (count - 1) / 2, r - middle)
            # Sizes are shares of the grid's width (cqw), so nine across always fit, whatever the screen.
            size = max(7.0, 15.5 - 2.7 * distance)
            address = AvatarState.avatar_choices[index]
            cells.append(rx.el.button(
                rx.el.img(src=address, alt="", draggable=False),
                type="button",
                class_name=rx.cond(AvatarState.avatar_pick == address, "av-opt on", "av-opt"),
                style={"width": f"{size:.1f}cqw", "height": f"{size:.1f}cqw", "maxWidth": "78px", "maxHeight": "78px"},
                on_click=AvatarState.pick_avatar(address),
                custom_attrs={"aria-label": t("Avatar"), "aria-pressed": AvatarState.avatar_pick == address},
            ))
            index += 1
        rows.append(rx.el.div(*cells, class_name="av-row"))
    return rx.el.div(*rows, class_name="av-grid", role="group", custom_attrs={"aria-label": t("Avatars")})


def avatar_sheet():
    return sheet(
        AvatarState.avatar_open,
        AvatarState.close_avatar_picker,
        t("Choose an avatar"),
        rx.el.div(
            rx.el.p(t("Upload your own photo, or use one of these instead."), class_name="small secondary"),
            rx.upload(
                rx.el.span(rx.cond(AvatarState.avatar_busy, icon("CircleNotch", 18, class_name="spin"),
                                   icon("UploadSimple", 18)),
                           rx.cond(AvatarState.avatar_busy, t("Saving..."), t("Upload a photo")),
                           class_name="btn btn-block"),
                id=UPLOAD_ID,
                accept={"image/*": [".jpg", ".jpeg", ".png", ".webp", ".gif"]},
                max_files=1,
                multiple=False,
                max_size=8_000_000,
                disabled=AvatarState.avatar_busy,
                on_drop=AvatarState.upload_avatar(rx.upload_files(upload_id=UPLOAD_ID)),
                class_name="av-upload",
            ),
            error_text(AvatarState.avatar_error),
            _grid(),
            rx.el.div(
                rx.el.div(
                    rx.el.button(icon("Shuffle", 18), t("Shuffle"), type="button", class_name="btn btn-ghost",
                                 on_click=AvatarState.shuffle_avatars),
                    rx.cond(
                        AppState.profile.avatar_url != "",
                        rx.el.button(t("Use initials"), type="button", class_name="btn btn-ghost",
                                     on_click=AvatarState.clear_avatar),
                    ),
                    class_name="row wrap", style={"gap": "4px"},
                ),
                rx.el.div(
                    button(t("Cancel"), on_click=AvatarState.close_avatar_picker),
                    button(t("Save"), variant="primary", on_click=AvatarState.save_avatar),
                    class_name="row",
                ),
                class_name="between av-actions",
            ),
            class_name="stack-lg",
        ),
        label="Choose an avatar",
    )
