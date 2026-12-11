# Move to company systems: checklist

Step-by-step commands, for a person or Claude Code: `HANDOVER.md`. Plan and owners: see the Crude Awakening
migration doc. This file is the technical checklist for the
Vitol build (branch `vitol`). The colleague trial on GitHub carries on unchanged until cutover.

Nothing is imported from the trial: the leaderboard and the question schedule both start fresh on Day 1.
The only thing carried over is the list of questions the trial has played, so they come last.

## IT

- [ ] Private Bitbucket repo `crude-awakening`; the public GitHub repo is mirrored into it and `vitol` becomes its `main`
      (commands in `HANDOVER.md`, Part A; anyone with push access to the Bitbucket repo can run them).
- [ ] Intranet host behind company SSO, set up as in `server/README.md` (identity header set by the proxy and stripped from client requests).
      `NAME_HEADER` is worth setting: the page pre-fills each player's display name from it.
- [ ] `ADMINS` set to the organisers' logins. Daily backup of the SQLite file (or the replacement database).
- [ ] `deploy/deploy.sh` filled in; Pipelines deploys `main` on every push.
- [ ] Claude Code runnable unattended on the job runner, with web search and web fetch allowed and outbound web access.
- [ ] Two schedules (`jobs/README.md`): repeat audit nightly, question writer on Sundays. First with `DRY_RUN=1`.
- [ ] `ALERT_WEBHOOK` for job alerts.
- [ ] Fonts: the page loads two web fonts from fonts.googleapis.com; if the intranet blocks it, the page falls back to system fonts (fine), or self-host them.

## Before Day 1 (Day 1 still TBD)

- [ ] The pipeline's checks pass on Bitbucket; `node --no-warnings server/test_api.mjs` and `python3 server/test_e2e.py` pass on the host (or a copy).
- [ ] Organisers and a few colleagues sign in: the page says "Opening soon" and takes their display names.
- [ ] Rehearsal: an organiser opens Organiser tools, turns on Testing mode and presses "New questions & replay" each
      morning of the test week. Everyone signed in can then play that day's rehearsal set. Check the leaderboard,
      "Hide my result" and the organiser dashboard. Turn Testing mode off afterwards.
- [ ] Compliance or Comms has seen the six remaining questions that name the company (listed in the question mix study).

## Cutover (the evening before Day 1)

1. Pause the two claude.ai scheduled tasks (Claude, on Bader's word). From now on only the company jobs write questions.
2. Bring across the last trial batches and the trial's record of played questions:
   with the GitHub repo as remote `github`, on the Bitbucket `main`:
   `git fetch github && git checkout github/main -- docs/bank/index.json 'docs/bank/b2026*.json' && git show github/main:tools/served.txt > tools/served-trial.txt`.
   Take only those files: the trial's `skip.json` is not needed here.
3. `python3 tools/tag.py` (gives the new batches a category and refreshes the trial-played list), then `node tools/stock.js --launch <Day 1>` for a look.
4. Put Day 1 in `src/launch.txt`, run `python3 src/build_gh.py`, commit and push. **From here Day 1 is fixed.**
5. `sh jobs/run.sh repeat-audit` (or wait for the 21:15 UTC schedule): it publishes Day 1's set in `docs/bank/sets.json`.
6. Turn off `DRY_RUN` on both schedules. Turn off Testing mode in the organiser tools.
7. Notice on the trial page (organiser dashboard > Notice) and email players the new address.

## Each morning of the first week

- [ ] `docs/bank/sets.json` gained a line last night (otherwise the job failed: run `sh jobs/run.sh publish-sets`).
- [ ] The organiser dashboard shows players, no browser errors, and any flagged questions.

## One week later

- [ ] GitHub repo private, then deleted. Firebase project `crude-awakening-trial` deleted.
- [ ] Claude deletes Crack Spread, the claude.ai copy of the quiz and the question index page, and the two paused tasks.
