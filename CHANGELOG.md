# Changelog

## 3.0: the rebuild (23 December 2026)

Why and how: [docs/product-strategy.md](docs/product-strategy.md), decisions 69 to 91 in [DECISIONS.md](DECISIONS.md).
Addresses, accounts, plans, connected apps and calendars all keep working. No database change.

### New structure and look
- **Four places and one coach**, the same on phone and computer: Today, Plan (was Calendar), Hobbies (was Goals) and Progress (Habits, Stats and Community as tabs). Search, settings, connected apps, theme and sign out are behind your picture.
- **The app looks like the home page:** warm light, big headlines, one black stage for what comes next, one orange button per screen. Light and dark.
- **One word per thing** in English and Russian: hobby, goal, plan, session, step, small habit, coach. Browser tab titles are in your language too.

### First visit
- **See your first week before you sign up** (`/start`): pick a hobby, a goal and your free times, and get the real first week. "Keep this plan" asks for the account and then builds the plan without asking again. It works with e-mail, passkey and Google.
- Demo visitors who keep a plan change nothing in the demo.
- New people get three first steps on Today. The tour starts only when you ask for it.

### Every screen
- **Today:** one answer to "what now?" with Start session and Only have 10 minutes. The week in one panel, small habits, at most one note from the coach.
- **Plan:** list, week and month; one Add session sheet; rare things in a menu. The week opens where your sessions are.
- **Hobbies:** the next session on top, then The path, Skills, and Videos and courses. Archived hobbies can be brought back.
- **Session:** Play is the main button, Next step turns into Finish session at the end. The phone's screen stays on while the timer runs.
- **Progress:** no empty charts, no zeros.
- **Settings:** five groups with their own address; Connected apps leads with sign-in, tokens are for those who need them.

### Plans
- **Own built-in lessons for all ten hobbies**, in English and Russian. Before, six of them started with the same general text.
- **Sessions stay inside the times you marked**, also with a custom date or a busy calendar. When the time runs short, lessons are thinned out evenly and the last one always stays.
- A plan made today no longer starts at an hour that has passed.
- Plans made from ChatGPT or Claude and ten-minute sessions follow the language of your account.

### Fixed
- On phones the tab bar covered the coach's Send button.
- Settings jumped back to the first group after every save.
- A save that failed left the switch looking saved. Now it goes back and says so (habits, notes, language, free time, privacy, connected apps, admin).
- Ticking a habit and leaving at once no longer raises an error in Safari.
- A coach comment touched the clock on the smallest phones.
- On phones the week view opened with tonight's session hidden behind the tab bar.
- In the Russian app, a goal with an English title (a song, for example) got its AI plan in English.
- An interval run was announced as a warm-up on the session screen.
- Finished sessions were too pale to read in the week view.
- "Page not found", "Something went wrong" and the level-up message were in English only.

### Tests
- All browser tests follow the new app, with new ones for the first visit, the four places, settings, failed saves, archive and restore, and every screen in Russian. New unit tests for the kept answers, past hours, free times and the lessons of all ten hobbies.

## Unreleased: premium upgrade

### 1. Tutorials never overflow the screen
- Root cause: tutorial cards sat in a grid with an implicit `auto` column and a nowrap title, so a long AI-written title widened the column past the drawer. Empty `kind`/`source` fields also left a lone "·".
- Every tutorial list (session details, lesson Tutorials tab, goal library, live-coach video) now uses `min-w-0` children, two-line titles that break long words (`wrap-anywhere`), and a meta line that falls back to the site's name.
- Video embeds are `aspect-video w-full max-w-full`; the drawer respects iPhone safe areas when the app is installed.
- Also fixed on the way: Today's header buttons and the goal library filters now wrap at 320px; the phone tab bar flexes instead of using five fixed 64px items; a malformed link can no longer crash the goal library or the OAuth consent page.
- New Playwright test `e2e/overflow.spec.ts` asserts no horizontal overflow at 320, 390, 768 and 1440px (session details, lesson tutorials, goal page). The demo's lesson for today now carries a long real tutorial title, so the worst case is always tested.

