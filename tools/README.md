# Repeat audit

`node tools/audit.js` rebuilds the trial schedule exactly as the live page does and prints recent and upcoming sets with answers, plus automatic checks (exact repeats, topic clashes within 21 days, more than two "stand for" questions in a set).

`docs/bank/skip.json` retires questions from a given day on: `{"skip": [["question-id", "YYYY-MM-DD", "reason"], ...]}`. The date must be tomorrow (London) or later, so sets already played never change.

`tools/served.txt` records each day's set (`YYYY-MM-DD id,id,...`), so a change to a past day shows up in the audit.
