# Quality log

Persona walkthroughs at 390 px and 1440 px (Playwright, local dev server with the demo account, no AI key, so
the coach used its quick actions). P0 = broken, P1 = confusing or slow, P2 = polish.

## Personas
| Persona | What they did | Result |
| --- | --- | --- |
| Newcomer | Landing page → "Try the live demo", or the 4-step wizard (hobby, goal, free time, plan) | First plan in **5.4 s** after picking a hobby (built-in plan; the AI plan streams on the live site). Every step has a sensible default, so Continue works straight away. |
| Busy parent, 20 free minutes a day | Wizard with 20-minute sessions, "Only have 10 minutes" on Today and in the planner, quick add with no time | 10-minute version is one tap from Today. Missed sessions move themselves with a calm note. Quick add with no time typed goes into their free time. |
| Student | Quick add in plain words, planner drag, Ctrl+K | "Guitar tomorrow 7pm 25 min" plans it; a taken time moves to the next free start; Undo in the toast. |
| 60+, not technical | Today, start a lesson, habits | One big primary button. Text contrast now meets 4.5:1 in both themes. Tiny-habit ideas are one tap. Plain words, no jargon. |
| Keyboard only | Tab through Today, Planner, Habits, Goals; start a lesson; move a session | Every stop shows a focus ring. Enter starts today's session. Alt+arrows move a planner session. Ctrl+K, Ctrl+J and Ctrl+/ work everywhere. |
| Screen reader | axe on 14 screens; labels; live regions | No serious or critical axe findings. "How it works" is read as a list. The Confirm bar is a polite live region. The coach timer has role="timer". |

## Pass 1: issues found and fixed
| Pri | Issue | Fix |
| --- | --- | --- |
| P0 | Coach "move my next session" did nothing when the next free slot was its own time | The current slot and same-hobby days are excluded; rules fallback reports what happened |
| P1 | Quick add booked on top of other sessions and ignored free time (default 18:30) | No time → free time; taken time → next free start, said in the toast; Undo |
| P1 | "Plan my week" ghost blocks drawn in a week that was not on screen | The planner opens on the week of the first proposed session |
| P1 | The 10-minute chip was hidden on phones | Short "10′" chip on phones, full label from 640 px |
| P1 | Hydration error in the streak flame (console error on the landing) | Render like the server until hydrated |
| P1 | Motion warnings about animating CSS variables (console) | Real colours for the nav; class-based colour for the free-time grid |
| P1 | Text contrast below 4.5:1 (faint grey, orange text, white on orange) | New tokens: accent #c84a12 in light, dark text on orange in dark, faint #6b6b6b / #8a8a8a |
| P1 | No visible focus on quick add and the coach box; Start buttons hidden until hover | `.field-ring` wrapper ring; Start appears on focus |
| P1 | Coach box on Today had no label | aria-label "Message to your coach" |
| P1 | Demo cap (30/hour) blocked the local test run | 1000/hour in development; 30 in production |
| P2 | Account button's name did not contain its visible text | Named by its visible text |
| P2 | Scrollable code and comparison table not reachable by keyboard | Focusable, labelled regions |
| P2 | "Start" link text said nothing about what it starts | Hidden suffix with the session title |
| P2 | Landing and sign-in Largest Contentful Paint waited for a fade-in | Headlines visible from first paint; code font not preloaded |
| P2 | Coach header showed "⌘J" on phones and Windows | Ctrl+J or ⌘J by platform, hidden on touch screens |

## Pass 2: full re-check (all green)
- Type-check, lint (0 warnings), unit tests 91/91, Playwright 30 passed (2 skipped: screenshot capture runs only on request).
- axe WCAG 2.1 AA, serious or critical: **0** on 14 screens × 2 widths.
- Console errors or warnings: **0**. Failed requests: **0**. Sideways scrolling at 320/390/768/1440: **none**.
- Lighthouse mobile (production build, local): landing 90/100/100/100, sign-in 90/100/100/100, Today 99/100/100/100,
  Planner 92/100/100/100, Habits 99/100/100/100, Goals 100/100/100/100, Stats 99/100/100/100, Lesson 98/100/100/100
  (performance / accessibility / best practices / SEO).
