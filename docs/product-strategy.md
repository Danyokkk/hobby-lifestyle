# Product strategy: Hobby Lifestyle 3

Written 23 December 2026, before the rebuild. Every screen, word and feature is checked against this page.

## 1. What it is for

**One promise: you always know what to practise next, and it fits the time you really have.**

People do not lack tutorials or calendars. They lack the step between the two: "it is Tuesday, 20:10, I have 25 minutes and
a guitar. What do I do?" Hobby Lifestyle answers that question every day, runs the session, and moves it when life gets in
the way.

### Who it is for
| Who | Their day | What they need from us |
| --- | --- | --- |
| **The restarter** (main audience): has a job or studies, tried the hobby before and stopped | Free time is short and changes every week | A small next step, no guilt after a bad week |
| **The beginner**: always wanted to, never started | Does not know what "practising" even means | Somebody to say what to do first, then second |
| **The juggler**: has two or three hobbies | Hobbies compete for the same evenings | One plan for all of them |

Not for: professionals training full time, or people looking for a general task manager.

## 2. What we learned

Two sources: every screen of our own app, measured on phone and desktop, and competitor research from public pages.
The research read search summaries and articles, not the apps from inside, so navigation details of single
competitors are weak evidence and are not used below.

### Our own app before the rebuild
- Today had 47 to 53 things to tap and was almost four phone screens long. One goal's page was six phone screens.
- Seven places in the menu. "How am I doing?" was spread over four of them (Goals, Habits, Stats, Community); three of the
  seven were hidden behind the profile picture on phones.
- The coach was offered four times on one screen; "New goal" up to three times.
- The same thing was called session, lesson and practice; and goal, plan and hobby.
- A new person saw the full menu, empty charts and zeros around the first question, then an 8-step tour to explain it.
- Inside, nothing looked like the landing page: no warm light, no big headline, no black stage.

### The market
| Finding | Evidence | What we do |
| --- | --- | --- |
| Learning apps teach but ignore your calendar; planners fill a calendar but teach nothing; habit apps tick a box | No product found that joins the three; Facebook's hobby app closed in 2020 | Own the join: plan → practise → progress |
| The smallest session must count | Duolingo let one lesson keep the streak: day-14 retention +3.3%, new learners on a streak +19% (its own figures) | "Only 10 minutes" stands beside Start, always, and counts in full |
| One missed day does not break a habit, many do | Lally et al., 96 people | Missed sessions move by themselves. The words never blame |
| Walls before value annoy people | Teardowns of Brilliant, flowkey and Fabulous; second-hand report on Duolingo's later sign-up | Build your plan first, make the account to keep it |
| Automatic changes without consent annoy people | Reviews of Motion | The coach proposes, you confirm, everything can be undone |
| A visible goal keeps a hobby alive; lack of time and company ends it | 2026 study (summary only) | The goal in your own words on every hobby page |
| Decoration wears off | Reviews of Habitica and Finch (small samples) | XP stays, but never leads a screen |

Typical apps keep about 3 to 8% of people after 30 days (vendor figures). Ours is worth measuring against that.

## 3. Principles
1. **One screen, one question, one main button.** Today: "what now?" Plan: "when?" Hobbies: "where am I going?" Progress: "is it
   working?"
2. **Say it once.** Each fact and each action has one home. If it is somewhere else too, one of them goes.
3. **Show it when it is useful.** No empty charts, no zeros, no settings before they matter.
4. **Small counts. Missing is normal.**
5. **The coach is a person to turn to, not a feature on every card.**
6. **Nothing needs a tour.** If a screen needs explaining, change the screen.

## 4. Structure

Four places and the coach. The same on phone and desktop.

| Place | Question it answers | What is there | What moved here |
| --- | --- | --- | --- |
| **Today** | What do I do now? | The next session with Start and Only 10 minutes, this week, today's small habits | - |
| **Plan** | When do I practise? | List, week and month; add a session; your free time; your calendars | Google Calendar and free time, from Connections and Settings |
| **Hobbies** | Where am I going? | Each hobby with its goal; inside: the path week by week, skills, lessons to watch | "Goals" |
| **Progress** | Is it working? | Time practised, weeks, habits, the board | Stats, Habits, Community |
| **Coach** | Can you help me? | Text and voice, one button in the same place everywhere | Four separate entries |

Behind your picture: settings, connected apps, theme, sign out. Addresses stay the same (`/calendar`, `/goals`, `/stats`...), so
calendar events, notifications and saved links keep working.

### Words
One word per thing, in both languages.

| We say | Meaning | We stopped saying |
| --- | --- | --- |
| Hobby (хобби) | What you learn: guitar | - |
| Goal (цель) | What you want to be able to do: play five songs | Target |
| Plan (план) | All your sessions, in time | Calendar, planner |
| Session (занятие) | One planned practice | Lesson, practice |
| Step (шаг) | A part of a session | Phase |
| Small habit (привычка) | Two to five minutes, most days | Daily habit, tiny habit |
| Coach (тренер) | The AI | Assistant, AI assistant |

## 5. The journeys
1. **First visit:** landing page → "What do you want to learn?" → the goal → free time → your first week, on screen → account to keep it.
   Three questions, no menu, no tour.
2. **First day:** Today offers the first session, 10 minutes is enough. Three first steps sit below and leave when done.
3. **A normal evening:** open → Start → step by step → done, one line about how it went, what comes next.
4. **A bad week:** the session has already moved. One line says where. Nothing is red.
5. **Coming back after a month:** "Good to have you back", 10 minutes, the plan starts again from this week.

## 6. Design direction: the landing page, continued

The landing page is the reference. What makes it ours, and how it goes inside:

| On the landing page | Inside the app |
| --- | --- |
| A headline that says one thing, with one word in orange | Every page opens with an answer, not a label: "Tonight: *guitar*", "4 h 35 min of *practice*" |
| Warm light and a dot grid behind the first screen | Behind Today, the first questions and the finish: the moments that matter. Working pages stay white |
| The black stage with an orange glow | Only for a session: before it, during it, after it |
| A slim bar on top with black pill buttons | The same bar, instead of a side menu. A tab bar on phones |
| Much air, 1,120 px of content | The same width everywhere |

Rules: one orange button per screen. Cards only for things you can open or tick. No badge, icon or animation without a job.
Motion shows where something came from or went; nothing loops except the glow. Text contrast at least 4.5:1, focus always
visible, targets at least 44 px on phones, everything works with reduced motion.

## 7. Technical architecture
- **Kept as is:** database, planner, coach and its tools, calendar sync, notifications, AI connections, sign-in. No migration.
- **Frame:** `components/shell` holds one list of places (`nav.ts`), a top bar, a phone tab bar. Focused flows (first questions,
  sessions) run without the frame.
- **Pages:** the server file loads data; the view is split by question into small files next to it.
- **Shared parts:** one page header, one session row, one empty state. No page draws its own.
- **Words:** texts stay in `lib/i18n.ts`; the test that finds missing translations also guards the word list above.
- **Shipping:** in stages that make sense on their own, each tested on phone and desktop in both languages.

## 8. How we will know
Existing statistics (Admin) already count these: people who finish a first session within a day; sessions done against planned; people
back in week 2 and week 4; how often "Only 10 minutes" is used. No new tracking is needed.
