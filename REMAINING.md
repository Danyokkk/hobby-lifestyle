# Remaining

Everything required passes. These are the next improvements, most useful first.

1. **Performance headroom on the landing and sign-in pages.** Both score 90 for mobile performance, right on
   the bar. Next step: switch animations to motion's lazy bundle (`LazyMotion` with `domAnimation` and `m.*`),
   and code-split the landing's below-the-fold sections. Expect +5 or more.
2. **Coach with a real model on the live site.** Once `GROQ_API_KEY` is set (see BLOCKERS.md), walk the coach
   personas again with free-form questions and check answers in Russian.
3. **Voice end to end.** Microphone flows cannot run in headless tests; unit tests cover the fallbacks. Check
   once on a phone (Safari and Chrome).
4. **More interface languages.** The interface is English and Russian; the coach answers in any language,
   but buttons and labels do not follow yet.
