# Changelog

## Unreleased: premium upgrade

### 1. Tutorials never overflow the screen
- Root cause: tutorial cards sat in a grid with an implicit `auto` column and a nowrap title, so a long AI-written title widened the column past the drawer. Empty `kind`/`source` fields also left a lone "·".
- Every tutorial list (session details, lesson Tutorials tab, goal library, live-coach video) now uses `min-w-0` children, two-line titles that break long words (`wrap-anywhere`), and a meta line that falls back to the site's name.
- Video embeds are `aspect-video w-full max-w-full`; the drawer respects iPhone safe areas when the app is installed.
- Also fixed on the way: Today's header buttons and the goal library filters now wrap at 320px; the phone tab bar flexes instead of using five fixed 64px items; a malformed link can no longer crash the goal library or the OAuth consent page.
- New Playwright test `e2e/overflow.spec.ts` asserts no horizontal overflow at 320, 390, 768 and 1440px (session details, lesson tutorials, goal page). The demo's lesson for today now carries a long real tutorial title, so the worst case is always tested.
