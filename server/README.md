# Score store (company build)

The game page (`docs/index.html`, built with `python3 src/build_gh.py`) keeps players, scores, organiser
settings, question flags and error reports in this small store. Questions themselves are static files in
`docs/bank/`. Traffic is tiny: a few hundred players, one game a day each; the page polls every 15–60 s.

`server.mjs` is a complete, dependency-free implementation (Node 22.13+, SQLite file). IT can run it as is,
or re-implement the API below on their own stack; the page only needs the API.

## Run

    ID_HEADER=x-forwarded-email ADMINS=organiser@company.com DB_FILE=/data/crude-awakening.db node server/server.mjs

It serves the page from `docs/` and the API under `/api/`, on `PORT` (default 8080). `GET /healthz` returns `{"ok":true}`.
Back up `DB_FILE` daily.

## Sign-in (must be set up correctly)

The server does no sign-in itself. Put it behind the company SSO reverse proxy (e.g. Entra ID application
proxy, an oauth2-proxy, or the intranet's standard gateway), which must:

1. Require sign-in for every path (page and API).
2. Pass the signed-in user's email or login in the header named by `ID_HEADER` (default `x-forwarded-email`).
   `NAME_HEADER` can carry a display name (optional).
3. **Strip that header from incoming requests**, so a user can't send it themselves. The server must not be
   reachable except through the proxy.

Players are keyed by a hash of the login, so other players never see emails. Organisers are the logins in
`ADMINS` (comma-separated). For local testing only, `DEV_USER=someone@company.com` stands in for the header.

## API

All responses are JSON. Errors: `{"error": "...", "code": "unauthenticated" | "permission-denied" | "not-found" | "invalid-argument"}`
with status 401 / 403 / 404 / 400.

| Method and path | Does |
| --- | --- |
| `GET /api/me` | `{uid, name, admin}` for the signed-in user |
| `GET /api/col/<col>` | `{docs: [{id, data}]}` |
| `POST /api/col/<col>` | add a document with a new id, body = data → `{id}` |
| `GET /api/doc/<col>/<id>` | `{id, exists, data}` |
| `PUT /api/doc/<col>/<id>` | replace the document with the body |
| `PUT /api/doc/<col>/<id>?merge=1` | deep-merge the body into the document (creates it if missing) |
| `PATCH /api/doc/<col>/<id>` | replace only the top-level fields in the body (404 if missing) |
| `DELETE /api/doc/<col>/<id>` | delete |

| Collection | Read | Add | Write | Delete | Notes |
| --- | --- | --- | --- | --- | --- |
| `players` | everyone | – | own record (id = their uid); organisers any | organisers | fields `name` (1–24 chars), `dept` (fixed list), `joined`, `days` |
| `flags` | organisers | everyone | organisers | organisers | questions players reported |
| `errs` | organisers | everyone | – | organisers | error reports from browsers |
| `config` | everyone | – | organisers | organisers | `settings` (question mix history), `notice`, `note-<date>` |
| `schedule` | everyone | – | organisers | organisers | organiser set swaps, by date |
| `bank` | everyone (always empty) | – | – | – | questions come from `docs/bank/*.json` |

`config` and `schedule` decide which questions each day shows, so they must be imported from the trial
(below) and never lost.

## Import the trial's data

1. The organiser opens `https://badernooruddin.github.io/crude-awakening/export.html`, signs in with the
   organiser Google account and downloads `crude-awakening-export-<date>.json`.
2. `DB_FILE=/data/crude-awakening.db node server/import.mjs crude-awakening-export-<date>.json`

This imports set swaps, settings and open flags. Trial players are anonymous browser ids that can't be matched
to company logins, so they are archived (collection `players_trial`) and the leaderboard starts fresh. Add
`--players` to also show them as players.

## Test

    pip install playwright && playwright install chromium
    DEV_USER= ADMINS=boss@co.com STATIC_DIR=docs DB_FILE=/tmp/t.db PORT=8099 node server/server.mjs &
    python3 server/test_e2e.py

The test signs in three users through the header, plays a full game, checks the leaderboard and opens the
organiser dashboard.
