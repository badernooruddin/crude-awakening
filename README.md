# Crude Awakening

Daily oil & gas trivia for staff: 10 questions, 20 seconds each, a new set at midnight London time,
daily and all-time leaderboards by player and team.

| Folder | What it is |
| --- | --- |
| `docs/` | The website: `index.html` (built page) and `bank/` (question batches, retired-question list) |
| `src/` | Page source; `python3 src/build_gh.py` builds `docs/index.html` |
| `server/` | Score store (players, scores, organiser settings) behind company sign-in. See `server/README.md` |
| `jobs/` | The two scheduled Claude Code jobs (new questions, repeat audit). See `jobs/README.md` |
| `tools/` | Question tools: schedule audit, duplicate check, batch validator. See `tools/README.md` |
| `deploy/` | Deploy step for the intranet host (filled in by IT) |

## Build

    python3 src/build_gh.py          # -> docs/index.html (company build)

Commit the built `docs/index.html` with any `src/` change; the pipeline checks they match. The question
schedule depends on Day 1 (`LAUNCH`, 23 Nov 2026) and on the order of question batches: never change
`LAUNCH`, never edit or reorder a published `docs/bank/b*.json`, and retire questions only through
`docs/bank/skip.json`. That keeps every past day's set unchanged.

## History

Built with Claude as a claude.ai artifact (Nov 2026), trialled with colleagues on GitHub Pages with Firebase
from 23 Nov 2026, moved to company systems in Dec 2026 (see `MIGRATION.md`). `BACKEND=firebase` still builds
the trial page.