### 2. One monochrome icon system instead of emoji
- 71 emoji in 20 files are gone: hobby badges, habit icons, celebrations, medals, greetings, the streak flame, the skill board, the wizard's parts of the day, the landing page and tour texts.
- `lib/icons.ts` + `components/ui/hobby-icon.tsx` are the single registry: 38 icon keys (Lucide line icons, plus a hand-drawn runner and lotus in the same style), keyword detection for custom hobby names in English and Russian, and conversion of emoji saved before this change.
- `<HobbyIcon name value size framed label />` draws the icon in a refined container (hairline border, soft surface, rounded-xl), `aria-hidden` unless labelled. Every Lucide icon in the app now uses one 1.5 stroke.
- Goals and habits now store an icon key in their existing `emoji` column (no destructive schema change; migration `0003_icon_defaults` only changes the column defaults). Older rows are converted when drawn.
- Exports no longer carry emoji: Google Calendar events read "Title · Guitar", ICS files and push reminders likewise. The planner and the coach are told never to use emoji, and any that slip through are stripped.

### 4. Smarter from free time to plan
- **The person's own day.** The server ran on UTC, so at 00:41 in Cyprus Today still said "Next up · Friday". Every date the app shows or acts on now comes from the person's time zone (`server/clock.ts`, `lib/time.ts`, `useToday()` on the client); a brand-new account uses the device's zone from the first page load.
- **Onboarding in 4 steps** (Hobby, Goal, Free time, Session), every step pre-filled and skippable: a goal idea for the chosen hobby, Beginner, 8 weeks, saved free time (or Mon/Wed/Fri evenings), 25 minutes, and as many sessions as free blocks. Inline checks, "Step n of 4". The Playwright test goes from hobby to a built plan in a few taps.
- **Today has one primary action:** "Start today's session (25 min)" with the lesson's arc (warm-up, practice, check, reflect), "Only have 10 minutes", then Up next, the week and the streak. With nothing today it offers 10 minutes or the next session now.
- **Missed sessions move themselves** to the next free slot (inside free time, around other sessions, Google busy times and same-hobby days). Today says so once, calmly, with Change, Skip it (Undo) and Got it. No "missed" labels.
- **Planner:** free-time blocks are drawn on the week grid; dragging onto another session is refused with "Use it" for the next free slot; moving outside free time is allowed with a note; every move, skip and done has Undo. The session sheet checks overlaps as you type. New "Only have 10 minutes" and "Export .ics" buttons.
- **Lessons:** every planned session now has 4 steps (warm-up, main practice, check, reflect), shown as a phase rail. `?quick=10` squeezes any lesson into 10 minutes and keeps the arc. Tutorials are grouped: "For this lesson", then the goal library by level. Finishing offline saves on the device and syncs when back online.
- **Offline today:** the service worker keeps Today and lessons (network first, cached copy offline) and forgets them on sign-out.
- **Loading skeletons** for Today, Calendar, Goals, Habits and Stats.
- **Analytics with no personal data:** a new `hl.event` table (name, numbers and short labels, no user id or text) records onboarding completed, sessions planned, completed, skipped and moved, and coach use. Admin shows "Is the goal met? Last 7 days".
- Database: migration `0004_reschedule_and_events` only adds (the `event` table and two nullable columns on `practice`).
- Tests: unit tests for free-slot finding, overlaps, phases, the 10-minute version and time zones; Playwright for Today's primary action, the 4-step onboarding, the planner's .ics export and 320px overflow.

### 5. AI Coach that acts on screen
- **Free model through the server route:** Groq first (`openai/gpt-oss-120b`), then OpenRouter, Gemini (opt-in) and OpenAI if their keys are set; a busy provider hands over to the next before anything is shown. Keys stay on the server. See README "AI Coach providers".
- **Acts in the app:** highlight, a gliding pointer, open pages, show a lesson (or its 10-minute version), start a floating timer, fill the planner (proposed sessions are drawn as ghost blocks in the week), schedule and reschedule (next free slot by default), create a hobby plan (the New goal form fills itself; you press Build), habits.
- **Confirm before changes, Undo after:** every data change is a proposal in a Confirm bar; Undo puts it all back. The server checks every change again as the signed-in person.
- **Knows the screen:** visible elements carry `data-ai-id`; their ids and labels go with each message, so the coach points at real buttons.
- **Voice:** browser speech recognition or server transcription (switchable), hold-to-talk, hands-free (listens again after each reply), spoken replies, voice language. Without voice support the mic says so and typing works.
- **Polite when busy:** per-person and per-provider limits; when no model can answer, a calm note says when full answers are back and quick actions still work (10 minutes now, plan my week, move or skip the next session, timers, Google Calendar help, opening pages).
- **Safety:** 1,500-character messages, fenced and trimmed context, injection attempts flagged, links shown only for video sites and this app, never invented lessons or links.
- The demo now includes one missed session, which moves itself to the next free slot on the first visit.
- Tests: providers (streaming, tool calls in pieces, 429 hand-over), limits, guards; Playwright for plan-my-week with Confirm and Undo, Cancel, the phone timer and 10-minute lesson, injection attempts, the missed-session move, planner drag with Undo, and a lesson with its timer.

