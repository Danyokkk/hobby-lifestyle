# Branches

## The rule from now on

```
main  ←  pull request  ←  feature/<what>   (or fix/<what>, docs/<what>)
```

- `main` is the product and always runs with `docker compose up --build`.
- Every change goes on its own short branch and reaches `main` through a pull request
  that one other person has read.
- Delete the branch after it is merged.

## What was there before (November 2026)

| Branch | Last commit | What it holds | Status |
| --- | --- | --- | --- |
| `main` | `f517929` feedback | first Reflex app (placeholder tab and a general AI chat), Docker, feedback | replaced by `feature/hobby-lifestyle-app` |
| `slop` | `447aade` | the first Reflex commit | already inside `main` (merged as PR #2); safe to delete |
| `dev-testing` | `ab2e229` | a separate Streamlit "coming soon" page, GitHub Pages workflow, Streamlit tests and CI | kept as it is for reference; its tests target Streamlit and do not apply to the Reflex app |
| `feature/hobby-lifestyle-app` | new | the full Hobby Lifestyle app in Reflex, Docker, tests, CI, docs | to be merged into `main` by pull request |

What came over from `dev-testing`: the idea of the phone-first Today screen (goal progress,
today's sessions, score), and the CI pattern (tests plus building and pinging the Docker image),
now pointed at the Reflex app in `.github/workflows/ci.yml`.

What stayed there: the Streamlit code and the GitHub Pages deploy. Pages can only host static
files and the Reflex app needs its Python backend, so Pages is not used.
