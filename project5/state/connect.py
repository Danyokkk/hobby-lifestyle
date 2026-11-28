"""ConnectState: people who share your hobbies, friends, invites and the
week you share with friends.

Only public fields are used to suggest people (name, hobbies, level,
points). Friends see each other's practice times and titles, never details
or free time, and each person can turn that off (Profile.share_calendar).
"""

from __future__ import annotations

import dataclasses
import datetime as dt
import json
import os

import reflex as rx

from project5 import store
from project5.agents.planner import monday_of, to_minutes
from project5.i18n import DAYS_SHORT, MONTHS_SHORT, tr
from project5.models import LEVELS, Member
from project5.state.app import AppState, end_time, frontend_url, parse_day

SAMPLE_IDS = {f"u{n}" for n in range(1, 13)}  # seed.members(): shown as examples, cannot be added


@dataclasses.dataclass
class PersonView:
    id: str
    name: str
    initials: str
    avatar: str
    color: str
    level: str
    city: str
    streak: int
    points: int
    shared: list[str]  # hobbies you both do (translated)
    others: list[str]  # their other hobbies
    status: str  # "" | "pending" (you asked) | "incoming" (they asked) | "friend" | "sample"


@dataclasses.dataclass
class SharedItem:
    who: str
    initials: str
    avatar: str
    color: str
    mine: bool
    start: str
    end: str
    title: str
    hobby: str
    together: bool  # overlaps a session of someone else that day


@dataclasses.dataclass
class SharedDay:
    iso: str
    label: str
    is_today: bool
    rows: list[SharedItem]


def match_score(mine: list[str], level: str, member: Member) -> tuple[int, int, int]:
    """More shared hobbies first, then the closest level, then the most active."""
    shared = len(set(mine) & set(member.hobbies or [member.hobby]))
    mine_level = LEVELS.index(level) if level in LEVELS else 0
    theirs = LEVELS.index(member.level) if member.level in LEVELS else 0
    return (-shared, abs(mine_level - theirs), -member.points)


