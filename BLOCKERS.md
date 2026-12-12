# Blockers

Things that need a person, a key or an account. Each has a safe fallback already in place.

| # | Blocker | Why I could not do it | Safe fallback in place | What to do |
| --- | --- | --- | --- | --- |
| 1 | No AI key on this computer, so local tests run the coach's rules fallback | Getting one needs a provider account; no sign-ups or credentials by rule | Local tests cover the quick actions; the live site **has** a key, and the coach was checked there with a real model (tools, Confirm, Russian, a refused outside link) | Optional: put a free `GROQ_API_KEY` in the local `.env` to test free-form answers locally. |
| 2 | Microphone flows cannot run in headless tests | Browsers need a real microphone and a person's permission | Unit tests cover the fallbacks (server transcription, the browser's own recognition, typing) | Check once on a phone. |
| 3 | TickTick's logged-in screens were not studied | No accounts by rule | Analysis from public pages and the help center; the gaps are listed in `TICKTICK_ANALYSIS.md` | Optional: someone with an account can check onboarding, Today/Next 7 days and the overdue flow. |
| 4 | Claude in Chrome was not connected | The extension did not answer (two tries) | The built-in browser pane was used for the references, TickTick and live checks | None. |
| 5 | The coach is not on Claude yet | Claude is a paid API, and keys are never created or entered here | The code is in place and tested; without the key the free providers answer, then the offline coach | Optional: add `ANTHROPIC_API_KEY` (and, if wanted, `ANTHROPIC_MODEL`, default `claude-opus-5-5`) to the server's environment file and restart. The coach then answers with Claude first. |
| 6 | Talking over the coach has not been tried on a real phone or laptop | Headless browsers have no microphone or speakers, so the test fakes the recognition, including the coach's echo | Only words interrupt, the coach's own words are ignored, tapping always interrupts; off by default on iPhone and iPad; switch in Voice settings | Try Talk mode once on a laptop without headphones: say "wait" while it speaks. If it still cuts itself off, switch the option off and tell me. |
| 7 | Admin through the developer's account was not tried live | It needs a Google sign-in, and I never sign in or enter credentials | Unit tests check the rule (Google session plus the hashed address); locally Admin was checked with an admin role | Sign in on the live site with Google, using the developer's account: the Admin entry appears in the side menu. |
