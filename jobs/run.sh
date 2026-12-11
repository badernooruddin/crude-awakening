#!/bin/sh
# Run one scheduled job, unattended.
#   jobs/run.sh repeat-audit         every night: publish tomorrow's set, audit it with Claude Code, publish again
#   jobs/run.sh question-writer      Sunday evenings: 100 new questions with Claude Code
#   jobs/run.sh publish-sets         publish tomorrow's set only (no Claude Code; safe to run at any time)
# Needs: git, node 22+, python3, curl, and Claude Code (npm i -g @anthropic-ai/claude-code) set up with the
# company's credentials (e.g. ANTHROPIC_API_KEY, or the company's Bedrock/Vertex settings).
# Optional: CLAUDE_MODEL (default claude-opus-5-5), ALERT_WEBHOOK, DRY_RUN=1 (test week: no push).
#
# The game does not depend on Claude Code being reachable: tomorrow's set is published by a plain script
# (tools/publish-sets.js) before the audit starts, and again after it. If the audit fails, the first
# publication stands and the game carries on.
set -eu
job="${1:?usage: jobs/run.sh repeat-audit|question-writer|publish-sets}"
cd "$(dirname "$0")/.."
git config user.name  >/dev/null 2>&1 || git config user.name  "Crude Awakening bot"
git config user.email >/dev/null 2>&1 || git config user.email "crude-awakening-bot@localhost"
git checkout -q main && git pull -q --ff-only origin main

publish() {
  # Record every day up to tomorrow; --check also confirms recent days still reproduce (exit 3 = they don't).
  rc=0; node tools/publish-sets.js --check || rc=$?
  if [ "$rc" != 0 ] && [ "$rc" != 3 ]; then tools/notify.sh "publish-sets failed: tomorrow's set was not published. The page will work it out itself, but this needs a look."; return 1; fi
  [ "$rc" = 3 ] && tools/notify.sh "publish-sets: recent days no longer reproduce from the code and bank (see the job log). Players are unaffected; the game needs a look."
  if ! git diff --quiet -- docs/bank/sets.json; then
    git add docs/bank/sets.json && git commit -q -m "Sets: published through $(TZ=Europe/London date -d tomorrow +%F 2>/dev/null || TZ=Europe/London date -v+1d +%F)"
    if [ "${DRY_RUN:-0}" = "1" ]; then echo "DRY_RUN: not pushing"; git show --stat HEAD | tail -3
    else git push -q origin HEAD:main || { git pull -q --rebase origin main && git push -q origin HEAD:main; }; fi
  fi
}

run_claude() {
  prompt="$(cat "jobs/$1.md")"
  if [ "${DRY_RUN:-0}" = "1" ]; then
    prompt="$prompt

TEST MODE: do everything except git push. Commit locally, then print 'git show --stat HEAD' and stop."
  fi
  claude -p "$prompt" \
    --model "${CLAUDE_MODEL:-claude-opus-5-5}" \
    --permission-mode acceptEdits \
    --allowedTools "Read,Write,Edit,Glob,Grep,Bash(git:*),Bash(node:*),Bash(python3:*),Bash(tools/notify.sh:*),Bash(date:*),Bash(TZ=Europe/London date:*),Bash(ls:*),Bash(cat:*),Bash(grep:*),Bash(head:*),Bash(tail:*),Bash(wc:*),WebSearch,WebFetch"
}

case "$job" in
  publish-sets)
    publish ;;
  repeat-audit)
    publish || true
    run_claude repeat-audit || tools/notify.sh "repeat-audit job failed to run (Claude Code exited with an error). Tomorrow's set was already published, so the game carries on; see the job log."
    git pull -q --ff-only origin main 2>/dev/null || true
    publish ;;
  question-writer)
    run_claude question-writer || { tools/notify.sh "question-writer job failed to run (Claude Code exited with an error). See the job log."; exit 1; } ;;
  *) echo "no such job: $job" >&2; exit 2 ;;
esac