- No P0 or P1 found.

## Pass 3: live site (hobby.daan1k.xyz, after deploy of 554883c)
- Persona walkthrough at 390 and 1440 px (`e2e/live.spec.ts`): **0** console errors or warnings, **0** failed
  requests, no sideways scrolling. Before/after screenshots in `docs/screenshots/live/`.
- Quality bar against live (`E2E_BASE_URL`): axe **0** serious or critical on 14 screens × 2 widths; 0 console
  problems; no overflow at 320/390/768/1440. TickTick adoptions 4/4. Keyboard 6/6.
- Coach on live runs a **real model**: it calls tools, proposes a move that waits for Confirm, answers in Russian
  when asked in Russian, and refuses an outside link. Coach specs 5/5 on live.
- Lighthouse mobile on live: landing **99/100/100/100** (LCP 1.9 s), sign-in **100/100/100/100** (LCP 1.3 s).
- Time to first plan on live: **28.1 s** from opening the wizard to "Your plan is ready", with the real model
  writing the plan (7.2 s locally with the built-in plan). The bar is 2 minutes.
- After the follow-up deploy (28774c4) the demo-limit message is live.

| Pri | Issue found on live | Fix |
| --- | --- | --- |
| P2 | Two coach tests used short phrases that a real model reasonably answers with a question | Tests ask in full sentences; works with the rules fallback and the model |
| P2 | Alt+arrow test pressed keys before the live planner was interactive | Waits for the page to settle (the feature itself worked) |
| P2 | After many demos from one network, the button said "Try again", which fails for up to an hour; the sign-in page's demo button could spin forever without a connection | Says why and offers a free account; network errors handled (`src/lib/demo.ts`, new test) |

No P0 or P1 on live. Passes 2 and 3 are the two consecutive clean passes.

## Pass 12: the rebuild (version 3)
Before: every screen of the old app was measured on phone and desktop (see [docs/product-strategy.md](docs/product-strategy.md)).
Today had 47 to 53 things to tap and was almost four phone screens long.

| Pri | Issue found while testing the new app | Fix |
| --- | --- | --- |
| P0 | On phones the tab bar covered the coach's Send button | Floating layers live beside the page, not inside it |
| P1 | Settings jumped back to the first group after every save | Groups have their own address, kept through a save |
| P1 | After keeping a plan and signing up, the questions came back once the plan was built | The answers are held until the page is left |
| P1 | Sessions could land on days nobody marked (custom date, busy calendar), although the page says they never do | The marked times are kept; lessons are thinned out evenly instead |
| P1 | A save that failed left the switch looking saved | It goes back and says so |
| P1 | Six of the ten hobbies on the first screen began with the same general text; only two had Russian lessons | Own lessons for all ten, in both languages |
| P1 | The phone's screen went dark in the middle of a session | It stays on while the timer runs |
| P2 | An interval run was announced as a warm-up | The second of four steps is always the practice |
| P2 | Ten-minute sessions and plans made from other AI apps were in English in a Russian account | They follow the account's language |
| P2 | Week view: finished sessions too pale; day names read twice by screen readers | Own background; one spoken name per day |
| P2 | Safari: an unhandled error when a habit was ticked and the page left at once | Caught, and put back if it was not saved |
| P2 | Phones: the week opened with tonight's session behind the tab bar | It opens where the session can be seen; new test |
| P2 | iPhone SE: a coach comment touched the clock | Its label is hidden on short screens |
| P2 | Browser tab titles, the error pages and the level-up message were English in the Russian app | Translated; a test now fails on any pop-up message that skips the translation |

