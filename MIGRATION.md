# Move to company systems: checklist

Plan and owners: see the Crude Awakening migration doc. This file is the technical checklist.

## IT

- [ ] Private Bitbucket repo `crude-awakening`; Bader mirrors the GitHub repo into it (`git clone --mirror`, `git push --mirror`).
- [ ] Intranet host behind company SSO, set up as in `server/README.md` (identity header set by the proxy and stripped from client requests).
- [ ] `ADMINS` set to the organisers' logins. Daily backup of the SQLite file (or the replacement database).
- [ ] `deploy/deploy.sh` filled in; Pipelines deploys `main` on every push.
- [ ] Claude Code runnable unattended on the job runner, with web search and web fetch allowed and outbound web access.
- [ ] Two schedules (`jobs/README.md`), first with `DRY_RUN=1`.
- [ ] `ALERT_WEBHOOK` for job alerts.
- [ ] Fonts: the page loads two web fonts from fonts.googleapis.com; if the intranet blocks it, the page falls back to system fonts (fine), or self-host them.

## Test week (DRY_RUN=1)

- [ ] `python3 server/test_e2e.py` passes against the intranet host (or a copy).
- [ ] Each morning, the company jobs' local commits look like the claude.ai jobs' commits on GitHub.
- [ ] A few colleagues play on the intranet page.

## Cutover (Sunday night after 22:30 London, ready for Monday)

1. Pause the two claude.ai scheduled tasks (Claude, on Bader's word).
2. Export the trial data: `export.html` on the GitHub site, organiser Google sign-in.
3. `node server/import.mjs <export.json>` on the host.
4. Re-sync: `git fetch` in the mirror, `git push --mirror` to Bitbucket. Then merge branch `company` into `main`
   on Bitbucket (only `docs/index.html` and new folders differ from the trial; take `company`'s side).
5. Deploy; check today's set on the intranet matches the last line of `tools/served.txt`.
6. Turn off `DRY_RUN` on both schedules.
7. Notice on the old page (organiser dashboard > Notice) and email players the new address.

## One week later

- [ ] GitHub repo private, then deleted. Firebase project `crude-awakening-trial` deleted.
- [ ] Claude deletes Crack Spread, the claude.ai copy of the quiz and the question index page, and the two paused tasks.
