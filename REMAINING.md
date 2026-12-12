# Remaining

Everything required passes, locally and on the live site. These are the next improvements, most useful first.

1. **Performance headroom on the landing and sign-in pages.** Both score 90 for mobile performance, right on
   the bar. Next step: switch animations to motion's lazy bundle (`LazyMotion` with `domAnimation` and `m.*`),
   and code-split the landing's below-the-fold sections. Expect +5 or more.
2. **Coach prompts for short commands.** With the real model, "Plan my week" on a week that is already full answers
   in words, and "Move my next session" asks when; the rules fallback proposes straight away. Both are
   reasonable, but a proposal with a Confirm button would be quicker. Tune the system prompt and re-check on live.
3. **Voice end to end.** Microphone flows cannot run in headless tests; unit tests cover the fallbacks. Check
   once on a phone (Safari and Chrome).
4. **More interface languages.** The interface is English and Russian; the coach answers in any language,
   but buttons and labels do not follow yet.
