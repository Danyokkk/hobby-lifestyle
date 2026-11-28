"""'Add to Home Screen' on phones, with the steps for the phone in hand.

Every variant is rendered once; assets/pwa.js works out the platform (iPhone
Safari, Chrome on iPhone, Android Chrome with its own install prompt, other
Android browsers), sets html[data-install=...] and the CSS shows the matching
steps. It never shows inside the installed app, and "Not now" hides it for
two weeks.
"""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.ui import t


def _step(n: int, *children):
    return rx.el.li(rx.el.span(str(n), class_name="install-n"), rx.el.span(*children), class_name="install-step")


def _key(name: str, label: str):
    """An inline picture of the button to tap, as it looks on the phone."""
    return rx.el.span(icon(name, 18, "bold"), label, class_name="install-key")


def _illustration():
    tiles = [rx.el.span(class_name="install-tile") for _ in range(11)]
    tiles.insert(5, rx.el.span(rx.el.img(src="/icon-192.png", alt=""), class_name="install-tile app"))
    return rx.el.div(rx.el.div(class_name="install-notch"), rx.el.div(*tiles, class_name="install-grid"),
                     class_name="install-phone", custom_attrs={"aria-hidden": "true"})


def install_sheet():
    return rx.el.div(
        rx.el.div(class_name="overlay", custom_attrs={"data-install-close": "1"}),
        rx.el.div(
            rx.el.button(icon("X", 18), type="button", class_name="icon-btn plain install-x",
                         custom_attrs={"data-install-close": "1", "aria-label": t("Close")}),
            _illustration(),
            rx.el.h2(t("Add Hobby Lifestyle to your Home Screen"), id="install-title"),
            rx.el.p(t("It opens full screen like an app, works offline and is one tap away."),
                    class_name="small secondary"),
            # iPhone and iPad, Safari
            rx.el.ol(
                _step(1, t("Tap"), " ", _key("Export", t("Share")), " ", t("in the toolbar")),
                _step(2, t("Choose"), " ", _key("PlusSquare", t("Add to Home Screen"))),
                class_name="install-steps only-ios",
            ),
            rx.el.p(t("On iOS 26 Share is in the ⋯ menu next to the address."), class_name="tiny muted only-ios"),
            # iPhone, Chrome / Edge / Firefox (Share sits in the address bar)
            rx.el.ol(
                _step(1, t("Tap"), " ", _key("Export", t("Share")), " ", t("next to the address")),
                _step(2, t("Choose"), " ", _key("PlusSquare", t("Add to Home Screen"))),
                class_name="install-steps only-ios-other",
            ),
            # Android Chrome / Edge / Samsung with the install prompt
            rx.el.button(icon("DownloadSimple", 18, "bold"), t("Install the app"), type="button",
                         class_name="btn btn-primary btn-block only-android-native",
                         custom_attrs={"data-install-go": "1"}),
            # Android without the prompt (Firefox, older browsers)
            rx.el.ol(
                _step(1, t("Tap"), " ", _key("DotsThreeVertical", t("Menu")), " ", t("at the top right")),
                _step(2, t("Choose"), " ", _key("DeviceMobile", t("Install app")), " ", t("or"), " ",
                      t("Add to Home screen")),
                class_name="install-steps only-android",
            ),
            rx.el.button(t("Not now"), type="button", class_name="text-btn small",
                         custom_attrs={"data-install-close": "1"}),
            class_name="install-card",
            role="dialog",
            custom_attrs={"aria-modal": "true", "aria-labelledby": "install-title"},
        ),
        # The bubble that points at Safari's Share button at the bottom of the screen.
        rx.el.div(t("Tap"), " ", icon("Export", 18, "bold"), class_name="install-pointer only-ios",
                  custom_attrs={"aria-hidden": "true"}),
        class_name="install",
    )
