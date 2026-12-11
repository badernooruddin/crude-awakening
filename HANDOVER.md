# Handover: moving Crude Awakening onto company systems

Step-by-step instructions for whoever does the move: a person, or Claude Code on a work PC. Work through the
parts in order and stop where a part says to. The owner is Bader Nooruddin; ask him whenever a step needs a
decision.

The code comes straight from the public GitHub repo `https://github.com/badernooruddin/crude-awakening`, branch
`vitol`. Branch `main` on GitHub is the colleague trial, which keeps running until cutover: leave it alone.

The commands are for a bash shell. On Windows use Git Bash (Claude Code on Windows uses it too).

## Rules (for Claude Code especially)

- Never push to GitHub. Read from it only.
- Never put a date in `src/launch.txt` unless Bader has given you the date in this session. Day 1 can never
  change once it has arrived.
- Never edit `docs/bank/sets.json`, `docs/bank/tags.json` or a published `docs/bank/b*.json` by hand.
- Delete nothing: not the GitHub repo, not the Firebase project, not branches. That happens a week after launch.
- The two claude.ai scheduled tasks and the claude.ai pages are not reachable from here; Bader handles them in Claude.
- Secrets (API keys, webhook URLs, passwords) go into Bitbucket repository variables or the host's secret store,
  never into the repo.

## Part A. Copy the repo into Bitbucket

Needs: an empty private Bitbucket repo (IT creates it) and git with push access to it.

```
git clone --mirror https://github.com/badernooruddin/crude-awakening.git crude-awakening-mirror
cd crude-awakening-mirror
git push --mirror <bitbucket-repo-url>
git push <bitbucket-repo-url> refs/heads/vitol:refs/heads/main --force
cd ..
git clone <bitbucket-repo-url> crude-awakening
cd crude-awakening
git remote add github https://github.com/badernooruddin/crude-awakening.git
git log --oneline -1
```

The fourth line makes the Vitol build the Bitbucket repo's `main`; the pipeline and the jobs work on `main`.
Check: `src/vitol_sched.js` exists and `cat src/launch.txt` prints `TBD`. If either is wrong, stop.

Keep `crude-awakening-mirror` only until Part A is done; from then on work in `crude-awakening`.

## Part B. Check it on this PC

Needs Node 22.13 or later and Python 3 (`node --version`, `python3 --version`).

```
python3 src/build_gh.py
git status --short                         # must print nothing: the built page matches the repo
node tools/check-launch.js
node tools/test-sched.js
node --no-warnings server/test_api.mjs
```

Each test ends with "all passed". Optional, in a real browser:

```
pip install playwright && playwright install chromium
python3 server/test_e2e.py
```

To see the game locally (no company sign-in; you play as a test user who is also an organiser):

```
DEV_USER=dev@local ADMINS=dev@local DB_FILE=/tmp/ca-test.db node server/server.mjs
# open http://localhost:8080 ; it says "Opening soon" because Day 1 is TBD
```

If anything fails, stop and report what failed.

## Part C. What IT has to set up

These need company systems and permissions; Claude Code can prepare files and commands, but IT makes the changes.

1. **Hosting.** Run `server/server.mjs` on an intranet host (Node 22.13+). It serves the page from `docs/` and
   the API under `/api/`. Settings: `server/README.md`. Organiser logins go in `ADMINS` (Bader supplies them).
   Daily backup of the database file.
2. **Sign-in proxy (SSO)** in front of it: every path requires sign-in; the proxy passes the user's email or
   login in a header (`ID_HEADER`, default `x-forwarded-email`) and the display name in another (`NAME_HEADER`),
   and strips both headers from incoming requests. The server must not be reachable except through the proxy.
3. **Deploy.** Fill in `deploy/deploy.sh` for the host. The pipeline (`bitbucket-pipelines.yml`) runs the checks
   from Part B on every push to `main`, then the deploy.
4. **Scheduled jobs.** In Bitbucket: Repository settings > Pipelines > Schedules, on branch `main`:
   `repeat-audit` daily at 21:15 UTC and `question-writer` Sundays at 19:00 UTC (check which time zone that
   screen uses). Or cron on a Linux host; see `jobs/README.md`.
5. **Claude Code for the jobs**, unattended, with web search and web fetch allowed and outbound web access.
   Repository variables: `ANTHROPIC_API_KEY` (or the company's Bedrock/Vertex settings), `ALERT_WEBHOOK`
   (Teams incoming webhook), and `DRY_RUN=1` for now. The jobs need push access to `main`.

When this is done, the intranet page should show "Opening soon" to anyone signed in.

## Part D. Test week

- The jobs run with `DRY_RUN=1` (they commit locally and never push). Check their logs each morning.
- Each morning an organiser opens the page, taps Organiser tools, turns on Testing mode and presses
  "New questions & replay". Everyone signed in can then play that day's rehearsal set.
- Check the leaderboard, "Hide my result" (a hidden player must not appear for others, but must for organisers)
  and the organiser dashboard. Rehearsal scores stop counting when the game opens.

**Stop here until Bader confirms the launch date.**

## Part E. Cutover: the evening before Day 1 (a Sunday)

Do this only once Bader has said the claude.ai tasks are paused and given the Day 1 date (a Monday, written
YYYY-MM-DD).

```
cd crude-awakening
git pull
git fetch github
# bring across the trial's latest question batches and its record of played questions
git checkout github/main -- docs/bank/index.json 'docs/bank/b2026*.json'
git show github/main:tools/served.txt > tools/served-trial.txt
python3 tools/tag.py                       # gives the new batches a category
echo YYYY-MM-DD > src/launch.txt           # Day 1, as given by Bader
python3 src/build_gh.py
node tools/test-sched.js && node tools/check-launch.js
node tools/stock.js                        # weeks of questions left in each category
git add -A
git commit -m "Launch: Day 1 is YYYY-MM-DD"
git push
```

Take only the files named above from GitHub (not its `skip.json` or anything else). From this push on,
Day 1 is fixed.

Then:

1. Run the nightly job once by hand (Bitbucket: Pipelines > Run pipeline > `repeat-audit`, or
   `sh jobs/run.sh repeat-audit`) with `DRY_RUN` removed. It publishes Day 1's set: `docs/bank/sets.json`
   gains a line for Day 1.
2. Remove `DRY_RUN` from the repository variables for good.
3. An organiser turns off Testing mode in Organiser tools.
4. Bader posts a notice on the trial page pointing players to the intranet address, and emails them.

## Part F. After launch

- Each morning of the first week: `docs/bank/sets.json` gained a line overnight. If not, run the
  `publish-sets` pipeline (no Claude Code needed) and check the job log.
- Sunday night: a new `docs/bank/bYYYYMMDD.json` batch appears.
- One week after launch: Bader makes the GitHub repo private and then deletes it, and deletes the Firebase
  project `crude-awakening-trial`. After that, `git remote remove github`.

More detail: `MIGRATION.md` (checklist), `server/README.md` (score store), `jobs/README.md` (jobs),
`tools/README.md` (tools).
