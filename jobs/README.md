# Scheduled jobs

Three jobs keep the game running. Each starts from a fresh clone of this repo and commits to `main`; the
push redeploys the site.

| Job | What runs | When | Changes only |
| --- | --- | --- | --- |
| Repeat audit | `tools/publish-sets.js`, then Claude Code with `repeat-audit.md`, then `tools/publish-sets.js` again | every day at 21:15 UTC | `docs/bank/sets.json`, `docs/bank/skip.json` |
| Question writer | Claude Code with `question-writer.md` | Sundays at 19:00 UTC | `docs/bank/bYYYYMMDD.json`, `docs/bank/index.json` |
| Publish sets | `tools/publish-sets.js` only | on demand (or as a second nightly safety net) | `docs/bank/sets.json` |

## What must happen every night

`tools/publish-sets.js` records tomorrow's ten questions in `docs/bank/sets.json`, and the page serves a
recorded day exactly as written. It is a plain script: it needs no Claude Code and no network beyond `git push`.
The nightly job runs it first, then the audit, then once more so that anything the audit retired is replaced in
tomorrow's set. If Claude Code is unavailable, the first publication stands and the game carries on unaudited.

If the whole job misses a night, the page works the day out itself with the same code (a little slower to
load), and the next run records the missing days. Missing many nights in a row makes the page slower each
day, so alert on job failures (`ALERT_WEBHOOK`).

The repeat audit must finish before midnight London time (23:00 UTC in British Summer Time). The question
writer can run at any time: a new batch is first used two days after its date.

## Running

    sh jobs/run.sh repeat-audit
    sh jobs/run.sh question-writer
    sh jobs/run.sh publish-sets

Needs git, Node 22.13+, Python 3, curl and Claude Code (`npm install -g @anthropic-ai/claude-code`) signed in
with the company's credentials (an `ANTHROPIC_API_KEY`, or the company's Bedrock or Vertex settings).
The question writer needs **web search and web fetch** (it fact-checks every question) and outbound web
access from the runner.

Environment:

- `CLAUDE_MODEL`: default `claude-opus-5-5`. Use the strongest model the licence offers; the duplicate and
  difficulty judgements are the hard part.
- `ALERT_WEBHOOK`: Teams or Slack incoming webhook for alerts (failures, weekly summaries).
- `DRY_RUN=1`: test mode, commits locally but never pushes. Use it for the test week.

The job needs push access to `main`: in Bitbucket Pipelines the default clone can push back to its own repo;
on a cron host, use a service account with write access to this repo only.

`bitbucket-pipelines.yml` defines the three as custom pipelines. Add the schedules under Repository settings >
Pipelines > Schedules, on branch `main`, and check which time zone that screen uses. On a cron host instead:

    15 21 * * *   cd /srv/crude-awakening-jobs && sh jobs/run.sh repeat-audit    >> /var/log/ca-audit.log 2>&1
    0 19 * * 0    cd /srv/crude-awakening-jobs && sh jobs/run.sh question-writer >> /var/log/ca-writer.log 2>&1

(cron in UTC). Keep the jobs' clone separate from the one the website serves.

Before Day 1 is set (`src/launch.txt` says `TBD`), `publish-sets` does nothing and the audit stops at once.
From the evening before Day 1 the sets start to be recorded.

## Changing the jobs

Edit the prompt files and commit. They are written for a session with no memory: everything the job needs
must be in the prompt or the repo. The writer decides how many questions to write per category from
`node tools/stock.js`, so it follows the game's needs without being re-instructed.
