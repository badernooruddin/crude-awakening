#!/bin/sh
# Deploy step: IT fills this in for the intranet host. The site is the docs/ folder plus the score
# store API (server/). Two common setups:
#
# A) server/server.mjs serves both (STATIC_DIR=<checkout>/docs): update the checkout on the host.
#      ssh deploy@game-host 'cd /srv/crude-awakening && git pull --ff-only'
#    (the API needs no restart for question changes; restart it only when server/ changed)
#
# B) a web server or object store serves docs/ and the API runs separately: copy docs/ across.
#      rsync -az --delete docs/ deploy@web-host:/var/www/crude-awakening/
#
set -eu
echo "deploy/deploy.sh: not configured yet (see comments)"; exit 1
