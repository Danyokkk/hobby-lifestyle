# Blockers

Things that need a person, a key or an account. Each has a safe fallback already in place.

| # | Blocker | Why I could not do it | Safe fallback in place | What to do |
| --- | --- | --- | --- | --- |
| 1 | No AI key on the server (`GROQ_API_KEY`, or `OPENROUTER_API_KEY`) | Getting one needs a provider account; no sign-ups or credentials by rule | The coach answers through quick actions (10 minutes now, plan my week, move/skip the next session, timers, opening pages, Google Calendar help) and says it is in a lighter mode | Create a free Groq key at console.groq.com and put `GROQ_API_KEY=` in the server's `.env`, then restart the container. No code change. |
| 2 | Server speech-to-text without a key | Same as 1 | The browser's own speech recognition (Chrome, Edge, Safari); without it, the mic says so and typing works | The same Groq key turns on Whisper transcription. |
| 3 | TickTick's logged-in screens were not studied | No accounts by rule | Analysis from public pages and the help center; the gaps are listed in `TICKTICK_ANALYSIS.md` | Optional: someone with an account can check onboarding, Today/Next 7 days and the overdue flow. |
| 4 | Claude in Chrome was not connected | The extension did not answer (two tries) | The built-in browser pane was used for the references, TickTick and live checks | None. |
