"""AvatarState: the "Choose an avatar" sheet: upload a photo, or pick and shuffle generated avatars."""

from __future__ import annotations

import asyncio
import logging

import reflex as rx

from project5 import avatars, store
from project5.state.app import AppState

log = logging.getLogger(__name__)

CHOICES = 33  # the picker's grid: rows of 5, 7, 9, 7 and 5
CENTER = CHOICES // 2


class AvatarState(AppState):
    avatar_open: bool = False
    avatar_choices: list[str] = []  # addresses of generated avatars
    avatar_pick: str = ""
    avatar_error: str = ""
    avatar_busy: bool = False

    def _fresh(self) -> None:
        """A new set of avatars, the picked one in the middle."""
        current = self.profile.avatar_url if avatars.spec_of(self.profile.avatar_url) else ""
        specs = avatars.random_specs(CHOICES)
        if current:
            specs[CENTER] = avatars.spec_of(current)
        self.avatar_choices = [avatars.url(s) for s in dict.fromkeys(specs)]
        while len(self.avatar_choices) < CHOICES:  # (a repeat of the current one is dropped above)
            self.avatar_choices.append(avatars.url(avatars.random_specs(1)[0]))
        self.avatar_pick = current or self.avatar_choices[CENTER]

    @rx.event
    def open_avatar_picker(self):
        self.avatar_error = ""
        self._fresh()
        self.account_open = False
        self.avatar_open = True

    @rx.event
    def close_avatar_picker(self):
        self.avatar_open = False

    @rx.event
    def shuffle_avatars(self):
        specs = avatars.random_specs(CHOICES)
        self.avatar_choices = [avatars.url(s) for s in specs]
        self.avatar_pick = self.avatar_choices[CENTER]

    @rx.event
    def pick_avatar(self, address: str):
        if avatars.spec_of(address):
            self.avatar_pick = address

    @rx.event
    def save_avatar(self):
        if avatars.spec_of(self.avatar_pick):
            self.profile.avatar_url = self.avatar_pick
            self._save()
        self.avatar_open = False
        return rx.toast.success(self._t("Avatar saved."))

    @rx.event
    def clear_avatar(self):
        """Back to the initials on a colour."""
        self.profile.avatar_url = ""
        self._save()
        self.avatar_open = False

    @rx.event
    async def upload_avatar(self, files: list[rx.UploadFile]):
        """The picked photo: cropped square, shrunk and kept."""
        if not files or not self._user_id:
            return
        self.avatar_busy, self.avatar_error = True, ""
        yield
        try:
            data = await files[0].read()
            jpeg = await asyncio.to_thread(avatars.process_photo, data)
            address = store.save_avatar_photo(self._user_id, jpeg)
        except ValueError:
            self.avatar_busy = False
            self.avatar_error = self._t("That file is not a picture we can use. Try a JPG or PNG under 8 MB.")
            return
        except Exception as error:  # a database hiccup must not leave the sheet stuck
            log.warning("Avatar upload failed: %r", error)
            self.avatar_busy = False
            self.avatar_error = self._t("Something went wrong while saving the photo. Please try again.")
            return
        self.profile.avatar_url = address
        self._save()
        self.avatar_busy = False
        self.avatar_open = False
        yield rx.toast.success(self._t("Photo saved."))
