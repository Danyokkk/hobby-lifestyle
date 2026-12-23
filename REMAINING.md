# Remaining

What would help people most next, most useful first. Items marked (you) need something only the owner has.

1. **"Forgot password" by email (you).** Today someone who forgets their password, with no passkey or connected
   Google account, is locked out for good. It needs an email-sending service (BLOCKERS 8). The same service would
   allow checking addresses at sign-up and a weekly summary email.
2. **Find out why outside checks sometimes fail (you).** Since 14 December, GitHub's hourly check often cannot open a
   secure connection, although the site works from elsewhere. Only the server's own logs can show why (BLOCKERS 9).
3. **Russian terms and privacy policy (you).** Everything else is in Russian now, but these two are in English only.
   A translation needs your reading before it goes live.
4. **Encrypt Google tokens in the database.** See SECURITY.md. Needs a test with a real Google sign-in, because a
   mistake would disconnect everyone's calendar.
5. **Practise together.** The leaderboard is the only social part. Inviting one friend to the same hobby, with a
   shared count of days, is the likeliest reason for people to come back and to bring someone.
6. **Lighter home and sign-in pages.** Both score 90 for mobile performance, right on the bar. Next step: motion's
   lazy bundle (`LazyMotion`) and loading the sections below the fold later.
7. **Coach prompts for short commands.** With the real model, "Move my next session" asks when; a proposal with a
   Confirm button would be quicker. Tune the system prompt and re-check on live.
8. **Voice on real devices (you).** Microphone flows cannot run in headless tests. Try Talk mode once on a phone and
   once on a laptop (BLOCKERS 6).
9. **Watch the new first visit (you).** Admin now counts visitors who see their first week (`start_preview`). Compare it with
   new accounts after a week or two: that number says whether showing the plan first works.
10. **Talk to five people.** The strategy rests on our own screens and public articles. Watching five beginners use
    `/start` on their own phone would teach more than the next feature.
