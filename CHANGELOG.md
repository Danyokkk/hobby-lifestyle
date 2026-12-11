# Changelog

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
