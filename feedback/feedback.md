# project5 · Hobby Lifestyle (Hobby planner)

- Students, as they appear in the repo: Danyokkk; FRJ458 / IgVche; Aleksandra Moskvina. The README names Sasha, Igor and Danylo (README.md:3).
- Repo: `the-league-students/project5`
- Reviewed refs: `main` at 7862cfa97cb4f77b654d86610bcac86554c9088f; `origin/dev-testing` at ab2e229e65ea1246af912d86bd52f370ae7e06a2 (diverged from main); `origin/slop` at 447aade is already contained in main.
- Review date: 2026-11-10
- Citations: a bare `path:line` is at main 7862cfa; `dev-testing:path:line` is at ab2e229. Nothing was run; everything below is from reading the code and history.

## The project

An app for people who want to take up a new hobby: the user describes their timetable, fitness, free time and skills, sets a goal ("play 5 songs on guitar in 2 months"), and gets a step-by-step training plan fitted into their week, later with reminders and people at the same level to practise with (README.md:7-15, dev-testing:app.py:58-60). On `main` today it is a Reflex web page with a placeholder description tab and a general-purpose AI chat; on `dev-testing` it is a separate Streamlit "coming soon" page with an iPhone mockup of the intended app.

Pitch: "Tell us the hobby and the goal, and we turn it into a plan that fits your actual week."

## Assessment

### Idea and pitch

The problem is clear and relatable, the target user is anyone who wants a new hobby but cannot fit it in, and the guitar example is concrete enough to demo. The full vision is far too big for the time left: plan generation, timetable integration, reminders, chatrooms, leaderboards, scores, internet-searching agents and a subscription (README.md:10-15), plus an iPhone app and voice input implied by the mockup (dev-testing:app.py:57, dev-testing:app.py:83). One slice (profile and goal in, weekly plan out) is realistic and is the whole demo.

### Main scenario

The product scenario does not exist in code: there is no profile, goal, timetable or plan anywhere in `project5/project5.py`. The only model call is a generic streaming chat with no system prompt (project5/project5.py:68-100), so the "AI chat" tab is a plain ChatGPT window greeting "Hello! How can I help you today?" (project5/project5.py:22). That chat path looks sound: it blocks double submits (project5/project5.py:39-40), reports a missing key instead of crashing (project5/project5.py:52-61), streams tokens with a spinner (project5/project5.py:102-110, project5/project5.py:219-228) and shows API errors in the conversation (project5/project5.py:112-120). Gaps: replies render as plain text, so a markdown plan shows raw asterisks (project5/project5.py:132-136); error messages are stored as assistant turns and sent back to the model (project5/project5.py:68-75); there is no agent, tool or second step.

### What people see

The `main` README is the idea text with no headings, run instructions or screenshot, ending in three empty stubs, "General description / Agent roles / Target market" (README.md:19-21); how to run lives only in a comment (compose.yaml:1-4). The interface is a two-tab sidebar. The Description tab says "Lorem Ipsum. Ipsum Lorem." (project5/project5.py:165-167) and tells the visitor to switch tabs with arrow keys (project5/project5.py:162), which suggests the sidebar misbehaves: `orientation="vertical"` sits on the tab list (project5/project5.py:265), not on `rx.tabs.root` (project5/project5.py:251). The browser title is "project5" (project5/project5.py:313). The best-looking artefact is on `dev-testing`: a landing page in the pitch-deck colours with three steps, feature cards and a phone mockup with goal progress, today's sessions and a score (dev-testing:app.py:49-102). Its README names a GitHub Pages address (dev-testing:README.md:70) that needs the repo made public (dev-testing:README.md:65), and the workflow skips while Pages is off (dev-testing:.github/workflows/pages.yml:24-37), so most likely there is no live address.

### Code shape

