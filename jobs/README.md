# Scheduled jobs

Two jobs keep the question bank fresh. Each is a prompt file run by Claude Code, unattended, from a fresh
clone of this repo; each commits to `main`, and the push redeploys the site.

| Job | Prompt | When | Changes only |
| --- | --- | --- | --- |
| Question writer | `question-writer.md` | Sun, Tue, Thu at 20:00 UTC | `docs/bank/bYYYYMMDD.json`, `docs/bank/index.json` |
| Repeat audit | `repeat-audit.md` | every day at 21:15 UTC | `docs/bank/skip.json`, `tools/served.txt` |

Both must finish before midnight London time (23:00 UTC in British Summer Time). The writer runs first so the
audit checks its new questions the same night. A run takes 5–20 minutes.

## Running

    sh jobs/run.sh question-writer
    sh jobs/run.sh repeat-audit

Needs git, Node 22+, Python 3, curl and Claude Code (`npm install -g @anthropic-ai/claude-code`) signed in
with the company's credentials (an `ANTHROPIC_API_KEY`, or the company's Bedrock or Vertex settings).
The question writer needs **web search and web fetch** (it fact-checks every question) and outbound web
access from the runner.

Environment:

- `CLAUDE_MODEL`: default `claude-opus-5-5`. Use the strongest model the licence offers; the duplicate and
  difficulty judgements are the hard part.
- `ALERT_WEBHOOK`: Teams or Slack incoming webhook for alerts (failures, Sunday summaries).
- `DRY_RUN=1`: test mode, commits locally but never pushes. Use it for the parallel test week.

The job needs push access to `main`: in Bitbucket Pipelines the default clone can push back to its own repo;
on a cron host, use a service account with write access to this repo only.

`bitbucket-pipelines.yml` defines both as custom pipelines (`question-writer`, `repeat-audit`). Add the two
schedules under Repository settings > Pipelines > Schedules, on branch `main`, and check which time zone that
screen uses. On a cron host instead:

    0 20 * * 0,2,4  cd /srv/crude-awakening-jobs && sh jobs/run.sh question-writer >> /var/log/ca-writer.log 2>&1
    15 21 * * *     cd /srv/crude-awakening-jobs && sh jobs/run.sh repeat-audit   >> /var/log/ca-audit.log 2>&1

(cron in UTC). Keep the jobs' clone separate from the one the website serves.

## Changing the jobs

Edit the prompt files and commit. They are written for a session with no memory: everything the job needs
must be in the prompt or the repo.
