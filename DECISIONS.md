# Decisions

Choices made without asking, with the reason for each (the final pass was autonomous by request).

| # | Decision | Why |
| --- | --- | --- |
| 1 | Groq (`openai/gpt-oss-120b`) is the coach's default model, OpenRouter's free Gemma next, Gemini only when `AI_ALLOW_GEMINI=1`, OpenAI when its key exists. | Groq's free tier has the best mix of tool calling, streaming, speed and daily allowance with no card. Gemini's free tier may train on prompts and is unavailable in the EEA/UK/CH, so it is opt-in. |
| 2 | Without any AI key the coach answers through rules (quick actions) and says it is in a lighter mode. | The app must work for everyone even when every free tier is spent; no paid services. |
| 3 | Every coach action that changes data is a proposal with Confirm, then Undo for 10 seconds. MCP/REST keep acting immediately. | People should never be surprised by a change; external AI clients already confirm on their side. |
| 4 | "Move my next session" without a time picks the next free slot that is not its current one and not on a day with the same hobby. | "Move" means somewhere else; two sessions of one hobby on a day is worse than a later day. |
| 5 | Plan-my-week proposals open the planner on the week of the first proposed session. | Ghost blocks are only useful where you can see them. |
| 6 | The 10-minute chip in lessons shows "10′" on phones, the full label from 640px. | Visible on every screen without crowding the lesson header. |
| 7 | One in-memory limiter (`server/ai/limits.ts`) for the coach and the public doors; the demo cap is 30/hour in production, 1000 in development. | One process serves the app; tests open many demo accounts. |
| 8 | Claude in Chrome was not connected (two retries), so the built-in browser pane was used for the design references and TickTick. | The user signed in to the reference app in the pane and asked for verification there. |
| 9 | The landing page is always dark; the app follows the person's theme. | The brief asks for dark-first; forcing dark inside the app would ignore people who chose light. |
| 10 | "How it works" uses a sticky stage driven by scroll, not scroll-jacking; the segmented bar is buttons that scroll to each step. | Native scrolling stays intact (keyboard, trackpads, screen readers); reduced motion gets a plain list. |
| 11 | TickTick was studied from public pages only; logged-in screens are listed as gaps. | No accounts or credentials, by rule. |
| 12 | Kept the existing quick-add parser and fixed what it got wrong for us (no time = free time, never on top of another session, Undo) instead of a new parser. | It already had tests and highlighting; a second parser would be clutter. |
| 13 | Skipped lists, tags, filters, Kanban, matrix, timeline, constant reminders and 40+ themes. | We are a hobby planner; each would add clutter for the people we serve. |
| 14 | Shortcuts use Ctrl/⌘ only (K, J, /), no single-letter keys. | Single-key shortcuts fire while screen-reader and voice users type (WCAG 2.1.4). |
| 15 | Home-screen "widgets" are app-icon shortcuts to `/lesson/next`. | A PWA has no native widgets; shortcuts give the same one-tap start. |
| 16 | Light-theme accent darkened from #ee6a35 to #c84a12; dark theme keeps the bright orange with dark text on fills. | #ee6a35 fails 4.5:1 both as text on white and under white text; the brief requires 4.5:1. The logo and celebrations keep the bright orange (decorative). |
| 17 | Lighthouse for signed-in pages was run through a Chrome profile signed in to a demo account. | Lighthouse ignores injected Cookie headers; a real session is the honest measurement. |
| 18 | Kept motion's full bundle; landing and sign-in sit at 90 for mobile performance. | Switching every animation to the lazy bundle is a wide refactor; logged in REMAINING.md as the next performance step. |
| 19 | Deployed by merging the reviewed branch into `main` through a pull request once CI passed; no force-push, no manual server steps. | The project's own pipeline: CI on `main`, then the server timer builds and rolls back on failure. |
| 20 | Live checks used the public "Try the live demo" button (temporary demo accounts, removed after 7 days). | No credentials by rule; demo accounts hold no personal data. |
| 21 | Kept the production demo limit at 30 per hour per network, and made hitting it explain itself. | My own live test runs hit it: the limit works, but "Try again" was misleading for an hour-long wait. |
| 22 | The home page is always light (TickTick-style product page); the app keeps following the device or chosen theme. | The person asked for the previous light home page "in TickTick style"; product sites are light, while the app is used daily, often at night. |
| 23 | Kept the free-time headline and the five "How it works" steps; brought back the light look and replaced the scroll-pinned stage with plain alternating rows. | The look was the request; the words carry the product promise. Plain rows are simpler and work the same everywhere. |
| 24 | Talk mode is a separate button from the dictation mic (the round button in an empty text box, like common voice assistants). | "Talk" means a conversation, not voice-to-text; both stay available. |
| 25 | While talking, the coach panel is a compact bar and does not close when the coach acts on screen. | You keep talking while you see what it points at. |
| 26 | Page entrances move into place but never start invisible. | Server-rendered pages must show content before JavaScript loads; WebKit showed Today blank for about a second. |
| 27 | `scrollbar-gutter: stable` on the page, with dialog scroll-lock compensation turned off. | Removes the 15 px jump between short and long pages on Windows without affecting phones or Macs. |
| 28 | The iPhone sweep uses Playwright's WebKit as a separate project that runs only with `IPHONE=1`. | Safari's engine catches iOS-only issues; CI stays on Chromium and unchanged. |
| 29 | AI apps add a session by hobby name; a hobby without a goal gets a simple goal (no lesson plan, 12 weeks, source "imported"). | A reminder like "fencing on 21 December" must work in one step in a new account; a full AI plan is only created when they ask to learn the hobby. |
| 30 | The MCP server sends instructions saying it is the person's hobby calendar and that sessions reach Google Calendar through it. | ChatGPT offered its own Google Calendar connector instead of ours; the instructions are where an AI app learns what a server is for. |
| 31 | The coach asks before changing anything unclear, with tappable answers, and answers in the language of each message (English or Russian). | Requested: analyse and ask instead of acting at once, and both languages; tappable answers keep asking quick on a phone and in voice. |
| 32 | Live lesson cues are a fixed, hand-written set per hobby family and phase, not AI-generated; tapping one asks the AI coach. | Instant, free and reliable every few seconds; the AI is used when the person wants more. |
| 33 | Confetti: one small burst per big moment, with a 4-second cooldown. | It covered the screen and fired twice in a row after a new goal. |
| 34 | Any AI failure before the first word falls back to the offline coach (a hard refusal rests that provider for 2 minutes); the reason goes to the server log and the notice. | One unreadable OpenAI error took the whole coach down; a useful offline answer is always better than an error, and the reason makes the next failure quick to fix. |
| 35 | Live lesson comments are built from the person's own data on the server (notes, moods, focus, chats, streak, goal) with fixed rules, not by the AI. | Instant and free on every lesson open, and they still work when the AI is down, which is exactly when the lesson needs them most. |
| 36 | Comments float at changing places around the timer, at most 2 on a phone (never two in one row) and 3 on a wide screen, compact on screens under 640 pt. | Requested "spread around the timer, not fixed"; the limits keep the clock and controls clear on every iPhone. |
