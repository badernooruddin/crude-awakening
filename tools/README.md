# Tools

Every tool loads the game's own scheduling code out of `docs/index.html` (through `tools/lib.js`), so it builds
each day's set exactly as the live page does. While Day 1 is still `TBD` in `src/launch.txt`, pass
`--launch YYYY-MM-DD` to simulate.

## Sets

- `node tools/publish-sets.js` records every day's ten questions, up to and including tomorrow (London), in
  `docs/bank/sets.json`. The page serves a recorded day exactly as written. `--check` also confirms the last 30
  recorded days still reproduce from the code and the bank. Run every evening by `jobs/run.sh`.
- `node tools/audit.js` prints recent and upcoming sets with category, level and answer, plus automatic checks
  (exact repeats, related subjects within 7 days, more than one "stand for" question, a day off its category
  quota or difficulty pattern). `--replan` works tomorrow out again; `--fresh` ignores the record.
- `node tools/stock.js` shows, per category, the unplayed questions by level and the weeks of cover left.
- `node tools/test-sched.js` checks the schedule rules on a simulated run (the pipeline runs it).
- `node tools/check-launch.js` is the Day 1 guard (the pipeline runs it).

`docs/bank/skip.json` retires questions from a given day on: `{"skip": [["question-id", "YYYY-MM-DD", "reason"], ...]}`.
The date must be tomorrow (London) or later, so sets already played or published never change.

## Questions

- `node tools/existing.js > /tmp/existing.txt` lists every question in the game (`id | question | correct answer`),
  including retired ones. `--exclude bYYYYMMDD` leaves one batch out; `--json` adds category and level.
- `python3 tools/similar.py /tmp/existing.txt candidates.txt` flags near-duplicates (TF-IDF cosine on words,
  same-answer pairs). No packages needed.
- `node tools/check-batch.js docs/bank/bYYYYMMDD.json` validates a new batch: 100 items, format, new unique ids,
  one of the nine category codes, difficulty mix, at most three "stand for" questions, nothing naming the company.
- `python3 tools/tag.py` gives a category to any question that has none in `docs/bank/tags.json` (rule-based) and
  refreshes the list of questions the GitHub trial played (`tools/served-trial.txt`). Only before Day 1.
- `tools/notify.sh "message"` alerts the organiser through `ALERT_WEBHOOK` (Teams/Slack incoming webhook), or prints it.

## The nine categories

| Code | Category | Questions a day |
| --- | --- | --- |
| TRD | Physical trading & contracts | 2 |
| MKT | Benchmarks, derivatives & risk | 1.5 |
| SHP | Shipping & operations | 1.5 |
| PRD | Products & blending | 1.5 |
| CRF | Crude & refining | 1 |
| GLP | Gas, LNG & power | 1 |
| FIN | Finance, credit & compliance | 0.5 |
| CTM | Carbon, transition & metals | 0.5 |
| UHG | Upstream, history & general | 0.5 |

Halves alternate: odd days carry the extra MKT question plus FIN and UHG; even days the extra SHP and PRD plus CTM.
The quotas are `VT_QUOTAS` in `src/vitol_sched.js`; to change them, add a dated line there (never edit one in use).
