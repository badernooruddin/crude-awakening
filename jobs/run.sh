#!/bin/sh
# Run one scheduled job with Claude Code, unattended.
#   jobs/run.sh question-writer      (Sun, Tue, Thu evenings)
#   jobs/run.sh repeat-audit         (every night, after the question writer)
# Needs: git, node 22+, python3, curl, and Claude Code (npm i -g @anthropic-ai/claude-code) set up with the
# company's credentials (e.g. ANTHROPIC_API_KEY, or the company's Bedrock/Vertex settings).
# Optional: CLAUDE_MODEL (default claude-opus-5-5), ALERT_WEBHOOK, DRY_RUN=1 (test week: no push).
set -eu
job="${1:?usage: jobs/run.sh question-writer|repeat-audit}"
cd "$(dirname "$0")/.."
[ -f "jobs/$job.md" ] || { echo "no such job: $job" >&2; exit 2; }
git config user.name  >/dev/null 2>&1 || git config user.name  "Crude Awakening bot"
git config user.email >/dev/null 2>&1 || git config user.email "crude-awakening-bot@localhost"
git checkout -q main && git pull -q --ff-only origin main
prompt="$(cat "jobs/$job.md")"
if [ "${DRY_RUN:-0}" = "1" ]; then
  prompt="$prompt

TEST MODE: do everything except git push. Commit locally, then print 'git show --stat HEAD' and stop."
fi
claude -p "$prompt" \
  --model "${CLAUDE_MODEL:-claude-opus-5-5}" \
  --permission-mode acceptEdits \
  --allowedTools "Read,Write,Edit,Glob,Grep,Bash(git:*),Bash(node:*),Bash(python3:*),Bash(tools/notify.sh:*),Bash(date:*),Bash(TZ=Europe/London date:*),Bash(ls:*),Bash(cat:*),Bash(grep:*),Bash(head:*),Bash(tail:*),Bash(wc:*),WebSearch,WebFetch" \
  || { tools/notify.sh "$job job failed to run (Claude Code exited with an error). See the job log."; exit 1; }