Results, on a local production build with its own database:
- Types and lint clean, 142 unit tests.
- Full Chrome suite: 81 tests. In the last full run 79 passed; two ran out of time while the computer was busy with other programs, and passed 3 of 3 when repeated alone. In the full run before it, all passed.
- After the last change (where the week opens on a phone) the plan, flow, phone and layout tests ran again: 18 of 18.
- iPhone sweep in WebKit, strict: 5 of 5, no findings, no console errors.
- Every screen was also looked at in English and Russian, light and dark, on a phone and on a computer.

Not checked: Google sign-in and passkeys (they need a person), the real AI (no key here), sound and voice on real
devices.

## Pass 11: Russian on the home and sign-in pages
| Pri | Issue | Fix |
| --- | --- | --- |
| P1 | Visitors met English only, and a new account or demo always opened in English | Both pages, new accounts and the demo follow the visitor's language; a switch at the top |
| P1 | An answer cut off by Stop, a reload or a lost connection was not saved; a question could be missing right after a reload | The question is saved first; the words already said are kept |
| P2 | Small phones: the headline changed its height with each hobby word, so the page jumped (in English at 320 px too) | Every word gets its own line where the longest one does not fit |
| P2 | A link in Russian followed by a quick tap on "Sign in" opened it in English | The language is kept before the first paint |
| P2 | Tablets: the longer Russian menu pushed the start button off the screen | The menu shows from 1024 px in Russian |
| P2 | Screen readers: "Notifications" in English in the Russian app; the switch's spoken name did not match its text | Both follow the language and the visible text |
| P3 | The "+70 XP" badge covered the first letter of the lesson title | Moved to the bottom edge |