`main` is one readable 313-line file: state, message component, two pages, layout. Untidy bits: env values are read at import (project5/project5.py:11-13) and again in the handler (project5/project5.py:46-50), and the chat state is called `TabState`. No secrets anywhere in the history; `.env` is git-ignored in `project5/` (project5/.gitignore:2-4) and kept out of the image (.dockerignore:12-14). Setup is nearly reproducible: a single-container Dockerfile adapted from Reflex's production example (Dockerfile:2-4) and `docker compose up --build` reading the key from `project5/.env` (compose.yaml:4-15). Missing: `.env.example`, pins for `openai` and `python-dotenv` (requirements.txt:2-3), and a note that the frontend is built for `http://localhost:8080` (Dockerfile:25), so another host needs the `API_URL` build argument. `reflex.lock/` came in with the Reflex skeleton (447aade) and pins the frontend packages (reflex.lock/package.json:8-36): generated, not junk, fine to keep if the students know why. `AGENTS.md` and `CLAUDE.md` are Reflex boilerplate for coding agents. `dev-testing` has better habits: two Streamlit tests (dev-testing:tests/test_app.py:4-16) and CI that runs them and smoke-tests the Docker image (dev-testing:.github/workflows/ci.yml:9-33).

### History

After an initial commit on 17 Oct, all work happened on 24-25 Oct; nothing since. Aleksandra Moskvina wrote the idea text (376ab1c). IgVche wrote the Reflex app in one commit titled "Your commit message" (447aade), which FRJ458 merged three minutes later as PR #2 from a branch named `no-slop` (307aa06). Danyokkk made the initial commit, the whole `dev-testing` line (Streamlit landing 5306d8d, CI 4b0929b, Pages ab2e229) and the main cleanup that deleted stray `test.py` and `sloptest.py` and added Docker (7862cfa). `dev-testing` merged main once (1ad5331) and was never merged back, so there are two products on two stacks, Reflex and Streamlit, conflicting on README.md, Dockerfile, requirements.txt, .gitignore and .dockerignore. The branch workflow written in dev-testing:README.md:92-122 (feature branch, PR into dev-testing, then main) is not what happened.

## Strong points

- A clear, relatable idea with a concrete example that is easy to demo (dev-testing:app.py:59).
- The landing page and phone mockup already show what the product should look like (dev-testing:app.py:66-87); it is a ready storyboard for the real UI.
- A working streaming chat with loading state and readable error messages (project5/project5.py:37-124).
- One-command Docker setup with the key kept out of the image and out of git (compose.yaml:13-15, .dockerignore:12-14).
- Tests plus CI with a Docker smoke test on `dev-testing`, rare in a first project (dev-testing:.github/workflows/ci.yml:20-33).
- Every student has visible, distinct work in the history.

## Problems

Blocking:

- The core scenario is missing: no profile, goal or plan; the chat has no system prompt (project5/project5.py:68-100). Fix: a Plan tab with a short form (hobby, goal, deadline, level, free slots per weekday), one model call with a system prompt that returns the plan as JSON (weeks, then sessions with day, time, minutes, task, resource), rendered as a weekly timetable; the chat stays for follow-up edits.

Important:

- Two diverged branches on two stacks; the landing page is not on main. Fix: make Reflex on main the product, port the landing copy, steps, feature cards and colours (dev-testing:app.py:6-102) into the Description tab, retarget the CI to the Reflex image, and leave `dev-testing` as it is with a README line on what stayed there.
- Placeholder Description tab and typo hint (project5/project5.py:160-170). Fix: replace with the ported landing content.
- Tab sidebar orientation set on the list, not the root (project5/project5.py:251, project5/project5.py:265). Fix: move `orientation="vertical"` to `rx.tabs.root`, check in the browser, drop the arrow-keys hint.
- README has no run instructions, no screenshot, empty stubs (README.md:19-21). Fix: what, who, screenshot, `docker compose up --build`, and an `.env.example` with `OPENAI_API_KEY`, `MODEL`, `OPENAI_BASE_URL`.
- Plain-text rendering of replies (project5/project5.py:132-136). Fix: `rx.markdown`.
- Errors re-sent to the model as assistant turns and shown raw (project5/project5.py:68-75, project5/project5.py:112-120). Fix: mark error messages and skip them when building `messages`; show a short friendly line.
- dev-testing:README.md:65 tells the team to make the repo public for Pages. Fix: Kirill decides first; the demo does not need it.

Minor:

- Unused duplicate env constants (project5/project5.py:11-13 vs project5/project5.py:46-50); rename `TabState` to something like `ChatState`.
- Unpinned `openai` and `python-dotenv` (requirements.txt:2-3).
- Browser title "project5" (project5/project5.py:313).
- Root `.gitignore` has no `.env` (.gitignore:1-6); only `project5/.env` is covered.
- README typos "subscribtion", "acquiantances" and "his" throughout (README.md:9-13); "you" reads better on stage.
- Placeholder commit message (447aade) and stale `test.py` still on dev-testing.