class ConnectState(AppState):
    friend_status: dict[str, str] = {}  # other user id -> "pending" | "incoming" | "friend"
    friend_rows: list[Member] = []  # public rows of friends and of people with a request either way
    shared_raw: list[dict] = []  # friends' sessions this week: {"who", "id", "date", "start", "minutes", ...}
    invite_url: str = ""

    def _my_hobbies(self) -> list[str]:
        return list(dict.fromkeys([self.goal.hobby, *self.profile.hobbies]))

    @rx.event
    def start_page(self):
        self._load_friends()

    def _load_friends(self):
        if not self._user_id:
            return
        rows = store.friend_rows(self._user_id)
        self.friend_status = {r["other"]: "friend" if r["status"] == "accepted" else
                              "incoming" if r["incoming"] else "pending" for r in rows}
        people = store.users_by_ids(list(self.friend_status))
        self.friend_rows = [m for m in (store.board_row_of(u.id) or Member(u.id, u.name, u.name[:2].upper(), "", "",
                                                                             0, 0, "") for u in people) if m]
        self._load_shared(people)

    def _load_shared(self, people: list[store.User]):
        """This week's sessions of friends who share their practice calendar."""
        week = monday_of(parse_day(self.today_iso))
        first, last = week.isoformat(), (week + dt.timedelta(days=6)).isoformat()
        out = []
        for user in people:
            if self.friend_status.get(user.id) != "friend":
                continue
            profile, goal = user.data.get("profile", {}), user.data.get("goal", {})
            if not profile.get("share_calendar", True):
                continue
            row = store.board_row_of(user.id)
            for s in user.data.get("sessions", []):
                if s.get("status") == "skipped" or not first <= s.get("date", "") <= last:
                    continue
                out.append({"who": user.name, "id": user.id, "date": s["date"], "start": s["start"],
                            "minutes": int(s.get("minutes", 30)), "title": s.get("title", ""),
                            "hobby": goal.get("hobby", ""), "avatar": row.avatar if row else "",
                            "color": row.color if row else ""})
        self.shared_raw = out

    def _view(self, m: Member, status: str) -> PersonView:
        mine = self._my_hobbies()
        theirs = m.hobbies or [m.hobby]
        return PersonView(m.id, m.name, m.initials or m.name[:2].upper(), m.avatar, m.color or "ocean",
                          self._t(m.level), m.city, m.streak, m.points,
                          [self._t(h) for h in theirs if h in mine], [self._t(h) for h in theirs if h not in mine],
                          status)

    @rx.var
    def matches(self) -> list[PersonView]:
        """People who share at least one hobby, best match first (not friends yet)."""
        mine = self._my_hobbies()
        known = set(self.friend_status)
        found = [m for m in self.members if m.id != self._user_id and m.id not in known and m.show_on_leaderboard
                 and set(mine) & set(m.hobbies or [m.hobby])]
        found.sort(key=lambda m: (m.id in SAMPLE_IDS, *match_score(mine, self.goal.level, m)))
        return [self._view(m, "sample" if m.id in SAMPLE_IDS else "") for m in found[:12]]

    @rx.var
    def friends(self) -> list[PersonView]:
        return [self._view(m, "friend") for m in self.friend_rows if self.friend_status.get(m.id) == "friend"]

    @rx.var
    def requests(self) -> list[PersonView]:
        """Requests to you first, then the ones you sent."""
        rows = [self._view(m, self.friend_status.get(m.id, "")) for m in self.friend_rows
                if self.friend_status.get(m.id) in ("incoming", "pending")]
        return sorted(rows, key=lambda p: p.status != "incoming")

    @rx.var
    def shared_week(self) -> list[SharedDay]:
        """Your sessions and your friends', day by day this week; overlaps are marked."""
        today = parse_day(self.today_iso)
        week = monday_of(today)
        mine = [{"who": self._t("You"), "id": self._user_id, "date": s.date, "start": s.start, "minutes": s.minutes,
                 "title": s.title, "hobby": self.goal.hobby, "avatar": self.profile.avatar_url,
                 "color": self.profile.avatar_color} for s in self.sessions if s.status != "skipped"]
        days = []
        for offset in range(7):
            day = week + dt.timedelta(days=offset)
            iso = day.isoformat()
            entries = sorted([e for e in [*mine, *self.shared_raw] if e["date"] == iso], key=lambda e: e["start"])

            def overlaps(e, entries=entries):
                a = to_minutes(e["start"])
                return any(o["id"] != e["id"] and to_minutes(o["start"]) < a + e["minutes"]
                           and a < to_minutes(o["start"]) + o["minutes"] for o in entries)

            items = [SharedItem(e["who"], e["who"][:2].upper(), e["avatar"], e["color"] or "ocean",
                                e["id"] == self._user_id, e["start"], end_time(e["start"], e["minutes"]),
                                tr(e["title"], self.lang), self._t(e["hobby"]), overlaps(e)) for e in entries]
            label = f"{DAYS_SHORT[self.lang][day.weekday()]} {day.day} {MONTHS_SHORT[self.lang][day.month - 1]}"
            days.append(SharedDay(iso, label, day == today, items))
        return days

    @rx.var
    def has_friends(self) -> bool:
        return any(v == "friend" for v in self.friend_status.values())

    @rx.var
    def friends_sharing(self) -> int:
        return len({e["id"] for e in self.shared_raw})

    # ---------- actions ----------

    @rx.event
    def add_friend(self, member_id: str):
        if self.is_demo:
            return rx.toast(self._t("Keep your progress first (Account), then add friends."))
        status = store.request_friend(self._user_id, member_id)
        self._load_friends()
        name = next((m.name for m in self.friend_rows if m.id == member_id), "")
        if status == "accepted":
            return rx.toast.success(self._t("You and {name} are friends now.").format(name=name))
        if status == "pending":
            return rx.toast.success(self._t("Request sent to {name}.").format(name=name))
        return rx.toast.error(self._t("That person cannot be added."))

    @rx.event
    def accept(self, member_id: str):
        store.accept_friend(self._user_id, member_id)
        self._load_friends()
        name = next((m.name for m in self.friend_rows if m.id == member_id), "")
        return rx.toast.success(self._t("You and {name} are friends now.").format(name=name))

    @rx.event
    def remove(self, member_id: str):
        store.remove_friend(self._user_id, member_id)
        self._load_friends()

    def _invite_url(self) -> str:
        if not self.invite_url:
            base = os.getenv("PUBLIC_URL", "").strip().rstrip("/") or self.origin or frontend_url()
            self.invite_url = f"{base}/connect?invite={store.invite_code(self._user_id)}"
        return self.invite_url

    @rx.event
    def share_invite(self):
        """The phone's share sheet when there is one, else copy the link."""
        if self.is_demo:
            return rx.toast(self._t("Keep your progress first (Account), then invite friends."))
        url = self._invite_url()
        text = self._t("Practise with me on Hobby Lifestyle")
        text, url = json.dumps(text), json.dumps(url)
        return rx.call_script(
            f"navigator.share ? navigator.share({{title: 'Hobby Lifestyle', text: {text}, url: {url}}})"
            f".then(() => 'shared', () => 'cancelled') : navigator.clipboard.writeText({url}).then(() => 'copied')",
            callback=ConnectState.invite_done,
        )

    @rx.event
    def invite_done(self, result: str):
        if result == "copied":
            return rx.toast.success(self._t("Invite link copied. Send it to a friend."))
        return None

