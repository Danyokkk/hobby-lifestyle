"""Accounts: passwords, sign-in sessions, saved progress, chat, Google sign-in."""

import asyncio
import datetime as dt
import time

import httpx
import pytest

from project5 import auth, seed, store
from project5.models import Member

TODAY = dt.date(2026, 11, 21)


@pytest.fixture(autouse=True)
def no_tries():
    auth._tries.clear()


def test_passwords_are_hashed_and_checked():
    stored = auth.hash_password("guitar2026")
    assert "guitar2026" not in stored and stored.startswith("scrypt$")
    assert auth.check_password("guitar2026", stored)
    assert not auth.check_password("guitar2027", stored)
    assert not auth.check_password("anything", "not-a-hash")
    assert auth.hash_password("guitar2026") != stored  # a new salt every time


def test_sign_up_rules():
    assert auth.email_problem("me@example.org") == ""
    assert auth.email_problem("not an email")
    assert auth.password_problem("short1")
    assert auth.password_problem("onlyletters")
    assert auth.password_problem("12345678")
    assert auth.password_problem("letters123") == ""
    assert auth.name_problem("") and auth.name_problem("x" * 29)


def test_wrong_passwords_are_limited():
    for _ in range(auth.MAX_TRIES):
        assert not auth.too_many_tries("a@b.co")
        auth.wrong_try("a@b.co")
    assert auth.too_many_tries("a@b.co")
    auth.clear_tries("a@b.co")
    assert not auth.too_many_tries("a@b.co")


def test_sessions_sign_in_and_out():
    user = store.create_user("Ann", "ann@example.org", auth.hash_password("letters123"))
    token = store.start_session(user.id)
    assert store.session_user(token).id == user.id
    assert store.session_user("forged") is None and store.session_user("") is None
    with store.connect() as db:  # only a hash of the token is kept
        assert db.execute("SELECT COUNT(*) FROM sessions WHERE token_hash = ?", (token,)).fetchone()[0] == 0
    store.end_session(token)
    assert store.session_user(token) is None


def test_expired_sessions_do_not_count():
    user = store.create_user("Ann", "ann@example.org")
    token = store.start_session(user.id)
    with store.connect() as db:
        db.execute("UPDATE sessions SET expires = ?", (time.time() - 1,))
    assert store.session_user(token) is None


def test_handoff_codes_work_once():
    user = store.create_user("Ann", "ann@example.org")
    code = store.new_handoff(user.id)
    assert store.take_handoff(code) == user.id
    assert store.take_handoff(code) == ""


def test_progress_round_trip():
    data = seed.demo_account(TODAY)
    user = store.create_user("Danylo", is_demo=True, data=data)
    store.save_progress(user.id, data, Member(user.id, "Danylo", "DA", "Guitar", "Beginner", 900, 80, "Limassol"))
    saved = store.user_by_id(user.id).data
    assert store.profile_from(saved["profile"]) == seed.profile() or saved["profile"]["name"] == "Danylo"
    sessions = store.sessions_from(saved["sessions"])
    assert [s.id for s in sessions] == [s["id"] for s in data["sessions"]]
    assert store.goal_from(saved["goal"]).hobby == "Guitar"
    assert saved["history_days"] and saved["habits"]


def test_leaderboard_hides_demo_accounts():
    real = store.create_user("Ann", "ann@example.org")
    demo = store.create_user("Danylo", is_demo=True)
    for user in (real, demo):
        store.save_progress(user.id, {}, Member(user.id, user.name, "AN", "Guitar", "Beginner", 10, 1, "Riga"))
    assert [m.name for m in store.board_members()] == ["Ann"]
    assert store.board_members(exclude=real.id) == []


def test_old_demo_accounts_are_removed():
    demo = store.create_user("Danylo", is_demo=True)
    with store.connect() as db:
        db.execute("UPDATE users SET created = ?", (time.time() - (store.DEMO_DAYS + 1) * 86400,))
    assert store.remove_old_demos() == 1
    assert store.user_by_id(demo.id) is None


def test_demo_can_become_a_real_account():
    demo = store.create_user("Danylo", is_demo=True, data={"goal": {"hobby": "Guitar"}})
    store.claim_demo(demo.id, "dan@example.org", auth.hash_password("letters123"))
    kept = store.user_by_email("dan@example.org")
    assert kept.id == demo.id and not kept.is_demo and kept.data["goal"]["hobby"] == "Guitar"


def test_chat_is_saved_and_deleted_with_the_account():
    from project5.state.community import seed_chat

    seed_chat()
    seed_chat()  # only once
    sample = len(store.room_messages("guitar-beginner"))
    assert sample > 0
    user = store.create_user("Ann", "ann@example.org")
    store.add_message("guitar-beginner", user.id, "Ann", "Hello")
    newest = store.room_messages("guitar-beginner")[0]
    assert newest["text"] == "Hello" and newest["author_id"] == user.id
    store.delete_user(user.id)
    assert len(store.room_messages("guitar-beginner")) == sample


def test_google_sign_in_reads_the_profile(monkeypatch):
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "client")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "secret")
    assert auth.google_enabled()
    start = auth.google_start("https://hobby.example.org")
    state = start.split("state=")[1].split("&")[0]
    assert "redirect_uri=https%3A%2F%2Fhobby.example.org%2Fauth%2Fgoogle%2Fcallback" in start
    assert auth.take_state(state) and not auth.take_state(state)  # one use only

    def google(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/token":
            assert b"client_secret=secret" in request.content
            return httpx.Response(200, json={"access_token": "t"})
        assert request.headers["Authorization"] == "Bearer t"
        return httpx.Response(200, json={"sub": "123", "email": "ann@example.org", "email_verified": True})

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(google)) as http:
            return await auth.google_profile("code", "https://hobby.example.org", http)

    assert asyncio.run(run())["sub"] == "123"


def test_google_is_off_without_settings(monkeypatch):
    monkeypatch.delenv("GOOGLE_CLIENT_ID", raising=False)
    monkeypatch.delenv("GOOGLE_CLIENT_SECRET", raising=False)
    assert not auth.google_enabled()