### 3. Design direction: dark-first, scroll-told "How it works"
- Studied the Life OS app (signed in) and its explainer page; patterns written up in `docs/design-brief.md` (one family, semibold, tight tracking, calm grey body, black pills, monochrome icons, scroll-telling). No copy, assets or branding taken.
- The landing page is always dark; the app keeps following the person's theme.
- "How it works" is now five steps told while you scroll (Pick a hobby, Tell us your free time, Get your weekly plan, Practise with your AI coach, Track progress) on a sticky stage with a clickable segmented progress bar. Screen readers get the steps as a list; with reduced motion it is a plain list.
- The hero leads with the core promise: a plan in the free time you really have.
- Type tokens: `--tracking-display`, `--tracking-title`, `--radius-pill`; headings at 600.
- Fixed a hydration mismatch in the streak flame and motion warnings about animating CSS variables.

### TickTick patterns, adapted (see TICKTICK_ANALYSIS.md)
- **Quick add respects free time:** with no time typed, the session goes into your free time; a taken time moves to the nearest free start and the toast says so ("19:00 was taken, so 19:30"); Undo in the toast.
- **Command menu practise actions:** Start my next session, 10 minutes now, Plan my week with the coach. **Ctrl/⌘+/** opens a sheet with every shortcut (modifier keys only, so typing never triggers one).
- **App-icon shortcuts:** long-press the installed app for "Start my next session" or "10 minutes now", through one link, `/lesson/next`.
- **Tiny habits:** one-tap ideas for your own hobbies on the Habits page (two minutes, one page, one sketch), with Undo.

### Quality pass: accessibility, keyboard, performance
- **Contrast (WCAG AA):** light-theme orange is now #c84a12 (4.7:1 with white and as text); dark theme puts dark text on orange fills; faint grey raised in both themes. New `--on-accent` token.
- **Keyboard:** every stop on Today, Planner, Habits and Goals shows a focus ring (text boxes get a ring on their wrapper); hidden-until-hover Start buttons appear on focus; **Alt+arrows move a focused planner session** (15 minutes or a day), listed in the Ctrl+/ sheet.
- **Screen readers:** the coach box on Today has a label; the account button is named by its visible text; scrollable code and comparison tables can be focused; "Start" links say what they start.
- **Performance:** the landing and sign-in headlines are visible from the first paint (no fade-in on the largest element); the code font is no longer preloaded.
- New checks: `e2e/quality.spec.ts` (axe WCAG 2.1 AA on 14 screens at 390 and 1440, console errors and warnings, failed requests, sideways scrolling at 320/390/768/1440) and `e2e/keyboard.spec.ts`.

### Russian on the home and sign-in pages
- Both pages open in the browser's own language, English or Russian, already in the first response from the server. A switch at the top (and in the home page's footer) changes the language at once, keeps what was typed into the form, and is remembered.
- A new account starts in the language the person signed up in. The demo opens in Russian for Russian readers, with its goals, lessons, notes and habits in Russian too. Existing accounts keep their language.
- Every sign-in problem has a Russian text. The tab title, shared links and search results follow the language, and `/?lang=ru` is a link that is always Russian.
- Fixed on the way, in English too: on small phones the headline changed its height with every new hobby word, so the page below jumped; the "+70 XP" badge covered the first letter of the lesson title; the area for short messages had an English name for screen readers in the Russian app.
- The terms and the privacy policy are still in English.
- Tests: `e2e/russian.spec.ts` looks for any English word left on these pages, checks widths from 320 to 1440 px, the switch, sign-up, the demo and shared links; `test/visitor-lang.test.ts` covers choosing the language and the demo's lessons.

### Coach chats: nothing is lost when an answer is cut off
- Pressing Stop, reloading or losing the connection while the coach is answering now keeps everything it had said so far. Before, the unfinished answer disappeared from the saved chat.
- The question is saved before anything else happens, so it is there even when the page reloads at once.

### Full check of the project: what was wrong, and what is better
- **iPhone: a tap no longer throws you back.** Safari cancels files still loading when you leave a page; the self-repair took that for a broken page and reloaded it, which cancelled your tap. It now waits, and stands aside while another page is opening.
- **"Guitar on Friday" stays on Friday.** Quick add and connected AI apps moved a session to the next day when Friday had no free time marked. A named day is kept now, and if it is really full you are told.
- **True numbers.** A 10-minute lesson counts as 10 minutes, not 30. Practice time reads "4 h 35 min" instead of "5 h". Your streak is the same on every page, also beyond 60 days, and the evening reminder uses your own time zone.
- **No more zeros while a page loads.** Statistics arrived saying "0 sessions, streak 0" until its scripts had loaded; the real numbers are there from the start.
- **The welcome tour stays closed.** Closing it and moving on quickly used to bring it back.
- **Your account is yours.** Settings can change your password, sign out other devices and delete the account with everything in it. Before, you had to ask us.
- **Privacy.** Other people see a first name and an initial on the leaderboard, no photo.
- **Signing in** explains what to do when an address already has a password, and asks for a name instead of making one from your address.
- **On a phone:** the whole week of free time fits on screen (Friday to Sunday were cut off), several-day calendar views stay readable, and Continue no longer sticks out of its bar.
- **Faster.** Pages ask the database for less (Today 18 → 12 questions, Statistics 10 → 6, notifications 21 → 11), and a new demo is made in one go instead of two sign-ins and eight database trips one after another.
- **Shared links** show a picture of the app; search engines get a site map and stay out of private pages.
- **Safer:** https is enforced by the browser and other sites cannot frame the app. SECURITY.md is rewritten for this version, with its known limits.
- **Checks that tell the truth.** The uptime check retries before raising an alarm and logs timings; the deploy check waits for the new version to answer, not just any version.
- Updated: Next.js 16.5.3, Better Auth 1.7.31, Tailwind 4.3.5, Motion 15.0.3 and the MCP SDK 1.32.3.
- Tests: `e2e/account.spec.ts`, `e2e/leaving.spec.ts`, `test/people.test.ts`, and named days in `test/slots.test.ts`.

### Fix: the coach stopped answering in Talk mode
- Talking over the coach listened for loudness. On real speakers the coach's own voice counted as the person (system voices play outside the browser's echo cancellation), so it cut itself off and waited, looking like no answer. A second microphone and a second recognition, started on top of each other, made it slower and could fail.
- Now only words interrupt: a cue ("wait", «стоп», «περίμενε») or at least two words of their own that are not in the reply. The coach's words coming back from the speakers, even misheard, are ignored. The same recognition keeps listening after they cut in and sends what they said, so nothing is lost and no second microphone starts. Each listen waits until the last one has let go of the microphone.
- Without the browser's live recognition there is no voice interrupt; tapping the circle still interrupts. On iPhone and iPad it starts switched off (listening while speaking puts the phone's audio in call mode) and can be switched on in Voice settings.
- Measured on the live site: text and voice answers take 0.9 to 3 seconds from the server; nothing on the server had slowed down.
- Tests: `test/talk-activity.test.ts` (echo, misheard echo and word forms never interrupt; cues and their own words do, in three languages), `e2e/talk-interrupt.spec.ts` now plays the coach's echo before the person cuts in.

### Talk over the coach, like a phone call
- **Interrupt by talking.** While the coach speaks in Talk mode, the microphone listens too (with echo cancellation). When you start talking it stops mid-sentence, listens to you and answers the new question. It first measures the room for 0.7 s so its own voice through the speakers does not count as you, and where the browser can recognise speech, words that match what it is saying are ignored as echo. Tapping the circle still interrupts too. Switch it off in Voice settings ("Interrupt the coach by talking over it").
- **It knows it was cut off.** The coach is told which part of its answer you heard, so it answers what you just said instead of repeating itself. Your message is saved as you said it.
- **Goodbye ends the call, not the memory.** Saying "bye", "that's all for today", «пока», «до завтра», «τα λέμε» and similar in Talk mode gets one short goodbye back, then Talk mode ends. The conversation is kept. A new chat also gets the last few messages of the previous one (within 30 days) and a summary of your week in the app, so the coach picks up where you left off.
- Tests: `test/talk-activity.test.ts` (echo detection, goodbyes in three languages, and phrases that only look like one, such as «я пока не знаю»), `e2e/talk-interrupt.spec.ts`.

### Activity log and sign-in history
- Every sign-up, sign-in and sign-out is logged with the method (Google, email, passkey, demo), the device ("Safari on iPhone") and a shortened network address (last part hidden). Pages are logged in batches with time on page, and the actions that change something (finish, skip or move a session, habits, goals, profile, Google Calendar, the coach) are logged by name. Page addresses only, never what people type. Kept 90 days, then removed by a daily job.
- **Settings → Sign-in** lists your recent sign-ins. A sign-in from a new device or network sends you a security notification.
- "Download my data" now includes your activity log and notifications. The privacy page explains the log.

### Admin: automatic for the developer, with statistics, activity and insights
- The developer's Google account opens Admin automatically. The address is stored only as a SHA-256 hash, because the code is public, and it counts only when that session was opened through Google: an email sign-up does not check that the address is yours. More addresses can be added with `ADMIN_EMAILS` on the server.
- Admins get an **Admin** entry in the side menu (the account menu already had one).
- **Statistics:** people, active today, this week and in 30 days, stickiness, coming back after 1 and 7 days, sign-ups and sign-ins per day (30-day bars with a table view), how people sign in, devices, the most used pages (with average time) and actions, plans and habits, the coach (questions, voice, answer time, thumbs, offline answers), and notifications. Demo accounts are counted apart.
- **Activity:** a live feed of everything people do, filtered by person and kind, with demo accounts hidden by default.
- **Insights:** what to improve, worked out from the numbers (people who sign up but never plan, pages people leave quickly, features nobody uses, skipped sessions, a slow or failing coach, how often people interrupt it). **Teach the coach** adds a suggested line to the coach's instructions, editable in AI settings.
- **Notify:** send an announcement to everyone, everyone with demos, or one person.

### Notifications
- The bell now has two parts: **Now** (what needs you today, as before) and **Updates**, which are kept and read on any device: a sign-in from a new device or network, a new level, a finished milestone, a streak of 3, 7, 14, 30, 50, 100, 200 or 365 days, missed sessions moved by the coach, and announcements. New ones pop up as a toast. The bell checks every minute and when you come back to the tab.
- New **Notifications** page with filters (Unread, Security, Achievements, Coach, News) and Mark all read.
- **Settings → Notifications:** choose in-app and push for each kind. Security notifications are always shown in the app. Lesson reminders are push-only and follow the same switch.
- Database: migration `0005_activity_and_notifications` only adds things (two tables and two nullable or defaulted columns). An undo script is in `packages/db/rollback/`.
- Tests: `e2e/notifications.spec.ts` (bell, page, settings kept after a reload, the sign-in list, Admin hidden from non-admins), unit tests for notification texts, preferences, devices, addresses, sign-in methods and the developer check.

### A smarter coach that sounds like a person, in English, Russian and Greek
- **Claude for the coach.** When the server has an `ANTHROPIC_API_KEY`, the coach answers with Claude (`claude-opus-5-5` by default, `ANTHROPIC_MODEL` to change it) through Anthropic's official SDK, ahead of the free providers. Low effort keeps replies quick; a refused answer is retried on a fallback model inside the same call (server-side fallbacks); the rules and tools are cached between rounds. Without the key nothing changes: the free providers answer, then the offline coach.
- **Talks like a person:** natural and warm, matches your tone and length, no filler ("Great question!"), uses your name only now and then.
- **Greek:** messages in Greek are answered in Greek (also mixed with English, like «βάλε guitar αύριο»); replies are read aloud and the mic listens with the Greek voice; Greek is a voice language option. The offline coach still answers in English.
- **Stays on topic:** hobbies, practice, goals, habits, schedule and the app, and in a lesson the lesson's topic. Anything else gets one friendly line and an offer to help with something it can. Clearly illegal or harmful requests (drugs, weapons, breaking into accounts, hurting someone, forgery, minors) are answered with a kind no on the server before any model sees them, in English, Russian or Greek; a model's own refusal gets the same reply and is never passed to another model.
- Tests: `test/guard.test.ts` (the guard catches 16 harmful asks and leaves 11 hobby phrases alone, such as "shooting photos", "knife skills" and «соль»; Greek detection; how chats are handed to Claude), `e2e/coach-scope.spec.ts`.

### Coach chats are saved
- The coach's conversation was lost on every reload. Chats are now saved as they happen: opening the coach brings back the conversation you were in (the app and each lesson keep their own), and New chat starts fresh. Tests: `e2e/chat-history.spec.ts`.

### Faster tab switches
- The main tabs (Today, Calendar, Goals, Habits, Stats) are fetched in full ahead of time, and a tab you just visited comes back from the browser's router cache for 30 seconds; any change refreshes it. The command palette and shortcuts sheet load after the page is ready, not with it. Sign-in already used a signed 5-minute session cookie, so pages do not look the session up in the database.
- Measured on a production build: switching tabs went from 342 ms to 57 ms (first visit) and from 275 ms to 41 ms (back to a tab). Most of the old wait was React holding the loading skeleton for its minimum 300 ms even when the server answered in 15 ms.

### Calendar lines meet
- In the week view the day header sat outside the scrolling grid, so the scrollbar made the grid narrower than the header and the column lines missed each other. The header is now a sticky row inside the same scroller. Test: `e2e/calendar-grid.spec.ts` (columns line up on desktop and phone, and the header stays on top while scrolling).

### The live coach works again, and its comments are about you
- Reported: in a lesson, every question got the same "quick actions" line. On the live server every coach message failed (the AI service sent back an error the app could not read), and a failure that was not "busy" was shown as an error instead of falling back. Now any AI failure before the first word falls back, the reason is read from every error shape and logged, and the AI is not asked again for 2 minutes after a hard refusal.
- In a lesson the coach helps with the step even without the AI: a technique check for the kind of hobby, chords, strumming, rhythm, speed, scales, breathing, posture, pace, stretching, drawing, pronunciation, knife work, memorising, pain and motivation, plus what comes next, with a checklist, metronome or breathing guide on screen. English and Russian.
- Live comments now float around the timer instead of one fixed card: a few at a time, at changing places, new ones every few seconds while the timer runs. They come from your last notes for this goal (and what they point to: pain, speed, buzzing, forgetting, a hard or a good day), how your last sessions went (mood, focused minutes, a long break, slipped sessions), what you asked the coach and its last lesson tip, your streak, goal and the time of day. They react to the lesson too: each new step, halfway, the last 30 seconds, coming back from a pause, the coach's latest answer, a note you write. Tap one to ask the coach about it. The demo's last two lessons have notes, so it shows this from the first visit.
- Tests: `e2e/lesson-cues.spec.ts` (personal, changing, never over the clock or Pause, tap to ask; chords and technique without the AI), `e2e/iphone-lessonfit.spec.ts` (comments clear of the clock from a 568-pt iPhone SE up), `test/technique.test.ts`.

### ChatGPT and other AI apps: Hobby Lifestyle is the calendar
- Reported from ChatGPT: "add fencing to my calendar on 21 December" in a new account ended with ChatGPT offering Google Calendar, because adding a session needed an existing goal. Now `add_session` takes a hobby name in English or Russian (a hobby without a goal gets a simple one), the time is optional (their free time that day, or the nearest free time after a taken one), and the connector tells the AI app that this is the person's hobby calendar (synced to Google Calendar when connected), so it never sends them elsewhere.
- The connector now has a title, our logo and website link (MCP serverInfo icons), and read/write hints on every tool; `create_goal` defaults its deadline to 8 weeks. Test: `e2e/mcp.spec.ts`.

### The coach thinks first, in English and Russian
- Before changing the plan, or when a request could mean several things, the coach asks one short question with 2-4 tappable answers (`ask_choice`); it says so when a request works against the goal, and gives the reason for every proposal.
- Each message is answered in its own language, English or Russian, whatever the app's language; tool labels and proposals follow, replies are read aloud in their language, and Auto voice input listens in the language last used (the server transcriber detects it).
- On a phone, when the coach opens a page, its written reply stays readable as a note with "Open chat".

### Lessons: live cues from the coach
- The lesson screen shows a coach cue under the step that changes about every 20 seconds while the timer runs, matched to the hobby and the phase (warm-up, practice, check, reflect), with a nudge 30 seconds before a step ends. Tap it to ask the coach about the step. English and Russian. Test: `e2e/lesson-cues.spec.ts`.

### Smaller fixes
- Home page: the "Developed by daan1k" pill above the headline is gone (the footer keeps the credit).
- Confetti: one small burst instead of about 540 pieces, never twice within 4 seconds, off with reduced motion; a new goal celebrates once, not twice.
- New goal on a phone: Back, Skip and Continue float above the tab bar instead of hiding under it.
- Lessons say "1 focused minute" (and the right Russian forms).
- Picking a time: a session finished early still holds its slot, and a taken time asked for moves to the nearest free time that day (coach, quick add and AI apps share one rule).

### Safari: no unhandled errors when a page change cuts off a save
- Found by the live iPhone sweep: closing the live tutorial and opening another page at once made Safari report "TypeError: Load failed" (the "tutorial seen" save was cut off and nothing caught it). Background saves (tutorial seen, time zone, the coach's privacy note, the first calendar sync) now fail quietly and try again later; every Undo button says "Could not undo. Try again." if it fails. Test: `e2e/iphone-cutoff.spec.ts`.
- CI's test container allows more demo accounts per hour (`DEMO_PER_HOUR`); the live site keeps 30.

### iPhone pass, Talk mode, light home page
- **Fixed from iPhone screenshots:** the "Put your plan in your calendar" sheet opened half off the screen (the Tailwind 4 `translate` property and the animation's transform both applied); the "Your plan is ready" card squeezed its text into one word per line (now icon and text in a row, button full width below). Both covered by `e2e/mobile-fixes.spec.ts`.
- **Talk mode:** a visible **Talk** button on Today, in the coach (the round button when nothing is typed, and on its first screen) and in Ctrl+K starts a spoken conversation: it listens, answers out loud, and listens again until you end it. One big circle to talk, stop or interrupt; "Type instead" and "End talk". On phones the panel becomes a compact bar so the screen stays visible. The mic beside the text box still only dictates. `e2e/talk.spec.ts` (speech replaced by fakes in headless browsers).
- **Home page:** light again, like a product site, even on a dark device (a `.light` scope; the app still follows your theme). "How it works" is five plain rows of words and a picture instead of a scroll-pinned stage.
- **No more sideways jump between tabs:** the scrollbar's space is always kept (`scrollbar-gutter: stable`), and dialogs no longer add their own compensation. `e2e/no-shift.spec.ts` runs with real scrollbars.
- **iPhone sweep in WebKit** (`e2e/iphone.spec.ts`, iPhone SE, 15 and 15 Pro Max, `IPHONE=1`): text fields are 16 px on touch screens (iOS no longer zooms in on tap); small links have a 32 px tap area; month chips are 24 px tall; the planner's time column is narrower on phones and Export is an icon; the coach header fits at 320 px; toasts sit above the tab bar; page content is visible from the first paint instead of fading in after the JavaScript loads (Today was blank for about a second on an iPhone).

### Live verification and the demo limit
- Deployed through CI and the server timer; the persona walkthrough, axe, console, overflow, keyboard and coach checks were repeated on hobby.daan1k.xyz (`e2e/live.spec.ts`; the other specs run against live with `E2E_BASE_URL`).
- When too many demos come from one network, the demo buttons now say so and offer a free account, instead of "Try again"; a network failure no longer leaves the sign-in page's demo button spinning (`src/lib/demo.ts`).
- Coach tests ask in full sentences so they hold for the rules fallback and for a real model; the Alt+arrow test waits until the planner is interactive.