Results, on a local production build:
- Types and lint clean, 132 unit tests, iPhone sweep 5 of 5.
- Full Chrome suite: 67 passed, 4 skipped, 3 failed. Two of the three were real (the switch's spoken name, the chat after a reload) and are fixed above; the third (keyboard focus in the calendar) ran out of time on a computer short of memory and passed when repeated.
- After the fixes the home, sign-in, account, coach, lesson, keyboard and quality tests ran again: 45 of 47 passed in groups. The last two pass when run alone. Changing the password waited more than 12 seconds because checking one took 6.7 seconds on the busy computer (about half a second on the live server). The technique check pressed Enter while the last answer was still being saved; the test now presses it again, as a person would.
- Cut-off answers were also checked with a slow stand-in for the AI: after 3 and after 12 words, exactly those words were in the saved chat, and the request to the AI stopped.

## Pass 10: the whole project, live and in code
| Pri | Issue | Fix |
| --- | --- | --- |
| P0 | iPhone: leaving a page while files were loading could reload it and cancel the tap (self-repair mistook cancelled files for missing ones) | Waits, and stands aside while another page opens; new test fails on the old version |
| P1 | "Guitar on Friday" landed on Saturday when Friday had no free time marked (quick add and connected AI apps) | A named day is kept; it moves only when full, and says so |
| P1 | New goal and Settings on a phone: Friday to Sunday of the free-time grid were off screen | The whole week fits at 320 px and up |
| P1 | The leaderboard showed full names and photos, also to demo visitors, although Settings promised less | First name and initial, no photo |
| P1 | A 10-minute lesson counted as 30; 4 h 35 min was shown as 5 h; the streak differed by page and stopped at 60 days in the header | Real minutes, one streak calculation for all pages |
| P1 | No way to change a password, sign out other devices or delete the account | All three in Settings |
| P1 | Statistics showed 0 for every number until the scripts had loaded | Real numbers in the first paint; they count up only when you switch tabs |
| P2 | The welcome tour came back if the next page cut off the save | Remembered on the device too |
| P2 | The evening streak reminder used the server's day, not the person's | Uses their time zone |
| P2 | No security headers, site map or share picture; SECURITY.md described the old version | Added; rewritten with the known limits |
| P2 | The deploy check passed on the old version, and the uptime check failed on one bad connection | Waits for the new build; retries for 5 minutes |
| Open | Outside checks sometimes cannot open a secure connection since 14 December | Needs the server's logs (BLOCKERS 9) |

Checks on the production build: type check and lint clean; unit tests 126/126; Chrome suite 62 of 63 on the full run, and the last one (chat history, a 6-second limit while the computer was at full load) 3 of 3 when repeated; iPhone sweep 5/5. Deleting an account left no rows behind in any table. 

On the live site after the deploy: the new tests 7/7; security headers, site map and share picture in place; statistics filled in from the first paint; no photos of other people on the leaderboard. A demo is made in about 1.5 s (2.8 s before), 8 visits to Today at once finish in 1.7 s (2.4 s before), and single pages answer in 0.3 to 0.5 s, about as before.

## Pass 9: "the coach doesn't answer, or takes very long" (reported after pass 8)
| Pri | Issue | Fix |
| --- | --- | --- |
| P0 | In Talk mode the coach's own voice from the speakers counted as the person talking over it: it cut itself off and waited | Only recognised words interrupt; the coach's own words (also misheard) are ignored |
| P1 | After cutting in, a second microphone and recognition started while the first was still stopping: words lost, sometimes nothing heard | The same recognition takes down what they say; each listen waits for the last to let go |
| P1 | A false cut-in sent near-silence to be written down, giving no answer or a wrong one | The handed-over microphone is gone; the normal listen works as before pass 8 |

Measured on the live site before the fix: the server answered text and voice in 0.9 to 3 s with no errors, the panel opened in 32 ms with no long tasks. Checks after the fix: type check and lint clean; unit tests 120/120; talk, interruption and coach Playwright tests 9/9.

## Pass 8: talking over the coach, activity log, admin and notifications
| Pri | Issue | Fix |
| --- | --- | --- |
| P1 | Admin "Active today" counted demo accounts while every other figure left them out | Active today, this week and in 30 days count real people; demos shown apart |
| P1 | The first page tracker logged two rows for each visit | One row per visit with its time; a tab that comes back continues the visit |
| P2 | Safari can close a tab without a visibility change, losing the last page's time | Pages are also sent on `pagehide` |
| P2 | A sign-in from this computer showed "0000:0000:0000::x" instead of "local" | The full written-out loopback address is recognised |
| P2 | The activity filters were updated during render (React rule) | Updated in an effect |
| P2 | "Admin" was added twice to the Russian dictionary | The existing translation kept |

Checks after the fixes, on the dev server: type check and lint clean; unit tests 118/118; Chrome suite 48 passed and 2 opt-in specs skipped with 3 workers. The 2 that timed out under that load (onboarding, lesson coach) passed when run alone. Admin statistics, activity, insights and notify, the bell, the Notifications page and the Settings sections were checked by hand in Chrome with 0 page errors.

## Pass 7: final polish checkpoint (coach, speed, calendar, chat history)
| Pri | Issue | Fix |
| --- | --- | --- |
| P1 | Week calendar: the day header's column lines did not meet the grid's (the grid's scrollbar made it narrower) | Header is a sticky row inside the same scroller; test on desktop and phone |
| P1 | The coach's chat was gone after every reload or page change | Saved as it happens; the app and each lesson reopen their own conversation |
| P1 | Every tab switch took about 340 ms although the server answered in about 15 ms (React holds a skeleton for at least 300 ms) | Main tabs prefetched in full, visited tabs cached for 30 s: 57 ms first visit, 41 ms back |
| P2 | Nothing stopped clearly illegal requests before the model; small free models could drift off-topic | Server-side guard in English, Russian and Greek; topic rules in the coach's instructions; a model's refusal is final |
| P2 | Greek messages were answered in English and read aloud with an English voice | Greek replies, Greek voice for speech and listening, Greek in the voice settings |

Checks after the fixes, on a local production build: unit tests 109/109; Chrome suite 50 passed (4 opt-in live and screenshot specs skipped), including axe WCAG 2.1 AA and keyboard checks; strict iPhone sweep (SE, 15, 15 Pro Max): **0** findings, **0** console errors. First paint 100 ms, script at load 360 KB (was 378 KB).

## Pass 6: the live coach (reported from a lesson)
| Pri | Issue | Fix |
| --- | --- | --- |
| P0 | Live: every coach message failed ("The AI could not answer."), in lessons and everywhere else | Every error shape read and logged; any failure before the first word falls back to the offline coach |
| P0 | In a lesson, every question got the same generic quick-actions line | Lesson help without the AI: technique checks, chords, rhythm, breathing and more, with a visual |
| P1 | Live cues were one fixed card, the same for everyone | Comments float around the timer, change as you practise, built from your notes, chats and progress |
| P1 | The cue card's accessible name did not match its text (failed the accessibility check in CI) | Comments are named by their visible text |

## Pass 5: from ChatGPT, the pitch recording and the live sweep
| Pri | Issue | Fix |
| --- | --- | --- |
| P0 | ChatGPT could not add "fencing on 21 December" in a new account and offered Google Calendar instead | add_session by hobby name (goal created if needed), optional time, server instructions, logo |
| P1 | Safari: unhandled "Load failed" when a page change cut off a background save | Background saves catch it; Undo says when it fails (confirmed fixed live) |
| P1 | New goal on a phone: Back, Skip and Continue under the tab bar | They float above it |
| P1 | On a phone the coach's reply vanished when it opened a page | Reply note with Open chat |
| P1 | The coach offered a time that a finished session still held; a taken time jumped to "from now" | Finished sessions hold their slot; nearest free time after the one asked for |
| P2 | "1 focused minutes"; too much confetti (twice after a new goal) | Singular and Russian plurals; one small burst with a cooldown |
| P2 | Home page subtitle and buttons blank until scripts ran on a slow phone | Visible from the first paint |
| Open | A React hydration warning on Today, about 1 sweep in 8, local dev server only (the warning does not exist in production builds) | Not reproduced in 30 reloads or 8 more sweeps; the sweep now keeps its full text to find the element |

Sweep after the fixes: iPhone SE, 15 and 15 Pro Max: **0** findings, **0** console errors; the lesson screen fits from 568 pt up.

## Pass 4: iPhone (reported from a real iPhone, then a WebKit sweep)
| Pri | Issue | Fix |
| --- | --- | --- |
| P0 | Calendar sheet after a new plan opened half off the screen on phones | Only the animation positions it; test at 375/393/430 px |
| P1 | "Your plan is ready" text squeezed to one word per line | Icon and text in a row, full-width button below |
| P1 | No obvious way to have a spoken conversation with the coach | Talk mode with a visible Talk button |
| P1 | Content jumped sideways when switching tabs (scrollbar) | Scrollbar space always kept; dialogs do not shift |
| P1 | iOS zoomed the page in when a 14–15 px text field was tapped | 16 px fields on touch screens |
| P1 | Today blank for about a second on an iPhone (content faded in only after JavaScript) | Visible from the first paint |
| P2 | Small links and chips under 24 px tall; coach header wrapped at 320 px; toasts behind the tab bar | 32 px tap areas, 24 px chips, tighter header, toasts above the tab bar |

WebKit sweep after the fixes: iPhone SE, 15 and 15 Pro Max, 19 screens each: **0** sideways scrolling, **0** small fields,
**0** tap targets under 24 px, **0** console errors. Chrome suite: 39 passed. Screenshots in `docs/screenshots/iphone/`.

## Taps for common tasks (from Today, version 3)
| Task | Taps |
| --- | --- |
| Start today's session | **1** (Start session) |
| Only 10 minutes | **1** (Only have 10 minutes) |
| Finish a session | 1 on its last step |
| Move a session | 1 drag in Plan, or ask the coach and confirm (2) |
| Add a session | 3: Plan, Add session, Add session; day and time are picked from your free time |
| Plan the week | ask the coach and confirm (2) |
| Tick a small habit | **1** |
| See your first week as a visitor | 4 from the home page: Start free, a hobby, Continue, Build my plan |
| Add another hobby | 5: Hobbies, New hobby, a hobby, Continue, Build my plan |