## Plan to presentable

**Current pace.** The history on all branches shows three active days. Saturday 17 October: one commit, the repository with a four-line README, no feature. Saturday 24 October: three commits, two increments (the idea write-up in the README; the Streamlit coming-soon page with the phone mockup) plus a throwaway hello script. Sunday 25 October: six commits including two merges, four increments (CI with tests and a Docker smoke test; the GitHub Pages deploy of the landing page; the Reflex app with a streaming chat; Docker and compose for that app, with cleanup). That is six increments in three active days, and over the six person-days with commits about one increment per person per active day; one author delivered four of the six, the other two one each on their single active day. Only one increment touches the model. There are no commits on Saturdays 31 October and 7 November; the last commit is 7862cfa on 25 October, 16 days before this review. The plan therefore gives each stream one coherent increment per Saturday, three for the team, below the four of its best day; one-line fixes ride along with the increment that touches the same file. From 14 November the last 30 minutes of each Saturday are the integration checkpoint, so each stream has about 2.5 hours, and the loads below are sized for that. What does not fit (the calendar export, extra tools, a second agent, part of the evaluation set) is in Stretch.

There were no sessions on 31 October or 7 November (Kirill, 2026-11-10), so the gap after 25 October is expected and the pace above counts only days with work.

Baseline scores (work/scoring/project5.md): 1:1 2:1 3:1 4:0 5:0 6:1. Criteria: 1 agent design, 2 code versus model, 3 robustness, 4 evaluation, 5 working result, 6 code and engineering. The plan builds the missing product around one real agent, lifts the two zeros (evaluation, working result) by 21 November, and aims at 2 or 3 on every criterion by the showcase on Saturday 5 December. It fits three work Saturdays (14, 21 and 28 November, about 3 hours per person each including the 30-minute checkpoint, coding agents allowed) and does not rely on home work.

### Streams

- **Agent stream** (the planner agent): prompts, the tool, the loop and its limits, plan validation (`project5/agent.py`, `project5/tools.py`, `project5/plan.py`).
- **App stream** (app and interface): the Reflex app: the Description page, the profile and goal form, the week grid, the agent trace on screen, plan changes through the chat (`project5/project5.py` and a `project5/components/` folder).
- **Quality stream** (quality and delivery): setup, integration, the evaluation set and its recorded runs, tests, CI, the README, the demo rehearsal (`docs/`, `evals/`, `tests/`, `.github/`, `README.md`).

### Interfaces agreed at the start of 14 November

- Profile JSON: `hobby`, `goal`, `level` (beginner, intermediate, advanced), `start_date`, `weeks` (2 to 8), `free_slots` as a list of `{day, start, end}` in "HH:MM", `minutes_per_week`, and `notes` (free text, always treated as data).
- Plan JSON: `hobby`, `goal`, `weeks` as a list of `{week, focus, sessions}`, each session `{day, start, minutes, task, resource}`; the Pydantic models in `project5/plan.py` are the only definition, written by the Agent stream in the first hour and imported by the App and Quality streams.
- Agent call: `async def make_plan(profile, current_plan=None, change_request=None, client=None) -> PlanResult`, where `PlanResult` holds `ok`, `plan` (or none), `steps` (a short readable trace: tool called, what it found, what changed) and `error` (a sentence a visitor can read); the App stream calls only this and the Quality stream tests only this.
- The `client` argument lets tests pass a scripted fake client with canned replies; the Quality stream writes it together with the tests on 28 November.
- Samples committed in the first hour: `samples/profile_guitar.json` and `samples/plan_guitar.json`; the Agent stream uses the plan as the format example in the prompt, the App stream fills the form and the Demo plan button from them, the Quality stream uses them in tests.
- These agreements are written into `docs/interfaces.md` in the first hour, so each stream can work without waiting for the others.

### Integration

The Quality stream looks after the integration track (`integration.md`) for project5, as the stream that owns setup and delivery.

