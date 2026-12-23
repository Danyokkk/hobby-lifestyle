# Hobby Lifestyle: test checklist

What to check before showing the app to people. `[auto]` lines are covered by a test that runs without anybody; the
others need a person, a real account or a real device.

## 0. Gates
- [auto] `pnpm -r typecheck`, `pnpm --filter web lint`, `pnpm -r test`, `pnpm --filter web build`
- [auto] `pnpm --filter web test:e2e` against a production build with its own database; the iPhone sweep with `IPHONE=1 IPHONE_STRICT=1 --project=iphone`
- [ ] CI is green on `main`, and `/ping` on the live site sends the new `x-build`

## 1. First visit
- [auto] Home page in the browser's language, with a switch; no sideways scroll; light also on a dark device
- [auto] `/start`: three questions, a real first week, "Keep this plan", new e-mail account, the plan is there
- [auto] A hobby of your own, a goal in your own words; Back keeps every answer
- [auto] Random letters are stopped with a reason; so are goals that are not about a hobby
- [auto] The demo opens on Today; keeping a plan as a demo visitor changes nothing in the demo
- [ ] The same with Google and with a passkey, on the live site
- [ ] With the real AI: the plan is written week by week; "Continue anyway" on a vague goal works

## 2. Today
- [auto] One main button; Only have 10 minutes opens the same session in short; nothing pops up by itself
- [auto] A missed session has moved, and says so once: Change, Skip it, Close
- [auto] Ticking a small habit; a failed save is put back and says so
- [ ] A new account: "Your first days" disappears when its three steps are done

## 3. Plan
- [auto] Drag a session to another time, Undo; Alt+arrows with the keyboard; lines of header and grid meet
- [auto] Free times and the `.ics` file are in the menu
- [ ] Add session with only a hobby name goes into free time

## 4. Hobbies
- [auto] Archive, find it under Archived, bring it back with its plan
- [auto] Long titles of videos never widen the page
- [ ] Delete asks first and says what is lost

## 5. Session
- [auto] The timer runs and keeps the screen on, steps advance, Finish session saves it
- [auto] The coach's comments float around the timer and never touch the clock, down to the smallest iPhone
- [ ] Sound between steps, and the screen staying on, on a real phone

## 6. Coach
- [auto] Answers without the AI too; proposes, you confirm, Undo puts it back; stays on topic
- [auto] Chats are saved; talking over it stops it (with a faked microphone)
- [ ] Talk mode on a real phone and a real laptop

## 7. Settings and connected apps
- [auto] Five groups with their own address; a save keeps you in the group; Back works
- [auto] Export of all data; deleting the account asks for the password
- [auto] The MCP server asks for a token; adding a session by hobby name from another AI app works
- [ ] Google Calendar: connect, move an event in Google and see it move here, disconnect
- [ ] Push reminder 15 minutes before a session

## 8. Everywhere
- [auto] Every screen in Russian at 1280 and 360 px, with no English left
- [auto] No serious accessibility findings (axe) on the public pages, the four places, a hobby, a session and settings
- [auto] iPhone SE, 15 and 15 Pro Max: no sideways scroll, no small fields, no tiny tap areas, no console errors
- [ ] A screen reader on a real phone: Today, one session

The notes of the first test round (12 December 2026) are in this file's history.
