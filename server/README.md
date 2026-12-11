# Score store (Vitol build)

The game page (`docs/index.html`, built with `python3 src/build_gh.py`) keeps players, scores, organiser
settings, question flags and error reports in this small store. Questions and each day's set are static files in
`docs/bank/`. Traffic is tiny: a few hundred players, one game a day each; the page polls every 15–60 s.

`server.mjs` is a complete, dependency-free implementation (Node 22.13+, SQLite file). IT can run it as is,
or re-implement the API below on their own stack; the page only needs the API.

## Run

    ID_HEADER=x-forwarded-email NAME_HEADER=x-forwarded-name ADMINS=organiser@company.com DB_FILE=/data/crude-awakening.db node server/server.mjs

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
| `GET /api/stats/<YYYY-MM-DD>` | day totals: `{day, n, avg}` plus `{rank, of}` for a caller who hides their result (see below) |
| `GET /api/col/<col>` | `{docs: [{id, data}]}`. For `players` see "Player records" below |
| `POST /api/col/<col>` | add a document with a new id, body = data → `{id}` |
| `GET /api/doc/<col>/<id>` | `{id, exists, data}` |
| `PUT /api/doc/<col>/<id>` | replace the document with the body |
| `PUT /api/doc/<col>/<id>?merge=1` | deep-merge the body into the document (creates it if missing) |
| `PATCH /api/doc/<col>/<id>` | replace only the top-level fields in the body (404 if missing) |
| `DELETE /api/doc/<col>/<id>` | delete |

| Collection | Read | Add | Write | Delete | Notes |
| --- | --- | --- | --- | --- | --- |
| `players` | everyone, **except hidden players' records** (see below) | – | own record (id = their uid); organisers any | organisers | fields `name` (1–24 chars), `hide` (true/false), `joined`, `days` |
| `flags` | organisers | everyone | organisers | organisers | questions players reported |
| `errs` | organisers | everyone | – | organisers | error reports from browsers |
| `config` | everyone | – | organisers | organisers | `settings` (testing mode), `notice`, `note-<date>` |
| `schedule` | everyone | – | organisers | organisers | organiser set swaps, by date |
| `bank` | everyone (always empty) | – | – | – | questions come from `docs/bank/*.json` |

`schedule` holds organiser set swaps and rehearsal sets, which the page puts on top of the published set for
that date, so it must not be lost.

## Player records (must be kept if the API is re-implemented)

A stored player record is `{name, hide?, joined, days: {"YYYY-MM-DD": {a: [10 answers], ids, done, sc, n, …}}}`
and grows by about half a kilobyte per day played. Every open page reads the player list every 15 seconds, so
`GET /api/col/players[?since=YYYY-MM-DD]` returns each record in a compact form that stays small:

- `days`: yesterday (London) onwards in full; the six days before that as `{done, sc, n}`;
- `agg`: `{played, tot, best}` over all earlier finished days;
- `old`: `{from, bits}`, one character per day from `from` (`1` = played), so the page can show streaks;
- days before `since` (the game's Day 1) are left out, so rehearsal scores stop counting once the game opens.

`GET /api/col/players?full=1` returns full records, to organisers only (the dashboard's per-question
insights need every answer). The server keeps the players collection in memory as well as in SQLite, so
these reads never re-parse the database; it must be the only process writing the file while it runs.

## Hide my result (must be kept if the API is re-implemented)

A player who ticks "Hide my result" has `hide: true` on their record. The rule is enforced here, not in the page:

1. `GET /api/col/players` and `GET /api/doc/players/<id>` leave a hidden player out entirely (no name, no
   score, no sign the record exists) for everyone except that player and the organisers (`ADMINS`).
2. `GET /api/stats/<day>` gives the number of players who finished that day (`n`) and their average number of
   correct answers (`avg`, 0–10, one decimal). This is the page's "mark to market". Hidden players are
   included once `MIN_STATS` players (default 5) have finished the day; before that only visible players
   count, so that one hidden score can't be read straight off the average early in the day.
3. A caller who is hidden also gets `rank` and `of`: their own place among everyone who finished. Visible
   players get no `rank` (they read it off the board), so they get no count of hidden players either.

What this does not do: once several people have played, someone who records the average before and after an
unnamed player finishes can work out that one player's number of correct answers, without the name. The
average includes hidden players by design; names and scores are never sent.

## Trial data

Nothing is imported for the Vitol build: the leaderboard and the schedule start fresh on Day 1 (see
`MIGRATION.md`). `import.mjs` belongs to the earlier `company` branch and is kept for reference only; player
records it writes carry a `dept` field this server no longer accepts.

## Test

    node --no-warnings server/test_api.mjs        # who can see what (no browser needed)

    pip install playwright && playwright install chromium
    python3 server/test_e2e.py                    # the page in a real browser

`test_e2e.py` builds a throwaway copy of the site with Day 1 two days ago, starts this server on a temporary
database, signs five people in through the identity header (one of them hidden, one an organiser), plays the
day's set and checks the leaderboard, the mark to market, the hidden player's view and the organiser dashboard.
Screenshots go to `/tmp/ca-e2e/`.
