# Repeat audit

`node tools/audit.js` rebuilds the trial schedule exactly as the live page does and prints recent and upcoming sets with answers, plus automatic checks (exact repeats, topic clashes within 21 days, more than two "stand for" questions in a set).

`docs/bank/skip.json` retires questions from a given day on: `{"skip": [["question-id", "YYYY-MM-DD", "reason"], ...]}`. The date must be tomorrow (London) or later, so sets already played never change.

`tools/served.txt` records each day's set (`YYYY-MM-DD id,id,...`), so a change to a past day shows up in the audit.

# Question tools

- `node tools/existing.js > /tmp/existing.txt` lists every question in the game (`id | question | correct answer`), including retired ones. `--exclude bYYYYMMDD` leaves one batch out.
- `python3 tools/similar.py /tmp/existing.txt candidates.txt` flags near-duplicates (TF-IDF cosine on words, same-answer pairs). No packages needed.
- `node tools/check-batch.js docs/bank/bYYYYMMDD.json` validates a new batch: 100 items, format, new unique ids, difficulty mix.
- `tools/notify.sh "message"` alerts the organiser through `ALERT_WEBHOOK` (Teams/Slack incoming webhook), or prints it.
