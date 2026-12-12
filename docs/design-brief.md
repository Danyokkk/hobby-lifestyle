# Design brief: Hobby Lifestyle

Source of the direction: the Life OS app (mcp.archik.tech, signed in) and its scroll-told explainer
(howitworks.archik.tech), studied in December 2026. We adopt the patterns, never its copy, assets or branding.

## What we took from the references
| Pattern | In the references | How we apply it |
| --- | --- | --- |
| One family, semibold, tight | Onest 600, about -0.05em tracking, line-height 1.0 on large headings | Already Onest. `.display` -0.05em, `.title` -0.04em, both 600 (tokens `--tracking-display`, `--tracking-title`). |
| Calm grey body | Body copy rgb(92 92 92) at 19/28.5 | Our `--muted` is the same #5c5c5c; landing body 18-19px. |
| Black pill buttons | Primary action is a black pill (radius 28px, 18px/600, generous padding) | Our primary buttons are ink pills; one primary action per screen (Today: "Start today's session"). |
| Black pill for the current place | Sidebar's active item is a filled black pill | Our sidebar already does this; kept. |
| Monochrome line icons | Thin outline icons, no colour | Item 2: one Lucide-based system at 1.5 stroke, `<HobbyIcon>`. |
| Dark, full-bleed explainer | Black page, huge white headline, colourful light behind it | Landing is dark-first (always dark), the app follows the person's theme. Our warm orange glow instead of their stripe aurora. |
| Scroll-telling | A sticky stage, one sentence per step, a segmented progress bar at the bottom | "How it works": 5 steps (Pick a hobby, Tell us your free time, Get your weekly plan, Practise with your AI coach, Track progress); the bar is clickable; screen readers get the whole list. |
| Few words | Each step is one sentence | Every step body is one or two short sentences. |

## Rules
- Accent orange only for the one thing that matters on a screen (primary action, today, progress).
- Motion: short (200-400 ms), eased, never blocks input; `prefers-reduced-motion` turns the scroll story into a plain list and stops loops.
- Contrast at least 4.5:1 for text in both themes; focus is always visible.
- Type scale: display 40-72, title 30-44, body 14-19, eyebrow 12 uppercase.
