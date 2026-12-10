# Competitor analysis: TickTick and Voiset

Screenshots and page text are in this folder: `ticktick-*.png` / `.txt` and `voiset-hobby*.png` / `.txt`.
They were captured on 10 Dec 2026 with headless Chrome at 1440×900 (`*-full.png` is the whole page).

## 1. TickTick (main competitor)

### How it is built
- **Marketing site:** Next.js (pages router; `_next/static/chunks/pages/_app`) served from CloudFront.
  Its font is "AppestInter", an Inter variant. The hero H1 is 52px at weight 700, and the features page uses a 96px display headline.
- **Brand:** primary blue `#4772FA` with pill buttons, a soft blue-to-white gradient hero and a product screenshot in a
  rounded frame. Premium upsell buttons use orange `#FF772E` / `#FF8E0A`.
- **Web app:** a classic three-column productivity layout: icon rail, lists (Today, Tomorrow, Next 7 Days, Inbox,
  custom lists with emoji) and a detail pane. It is dense, fast and keyboard-driven.
- **Business model:** freemium. Free gets 9 lists, 99 tasks per list and 5 habits. Premium costs US$49.99/year and adds calendar views,
  duration, AI features, MCP servers, themes and full statistics.

### Everything it does (feature inventory)
| Area | TickTick feature |
|---|---|
| Capture | Quick add with natural-language dates (NLP), voice input, AI Voice Capture (several tasks from one sentence), widgets, global desktop shortcut, email and browser plug-ins |
| Organise | Lists, folders, tags, priorities, subtasks and checklists, filters and smart lists, templates, comments, Markdown notes |
| Views | List, Kanban, Timeline (Gantt-lite), Split view, Eisenhower Matrix, Sticky notes |
| Calendar | Year, month, week, day, agenda, multi-day and multi-week views; drag to reschedule; subscribe to calendars; Google Calendar two-way |
| Time | Pomodoro and focus timer with statistics, Countdown (birthdays, exams) |
| Habits | Habit library, flexible frequency, check-ins, streaks, habit statistics |
| Reminders | Multiple alerts, constant reminder, email, repeat rules, location (iOS), daily review reminder |
| AI | AI Assistant (chat to create and organise tasks), AI Voice Capture, Recording Summary (transcribe and summarise), **MCP servers, CLI and OpenClaw for automated workflows** |
| Social | Shared lists, assign to members (up to 29), activity log |
| Personalise | 40+ themes, list backgrounds, time zones |
| Integrations | Zapier, IFTTT, Gmail, Outlook, Slack, Telegram, Apple Shortcuts, Notion, Spark |
| Platforms | Web, iOS, Android, macOS, Windows, watch; real-time sync |

### Strengths
- Depth and polish in every corner, with very fast capture and a huge feature surface.
- Calendar views and habit tracking are best-in-class for a generic planner.
- Strong trust signals (MKBHD quote, millions of users) and every platform covered.

### Weaknesses (where we win)
1. **It is generic.** TickTick stores tasks; it does not know what it takes to learn the guitar. Every plan, step
   and progression has to be invented by the user.
2. **AI is a typing shortcut, not a coach.** Its AI turns speech into tasks, but it never designs a curriculum, picks
   tutorials, adapts difficulty or explains a technique.
3. **There's no learning loop.** Nothing gets easier or harder based on what you finished or skipped.
4. **Motivation is flat.** Streaks exist only for habits; there is no XP, levels, celebrations or community for a hobby.
5. **The best parts are behind a paywall.** Calendar views, duration, AI and MCP need Premium, and the free plan allows 5 habits.
6. **It's dense and grey for new users.** The three-column UI is powerful for experts but intimidating on day one;
   there are no interactive tutorials inside the product.
7. **There's no hobby content.** It has no lessons, drills or resources, and no "what do I do in this 30 minutes?".

## 2. Voiset (hobby tracking)

### What it is
"The hobby tracker that finds time for what you love." It's an AI personal planner. You say a goal out loud, it records it,
finds a free slot in the same calendar as work and family, and reminds you. Its pages are sorted by hobby: running and fitness, cooking,
reading, music, writing, painting. Each one follows the same three steps: set a goal, add it to the schedule, get reminders. It also covers shared family
calendars, smart voice notes and a business tier.

### Strengths
- Voice-first capture and automatic free-slot scheduling are a good idea.
- Clear and friendly positioning per hobby, with real photography.

### Weaknesses (where we win)
1. **It schedules time but doesn't teach.** It finds a slot for "15 minutes of jogging" but does not say *what* to do in it.
   There's no curriculum, progression, milestones or tutorials.
2. **Progress means minutes, not skill.** It has no level, mastery or milestone checks.
3. **It's a generic planner with hobby landing pages.** The hobby pages are marketing copy; the product is the same task scheduler.
4. **Motivation is thin.** It relies on reminders, with no game layer or community.
5. **It has no open integrations.** There is no MCP, CLI or API to connect ChatGPT, Claude or Gemini.

## 3. Why Hobby Lifestyle is better

**Positioning:** *TickTick organises tasks and Voiset finds time. Hobby Lifestyle teaches you the hobby, and also finds
the time and keeps you going.*

| | TickTick | Voiset | **Hobby Lifestyle** |
|---|---|---|---|
| Says what to practise in each session | ✗ | ✗ | **✓ AI curriculum with week-by-week milestones** |
| Plans around your free time and puts it in Google Calendar | partly (manual) | ✓ | **✓ automatic, two-way sync, moving an event in Google moves the session** |
| Live lesson mode (steps, timer, tutorial links) | ✗ (plain timer) | ✗ | **✓ Lesson mode: steps, focus timer, resources** |
| Adapts the plan to what you finished or skipped | ✗ | ✗ | **✓ the plan rebalances when you skip or are ahead** |
| Voice | voice to tasks | voice to tasks | **✓ dictation everywhere plus a voice AI coach that acts in the app** |
| AI assistant that knows the product and teaches itself | task chat | ✗ | **✓ Hobby Lifestyle Assistant learns from every conversation, with admin review** |
| Interactive in-app tutorials | ✗ | ✗ | **✓ guided tours the assistant can start ("show me how")** |
| Motivation | habit streaks | reminders | **✓ XP, levels, streak flame, celebrations, leaderboard** |
| Habits plus hobby goals in one place | habits only | recurring tasks | **✓ both, linked to the goal** |
| Open AI access (MCP and CLI) | Premium only | ✗ | **✓ free: ChatGPT, Claude, Gemini, Cursor, OpenClaw and CLI** |
| Price for the core features | US$49.99/yr | paid tiers | **free** |

### Innovations no competitor has
1. **Skill-first planning:** goal, level and deadline produce milestones, sessions, drills and tutorials, all on your calendar.
2. **Lesson mode:** every session opens as a live, timed lesson with steps you tick off. That turns "30 min guitar" into
   "warm-up 5′, G–C change drill 10′, song practice 15′".
3. **Self-improving assistant:** it logs conversations (disclosed, with opt-out), and an automatic reviewer turns them into
   knowledge, FAQ answers and product insights that the assistant reuses. Admins watch and correct it live, and nothing needs manual work.
4. **Two-way calendar that respects real life:** a session moved, renamed or deleted in Google Calendar updates the plan.
5. **Open by default:** any AI can read and update your hobby plan through MCP, so "Claude, move my guitar practice to
   Friday" just works.
