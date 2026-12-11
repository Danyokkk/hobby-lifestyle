# Hobby Lifestyle: QA checklist

Run this before every deploy and before a demo. Ticked boxes `[x]` were checked by hand during the polish pass on **12 Dec 2026**, on a local build (Postgres in Docker, no OpenAI key, so the AI fell back to rules and the built-in planner). Unticked boxes need a check on production, with the real OpenAI key and Google sign-in.

## 0. Build gates

- [x] `pnpm -r typecheck` passes
- [x] `pnpm --filter web lint` passes with no warnings
- [x] Web unit tests pass (`pnpm --filter web test`, 59 tests in 7 files)
- [x] `pnpm --filter web build` passes
- [ ] CI is green on `main`, and the VPS deploy has finished (`/ping` answers)
- [ ] The Docker image starts with the production `.env`, and migrations run (`pnpm db:migrate`)

## 1. Public pages and sign-in

- [ ] The landing page `/` loads in light and dark themes and on a phone, with no sideways scroll
- [x] "Try the demo" creates a demo account and opens Today
- [ ] Demo creation is rate-limited: a 31st try in an hour from one IP gets "429"
- [ ] Sign up with email and password, sign out, then sign back in
- [ ] Sign in with Google
- [ ] Sign in with a passkey (Settings → Sign-in → add a passkey first)
- [ ] `/about`, `/privacy`, `/terms` and `/offline` load
- [ ] The app installs as a PWA from Chrome or Safari (manifest, icons)

## 2. New goal wizard (`/new`)

- [x] Gibberish such as `akwhdojawhdoiajwdpojawpdojaw[pd` is stopped with "That looks like random letters…"
- [x] A real goal, "i want to become smarter in chess and win beginners in chess", goes through
- [x] A custom hobby name is checked too (step 1)
- [ ] With the OpenAI key, a vague goal shows the amber notice with suggestion chips, and "Continue anyway" works
- [ ] With the OpenAI key, a non-hobby goal (for example "make money fast") is rejected with a clear reason
- [x] `/api/plan` refuses gibberish with `422` even if the browser check is skipped
- [ ] The plan streams in live (with the OpenAI key), and the "Change my goal" button appears if it fails
- [ ] The level, deadline, minutes, times per week and free-time grid all save into the plan
- [ ] Russian: the whole wizard reads in Russian, including the goal-check messages

## 3. Goal page (`/goals/[id]`)

- [x] The browser tab shows the hobby (for example "♟️ Chess · Hobby Lifestyle")
- [x] A long goal title wraps and does not push the page sideways on a phone
- [x] Chess library: Lichess Learn, Lichess puzzles, Lichess Practice, Chess.com Lessons, GothamChess and ChessNetwork come first
- [ ] With the OpenAI key, the library refresh adds more resources, still with the trusted ones first and no broken links
- [x] Skill board: the "→ Practising / → Mastered" buttons move a skill
- [x] Skill board: drag and drop between columns moves a skill
- [x] Sessions tab: a session opens its drawer
- [ ] "Add to calendar" downloads or subscribes to the `.ics` file, and Google adds the sessions
- [ ] Archive, then Delete (with confirm) work, and the goal leaves the list

## 4. Session drawer (Calendar, Today, Goal page)

- [x] The drawer content fits; long titles and long resource names truncate instead of cutting off on the left
- [x] Mark done: XP goes up (1166 → 1266 in the test)
- [x] Mark as not done: the XP goes back down, and the open drawer updates at once
- [ ] Skip, then reopen a skipped session
- [ ] Move it: a new day and time save, and the reminder fires for the new time
- [ ] Notes save; voice dictation fills the note (with the OpenAI key)
- [ ] Delete a session (with confirm)

## 5. Today, Calendar, Habits, Stats

- [x] Today: the greeting, Next up, week strip and goal cards render; "1 missed … session" reads correctly
- [x] Calendar: the week view opens sessions; Day, Month and Agenda views load
- [ ] Calendar: drag a planned session to another slot to move it (done sessions do not drag)
- [x] Habits: tick and untick today (4/7 → 5/7 → 4/7)
- [ ] Habits: add a habit with an emoji and a weekly target, then delete it
- [x] Stats loads with no sideways scroll on a phone
- [ ] The streak chip in the sidebar links to Stats

## 6. Lesson mode (`/lesson/[id]`)

- [x] The lesson opens with steps, a timer, and the Coach, Steps, Tutorials and Notes tabs
- [x] The coach's quick prompts fit the hobby (the metronome only appears for music)
- [ ] With the OpenAI key, the coach answers, and spoken replies can be muted
- [ ] "Practise away from the screen", then come back: the time is added
- [ ] Finish lesson: the session is marked done, XP and level show, and "Back to today" returns to Today

## 7. Assistant, notifications, commands

- [ ] With the OpenAI key, the assistant answers, and its tools work: add, move or skip a session, create a habit
- [ ] Assistant tools turn down bad input (a date like 2026-02-31, a time of 25:00) with a message instead of crashing
- [ ] The bell lists notifications, and "Mark all read" works
- [ ] ⌘K / Ctrl+K opens commands; quick add ("guitar tomorrow 18:00 30 min") creates a session
- [ ] Push notifications: allow them, then get a reminder 15 min before a session
- [ ] The first-run tour points at real elements on every page and can be skipped