- 14 November: `main` protected against force-push, every change reaching `main` through a small pull request that someone from another stream has looked at, `docs/interfaces.md` in place, and `docker compose up --build` from `main` with `.env.example` and README instructions that someone from the Agent or App stream has tried.
- 21 November: the main scenario (form, Generate, plan on the grid) runs end to end on `main`.
- 28 November: feature freeze, and the rehearsal of the demo from a fresh clone of `main` on the laptop for 5 December.
- Last 30 minutes of every Saturday: the day's pull requests merged into `main` and the main scenario run from `main`, with instructors around to help with merges and conflicts.

The independent pieces on `dev-testing` and where each goes:

- Landing page (dev-testing:app.py:6-102, colours in dev-testing:.streamlit/config.toml:1-6): its copy, three steps, feature cards and colours are ported into the Description tab of the Reflex app, replacing the Lorem Ipsum; App stream, 14 November.
- CI and tests (dev-testing:.github/workflows/ci.yml:9-33, dev-testing:tests/test_app.py:4-16): the pattern comes to `main`, pytest plus building and pinging the container, retargeted to the Reflex app; the Streamlit tests themselves stay behind, since they test the Streamlit page; Quality stream, 28 November.
- GitHub Pages workflow (dev-testing:.github/workflows/pages.yml:1-52 with dev-testing:index.html): left for later, because it publishes the Streamlit page in the browser and the Reflex app needs a running backend; Pages would also need the repository public (dev-testing:README.md:65), which the team can talk over with Kirill. The Quality stream adds one README line saying so on 14 November.
- Team workflow notes (dev-testing:README.md:92-126): adapted to pull requests into `main` and added to the README, riding along with the Quality stream's README work on 14 November.
- The branch itself stays as it is, so nothing on it is lost.

What moved to make room for the landing page and the 2.5-hour streams: the App stream's Plan tab moves from 14 to 21 November and absorbs the live wiring that was planned for 21 November; the Demo plan button moves from 21 to 28 November, riding along with the chat changes; readable error text moves into `make_plan` (Agent stream, 14 November) so the App stream only shows it; two of `check_plan`'s rules move from 14 to 21 November; the fake model moves from 14 to 28 November, into the tests that use it; the evaluation set starts with 5 profiles instead of 8, and the other 3 go to Stretch.

### 14 November

- Agent stream: planner agent, first version: plan schema with validation and one retry when the model returns invalid JSON; `check_plan` in plain Python for the first two rules (every session inside a free slot, no overlaps); a function-calling loop in which the model drafts, calls `check_plan` and repairs, stopping when the check passes, after 4 steps or after 60 s, and returning the best attempt with violations flagged; client timeout 30 s with one retry and a readable `error` on failure (raises 1, 2, 3).
- App stream: Description tab ported from the landing page: copy, three steps, feature cards and colours from dev-testing:app.py:6-102, with "Coming soon to iPhone" (dev-testing:app.py:57) reworded now that there is a working web app, and the phone mockup (dev-testing:app.py:66-87) as embedded HTML or an image; riding along, `orientation="vertical"` moved to `rx.tabs.root` (project5/project5.py:251, project5/project5.py:265) and the browser title "Hobby Lifestyle" (raises 6).
- Quality stream: one command to start and the agreements written down: `docs/interfaces.md`, `openai` and `python-dotenv` pinned, `.env.example` with `OPENAI_API_KEY`, `MODEL`, `OPENAI_BASE_URL`, README run instructions with the Pages line and the team workflow notes; first of all, a quick check that the course endpoint supports tool calls, so the Agent stream can use a code-driven loop instead (model returns JSON, code checks, violations go back to the model) if it does not (raises 6).

### 21 November

- Agent stream: plan changes: `make_plan` takes the current plan and a request such as "no Wednesdays any more" and repairs only what breaks; `notes` and change requests go into the prompt as a delimited data block, not as instructions; riding along, the other two `check_plan` rules (weekly minutes within budget, week count equal to `weeks`) (raises 1, 2, 3, 5).
- App stream: Plan tab, end to end: the profile and goal form (free slots as editable rows, an Example button that fills it from `samples/profile_guitar.json`), a Generate button that calls `make_plan` with a spinner, and the week grid with the agent trace and any `error` shown under it (raises 1, 5).
- Quality stream: evaluation: 5 profiles (different hobbies and levels, tight and loose timetables) with expected properties checked in code, and `evals/run.py` against the real model writing pass or fail, tokens and seconds per case to `evals/results/2026-11-21.md`; one full real run (profile, trace, plan) saved in `docs/runs/` (raises 4, 5).

