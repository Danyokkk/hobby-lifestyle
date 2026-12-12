# TickTick analysis (December 2026)

What a mature to-do and calendar app does well, and what a hobby planner with an AI coach should take
from it. Patterns and ideas only: no code, copy, branding or assets.

## How this was studied
- Read in the built-in browser pane (Claude in Chrome was not connected): the home page, the features
  page, pricing (`/about/upgrade`), the Productivity Hub articles on the AI Assistant and Pomodoro, and the
  help center's Design Principles, Task, Smart Recognition and Habit Tracker pages.
- Screenshots at desktop and phone width (in the session's scratchpad).
- **Gaps:** no account was created and nothing that needs a sign-in was opened, so the logged-in
  onboarding, real empty states, the Today/Next 7 days lists, the overdue flow, the command menu keys and the
  in-app habit set-up were not seen first-hand. The public pages do not describe them. The analysis below
  uses what the public pages say.

## Feature matrix

| Area | TickTick | Hobby Lifestyle (after this pass) | Verdict |
| --- | --- | --- | --- |
| Onboarding | Sign up, then an empty inbox; the product is learned by using it | A 4-step wizard (hobby, level, free time, plan) gives a first plan in under 2 minutes; a demo account in one tap | Keep ours |
| Quick add in plain words | Smart Recognition picks out dates and times while you type, the nearest valid time wins, the date can be stripped from the title | Quick add on Today and in the planner: hobby, day, time and length light up as you type; **no time typed goes into your free time; a taken time moves to the next free start and says so; Undo** | Adopted, adapted to free time |
| Today / Next 7 days | Smart lists | Today with one primary action; the week planner | Have it |
| Calendar views | Year/month/week/day/agenda/multi-day (Premium) | Day, week, month, agenda; drag to move; free time drawn in | Have it |
| Drag everywhere | Long-press and drag in lists, calendar and matrix | Drag in the planner, with Undo | Have it |
| Reminders, recurrence | Several alerts, constant reminder, daily planning reminder, custom repeat rules | Session reminders (push), weekly plan repeats by itself | Skip constant reminder (it nags) |
| Pomodoro / focus | 25-minute focus, linked to a task, focus stats | Lesson mode: phases with a timer, a coach timer, minutes in Stats | Have it |
| Habits | Library, flexible check-ins, statistics, "mini habit" advice (2 pages a day) | Habits with streaks and heatmaps; **one-tap tiny habits for your own hobbies, with Undo** | Adopted (tiny habits) |
| Countdown | Birthdays, exams, deadlines | Days left on every goal (Today, Goals, the bell) | Have it |
| Filters, tags, priorities | Smart filters | Not needed: few goals, one plan | Skip |
| Shortcuts and command menu | Shortcuts plus a command menu | Ctrl/⌘K command menu; **practise actions in it (next session, 10 minutes now, plan my week); Ctrl+/ shortcuts sheet; modifier keys only** | Adopted |
| List / Kanban / Timeline / Matrix | Six views | One planner and a skill board | Skip (overload) |
| AI voice capture, assistant | Voice to several tasks; assistant acts, you review afterwards | The coach acts on screen; **changes are proposals you confirm, then Undo** | Deliberately different |
| Themes | 40+ (Premium) | Light, dark, system; dark-first landing | Skip |
| Widgets | Home-screen widgets | **App-icon shortcuts: "Start my next session", "10 minutes now"** (`/lesson/next`) | Adapted |
| Sync | Real time on every device | Server-backed, offline queue, Google Calendar both ways | Have it |
| Microcopy | Friendly, careful about confusing times (12:30 AM) | Plain words, 24-hour times, "Ten minutes still counts" | Have it |
| Restraint | No splash ads, no unremovable red dots | No ads, badge only for what needs you | Have it |
| Choose your features | Hide or reorder tabs | A short navigation by design | Skip (we cut instead) |

## What makes TickTick simple
- **Capture first.** Typing a line is the main action; parsing does the rest.
- **The nearest sensible guess.** Ambiguous times resolve to the next valid one, so people rarely fix anything.
- **Less on the detail page.** Its design principles say they removed buttons people did not need.
- **Direct manipulation.** Long-press and drag works the same in every view.
- **Restraint.** No splash ads and no badges you cannot clear.

## Where it is overloaded
- Six views, 40+ themes, smart filters, tags, priorities, a matrix, sticky notes and timelines are too much
  for someone who wants to practise guitar three evenings a week.
- A long free-versus-Premium table with caps on lists, tasks, habits and reminders.
- AI in four places (voice capture, assistant, recording summaries, automation) with no single home.
- The assistant changes things first and asks you to review afterwards.

## Adopt, adapt, skip

**Adopted**
1. Quick add in plain words with live highlighting (we had the parser; now it respects free time, never
   books on top of another session, and offers Undo).
2. Command menu practise actions and a shortcuts sheet.
3. Tiny habits ("mini habits"): one-tap suggestions for your own hobbies.

**Adapted**
4. Widgets → app-icon shortcuts and a single `/lesson/next` link (no native widget in a PWA).
5. Nearest valid time → applied when quick add has no date; "at 7" means the evening.
6. Daily planning reminder → the missed-session auto-move and the coach's "plan my week" already do this
   job without another notification.

**Skipped, on purpose**
- Lists, tags, priorities, filters, Kanban, Eisenhower matrix, timeline, sticky notes: we are a hobby
  planner, not a general to-do app.
- Constant reminders: they nag, and missed sessions already move themselves.
- 40+ themes and feature toggles: we keep the product small instead.
- Collaboration and shared lists: out of scope for personal practice.

## Where we deliberately differ
- **Free time first.** Sessions only go where you said you are free, and quick add follows the same rule.
- **Confirm before change.** The coach proposes, you confirm, and you can undo.
- **One plan per hobby, made for you.** A curriculum with lessons, not a list you fill in yourself.
- **Free, without caps.** No Premium table; AI runs on free tiers with polite limits.
