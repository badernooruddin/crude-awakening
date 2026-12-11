# Crude Awakening (Vitol build)

Daily oil & gas trivia for staff: 10 questions, 20 seconds each, a new set at midnight London time, daily,
7-day and all-time leaderboards.

This branch (`vitol`) is the build for the company intranet. It is separate from the game the colleague trial
plays: branches `main` and `company` are untouched and still build that game. What is different here:

- **Question mix shaped around what the company trades.** Every question has one of nine categories and each
  day's set follows a fixed quota (two physical-trading questions a day; see `tools/README.md`).
- **A fresh schedule from its own Day 1.** Questions the trial already played go to the back of the queue.
- **Players only, no teams.**
- **Hide my result.** A player can tick a box to stay off every leaderboard. The server sends their name and
  scores to nobody but themselves and the organisers. Their score still counts in the day's average, the
  "mark to market" at the top of the page.
- **Each day's set is published the evening before** (`docs/bank/sets.json`), so everyone gets the same ten
  questions and a day can never change once played.

Moving it onto company systems: start with `HANDOVER.md`.

| Folder | What it is |
| --- | --- |
| `docs/` | The website: `index.html` (built page) and `bank/` (see below) |
| `src/` | Page source; `python3 src/build_gh.py` builds `docs/index.html`. `vitol_sched.js` is the schedule |
| `server/` | Score store (players, scores, day totals, organiser settings) behind company sign-in. See `server/README.md` |
| `jobs/` | The scheduled jobs (publish tomorrow's set and audit it nightly; new questions weekly). See `jobs/README.md` |
| `tools/` | Schedule and question tools. See `tools/README.md` |
| `deploy/` | Deploy step for the intranet host (filled in by IT) |

`docs/bank/` holds the question batches (`b*.json`, listed in `index.json`) and four small files the schedule reads:

| File | Holds | Changed by |
| --- | --- | --- |
| `sets.json` | each day's ten questions, up to tomorrow | `tools/publish-sets.js`, every evening |
| `skip.json` | questions retired from a given date | the nightly audit |
| `tags.json` | category of every question written before Day 1; low-priority list; questions the trial played | `tools/tag.py`, before Day 1 only |
| `settings.json` | difficulty mix by date (standard, hard, expert) | by hand: add a dated line |

## Build

    python3 src/build_gh.py          # -> docs/index.html

Commit the built `docs/index.html` with any `src/` change; the pipeline checks they match.

## Day 1

`src/launch.txt` holds Day 1 as a London date, or `TBD`. While it is `TBD` the page says "Opening soon".
To open the game: put the date in `src/launch.txt`, run the build, commit both. **Day 1 can never change once
it has arrived**: `tools/check-launch.js` (in the pipeline) refuses the change, and `tools/publish-sets.js`
refuses to publish for a different Day 1.

Before Day 1 nobody can play, except rehearsal sets: an organiser turns on Testing mode in the organiser tools
and presses "New questions & replay", which opens a set for that day to everyone signed in. Rehearsal sets
draw on questions from the back of the queue, and rehearsal scores stop counting when the game opens.

## Rules that keep played days unchanged

- Never edit or reorder a published `docs/bank/b*.json`, and never edit `sets.json` by hand.
- Retire questions only through `skip.json`, dated tomorrow or later.
- Never change a question's category in `tags.json` after Day 1. New batches carry their category themselves.
- Change the category quotas or the difficulty mix only by adding a line dated tomorrow or later
  (`VT_QUOTAS` in `src/vitol_sched.js`; `docs/bank/settings.json`).
- A new batch is first used two days after its `added` date.

## Tests

    node tools/test-sched.js                 # schedule rules, simulated on the real bank
    node --no-warnings server/test_api.mjs   # score store: who can see what
    python3 server/test_e2e.py               # the page in a real browser (needs playwright)

## History

Built with Claude as a claude.ai artifact (Nov 2026), trialled with colleagues on GitHub Pages with Firebase
from 23 Nov 2026 (branch `main`), ported to company systems on branch `company` (11 Dec 2026), and reworked
for the company launch on this branch (11 Dec 2026): see `MIGRATION.md`. Files used only by the trial build
(`src/firestore.rules`, `src/test-gh.js`, `server/import.mjs`) are kept for reference.