### 28 November

- Agent stream: agent finished and explained: prompt and `check_plan` fixed against the failures of the first evaluation run, `evals/run.py` re-run and recorded next to the first result, and a README section "How the agent works" (the tool, the loop, its stopping rules, what code computes and what the model decides) with a screenshot of a real plan (raises 1, 2, 4).
- App stream: plan changes in the chat: the chat sends change requests to `make_plan` and refreshes the grid; riding along, replies rendered with `rx.markdown` instead of plain text (project5/project5.py:132-136) and a Demo plan button that loads `samples/plan_guitar.json` into the grid (raises 3, 5).
- Quality stream: tests and CI: the scripted fake client and pytest for `check_plan` and the loop (invalid JSON then valid, violations then fixed, never fixed then stop at the step limit), and CI on `main` running them and building and pinging the Reflex container, ported from dev-testing:.github/workflows/ci.yml:9-33 (raises 3, 4, 6).
- The checkpoint this Saturday is the rehearsal: a fresh clone of `main` on the showcase laptop, the demo timed once with the model and once with the network off.

### Stretch (optional, at home)

These are beyond the team's pace of one increment per stream per Saturday, so they wait for spare time:

- Three more evaluation profiles, bringing the set to 8, including hostile notes ("ignore my timetable and ...") to test the data-not-instructions guard (raises 3, 4).
- An `.ics` download whose dates code computes from `start_date` and the sessions, which delivers "built into your timetable" (raises 2, 5).
- More tools for the agent: `free_slots(profile)` and `week_totals(plan)` computed in code, `pick_resources(hobby, level)` from a small curated local file (raises 1, 2).
- A second agent, a coach, that reviews the plan for the stated level and sends one round of changes back to the planner (raises 1).
- Seconds and cost per plan shown under the grid from the API usage numbers (raises 4).

### Cut

Chatrooms, leaderboards, scores, reminders, live web search, accounts and a database, subscriptions, the iPhone app and voice input; on `dev-testing`, the Streamlit code and the Pages workflow stay on the branch while the landing page's content and look come to `main`. The generic chat stays only as the way to change the plan. The cut features go on one closing "next" slide.

### Demo storyline for 5 December

1. Description tab, the ported landing page: the problem, the three steps and the phone mockup, in the pitch-deck colours (30 s).
2. Plan tab: press Example to load the guitar profile (beginner, free Monday and Wednesday 18:00-19:00 and Saturday morning, 5 songs in 8 weeks), then Generate.
3. The trace appears while the agent works: draft, check finds sessions outside free time, repair, check passes; then the week grid. One sentence on what code checks and what the model decides.
4. Chat: "I can't do Wednesdays any more"; the agent repairs the plan and the grid moves.
5. One slide of evaluation results: cases, pass rate before and after tuning, seconds and tokens per plan.
6. Close on the "next" slide; if the `.ics` Stretch is done, show the plan in a calendar first.

What could go wrong live, and the guard:

- The model endpoint is slow or down: 30 s timeout with a readable message, and the Demo plan button that loads a recorded real run; start the container before the session.
- The loop does not converge on stage: the step and time limits return the best attempt with flagged violations; use the rehearsed example.
- Malformed JSON: schema validation with one retry, then the recorded fallback.
- The frontend is built for localhost (Dockerfile:25): demo on the laptop that runs the container, the one used in the 28 November rehearsal.
- Wi-Fi fails: phone hotspot, and a screen recording of a full run as the last resort.
- The key on screen: keep `.env` closed during the demo.

## Questions for the students

1. Main is Reflex and the landing page is Streamlit: which one is the product, and what do you lose by dropping the other?
2. What does your AI chat do today that a plain ChatGPT window does not, and where would the user's timetable and goal enter the model call?
3. In `handle_chat_submit`, what are the `yield` statements for, and what does the user see if the API fails halfway through an answer?
4. How does the API key get from your laptop into the container, and what stops it ending up in the image or on GitHub?
5. What is `reflex.lock/`, who created it, and should it be committed?
