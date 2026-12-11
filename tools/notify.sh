#!/bin/sh
# Send an alert to the organiser. Uses ALERT_WEBHOOK (a Teams/Slack incoming webhook URL) if set;
# otherwise prints the message, so it still shows in the job log.
msg="$*"
[ -z "$msg" ] && { echo "usage: tools/notify.sh <message>" >&2; exit 2; }
echo "ALERT: $msg"
if [ -n "$ALERT_WEBHOOK" ]; then
  body=$(printf '%s' "Crude Awakening: $msg" | python3 -c 'import json,sys; print(json.dumps({"text": sys.stdin.read()}))')
  curl -sS -m 20 -H "Content-Type: application/json" -d "$body" "$ALERT_WEBHOOK" >/dev/null || echo "notify: webhook failed" >&2
fi