## 8. Connections, Settings, Admin

- [ ] Google Calendar: connect, Sync now, edit a session in Google and see it come back, delete it in Google and see it removed
- [ ] Google Calendar: disconnect, choosing either to keep or to remove the calendar
- [ ] Personal token: create, copy, revoke
- [ ] MCP: connect Claude or ChatGPT through OAuth, then call `create_goal` with gibberish (it should refuse) and with a real goal
- [ ] REST `/api/v1/...` answers with a personal token
- [x] Connections has no sideways scroll on a phone
- [ ] Settings: change your name; the free-time grid shows all seven days and saves
- [ ] Settings: theme, language (English/Russian), leaderboard privacy, assistant learning
- [ ] Settings: data export downloads a JSON file
- [ ] Admin: a wrong password is rate-limited (5 tries per 15 min); the right one unlocks

## 9. Phones and accessibility

- [x] At 375 px wide, these pages have no sideways scroll: Today, Calendar, Goals, Goal page, Habits, Stats, Settings, Connections, Community, New goal, Admin, the lesson 404
- [x] The phone user menu lists Stats, Community and Connections
- [ ] Keyboard only: Tab reaches every button, the drawer closes with Esc, focus is visible
- [ ] A real iPhone and a real Android phone: inputs do not zoom the page, and the drawer scrolls

---

## What this pass fixed

- **Gibberish goals** are now stopped in three places: a rules check in the browser, an AI "is this a hobby goal?" check (`/api/goal-check`, `server/planner/check.ts`), and a server check before planning (`/api/plan`, MCP `create_goal`). If the AI is unavailable, the rules decide; the check never blocks a real goal.
- **Lichess and other go-to resources:** `catalog.json` has checked `essentials` for all 10 built-in hobbies. They lead every goal library (old goals too), the planner prompt names them, and a link the AI invents is replaced by a search link instead of being shown.
- **Calendar drawer cut off:** the grid now fits the drawer width. Long titles truncate or wrap.
- **The drawer showed stale state** after Done or Undo; it now always reads the live session.
- **XP:** marking a session as not done takes its XP back. Skip only works on planned sessions. XP per session is capped at 4 hours.
- **Security:** every server action checks its input with zod; the admin unlock and demo creation are rate-limited; assistant tools check dates and times; profile updates accept known fields only.
- **Google sync:** sessions deleted in Google are removed, a local edit wins over an older Google copy, and two syncs can't run at once.
- **UI polish:** sideways scroll removed on phones (Connections, Today, Stats, the goal page and others); long headings wrap; error toasts on failed saves; free time shows all seven days on laptops; correct singular wording ("1 missed session"); the goal page has a tab title.
- **Windows dev:** `next.config.ts` works in folders with spaces.
- **Cleanup:** removed the old Reflex app (`project5/`, `tests/`, `assets/`, Python config, Render files, and the v1 docs). CI icons now come from `apps/web`.

## Suggested improvements, in priority order

**Before or right after the showcase**

1. **Per-user time zone for "today".** The server decides "today" with `TZ=Europe/Nicosia` (a stopgap in the Dockerfile). Users in other zones can see the wrong day, streaks and reminders around midnight. Use the time zone already stored on each profile.
2. **Rate-limit the AI routes** (`/api/assistant`, `/api/plan`, `/api/goal-check`, the library refresh, transcribe) per user, to cap OpenAI cost and stop abuse.
3. **Assistant learning is approved automatically.** What the assistant learns about a user is saved without review. Add a confidence threshold or let the user approve it.
4. **Reminders job:** wrap each user in its own try/catch, so one bad row doesn't stop reminders for everyone.
5. **REST `/api/v1` returns HTTP 200 for tool errors.** Return 4xx, so integrations can tell when a call failed.

**Next sprint**

6. Push subscriptions: accept only `https` push-service endpoints, and cap how many one user can save.
7. Voice button: pressing it again while a recording is still being transcribed can start a second recording. Disable it while busy.
8. Server error messages are English only; route them through `translate()` for Russian users.
9. Plan reviewer: give the retry loop a hard limit on attempts and time.
10. Quick add can produce impossible dates (31 Feb). The server now rejects them, but the input should say why.
11. Sessions moved in Google Calendar keep their old plan week; recompute the week from the new date.
12. Adding a passkey to a demo account creates a sign-in that disappears when the demo is deleted after 7 days. Hide it for demos, or offer "keep this account" first.
13. Use the `plural()` helper for the remaining count strings ("{n} lessons…", "{n} times a week").
14. Rate limits and the goal-check cache live in memory. That's fine on one VPS; move them to Postgres or Redis before running more than one server.
15. The CLI test uses `> /dev/null`, so it fails on Windows machines (CI on Linux is fine).
16. Write a new v2 code walkthrough to replace the removed v1 docs.

**Product ideas for the pitch**

- Seed the demo account with a chess goal, so the Lichess resources and skill board are visible in the first click.
- Show two or three of the trusted resources in the wizard's plan preview, before the plan is saved.
- A read-only share link for a plan ("my 4-week guitar plan"), as a simple growth loop.
