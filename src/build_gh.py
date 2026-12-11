"""Build Crude Awakening (Vitol build) -> docs/index.html

  python3 src/build_gh.py

One build: the internal score store behind company sign-in (server/). Day 1 comes from src/launch.txt
(a London date, or TBD until it is fixed; env LAUNCH overrides it for local tests). Day 1 can never
change once people have played: tools/check-launch.js enforces that in the pipeline.
The GitHub trial page (Firebase) is built from branch main, not from here.
dbq.js (the built-in daily questions) is checked in; it was extracted from the trial page on 11 Dec 2026.
"""
import os, re, sys

SRC = os.path.dirname(os.path.abspath(__file__))
OUTDIR = os.environ.get("OUTDIR", os.path.join(SRC, "..", "docs"))

LAUNCH_TXT = (os.environ.get("LAUNCH") or open(os.path.join(SRC, "launch.txt"), encoding="utf-8").read()).strip()
if LAUNCH_TXT.upper() == "TBD": LAUNCH = "2099-01-01"     # not fixed yet: the page shows "opening soon"
elif re.fullmatch(r"\d{4}-\d{2}-\d{2}", LAUNCH_TXT): LAUNCH = LAUNCH_TXT
else: sys.exit("build_gh: src/launch.txt must hold a date (YYYY-MM-DD) or TBD")

r = lambda f: open(os.path.join(SRC, f), encoding="utf-8").read()
def must_replace(s, old, new, what):
    if old not in s: sys.exit("build_gh: couldn't find " + what)
    return s.replace(old, new, 1)

core = r("daily-core.js")
core, n = re.subn(r'const LAUNCH = "\d{4}-\d{2}-\d{2}";', 'const LAUNCH = "%s";' % LAUNCH, core, count=1)
if n != 1: sys.exit("build_gh: LAUNCH line not found")
core += "\n" + r("gh_topics.js")     # topic check helpers (word weights, clash test)
core += "\n" + r("vitol_sched.js")   # Vitol build: category quotas, fresh Day 1 (replaces buildSchedule, setTopics, setSkips)

d = r("daily.html")
for k, f in [("BANK", "bank.js"), ("DAILYBANK", "dbq.js"), ("BATCH1", "batch1.js"), ("BATCH2", "batch2.js")]:
    d = must_replace(d, "/*%s*/" % k, r(f), k)
d = must_replace(d, "/*CORE*/", core, "CORE")
d = must_replace(d, "QBY = q; POOLS = pools(DB, list);", "QBY = q; POOLS = pools(DB, list); setTopics(QBY, list);", "topics hook")

# 1) Company sign-in + score store instead of claude.use("db") / claude.use("user")
OLD_INIT = '''    if (window.claude && claude.use) {
      const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
      S.db = db; S.user = user;
      if (user) { try { S.uid = await user.id(); } catch(e){} try { S.owner = !!user.isOwner(); } catch(e){} }
    }'''
NEW_INIT = '''    if (window.FBDB) {
      const g = await window.FBDB.start();
      S.db = g.db; S.uid = g.uid; S.owner = g.owner;
    }'''
d = must_replace(d, OLD_INIT, NEW_INIT, "init block")

# 2) Messages that mention claude.ai / Claude permissions
d = must_replace(d, '<b>Sign in to play</b>', '<b>Can&#39;t reach the leaderboard</b>', "fail title")
d = must_replace(d,
    'Crude Awakening needs you signed in to claude.ai, with access to this page, so your scores can go on the leaderboard. If you were sent a link, ask the organiser to invite you by email.',
    "Couldn&#39;t reach the game server. Reload the page. If it keeps happening, tell the organiser.",
    "fail text")
d = must_replace(d,
    'e && e.code === "invalid_argument" ? "You don\'t have permission to play here yet. Ask the organiser to invite you."',
    'e && (e.code === "permission-denied" || e.code === "invalid_argument") ? "That couldn\'t be saved (not allowed). Reload and try again."',
    "save error text")

# 2b) Robustness for the trial (seen 23 Nov: some players had to reload while joining)
#  - a slow first connection no longer leaves the page stuck on the error card
#  - other players joining no longer re-draws the join form under someone who is typing
d = must_replace(d, 'if (S.db && S.uid) subscribe(); else S.failed = true;',
    'if (S.db && S.uid) { S.failed = false; subscribe(); } else S.failed = true;', "init subscribe")
d = must_replace(d, 'setTimeout(() => { if (!S.ready) { S.ready = true; S.failed = true; render(); } }, 10000);',
    'setTimeout(() => { if (!S.ready) { S.ready = true; S.failed = true; render(); } }, 25000);', "init timeout")
d = must_replace(d, 'S.players = m; S.loaded = true; render();',
    'const first = !S.loaded; S.players = m; S.loaded = true; const joining = !me() || !me().name || S.view === "profile"; if (first || !joining) render();', "players render")

# 2b1) No combo bonus from GH_NOCOMBO (set in gh_header.js)
d = must_replace(d, "const pts = points(ok, ms, ok ? run + 1 : 0);", "const pts = points(ok, ms, ok && P.key < GH_NOCOMBO ? run + 1 : 0);", "combo off")
d = must_replace(d, """    '<li><b>Combo bonus:</b> +100 for each consecutive correct answer after the first, up to +400 per question.</li>' +""",
    "", "combo rules text")

# 2d) Theme + masthead with the organiser's daily note and the mark to market
_h0, _h1 = d.find("function header(){"), d.find("function failCard(){")
if _h0 < 0 or _h1 < _h0: sys.exit("build_gh: header() not found")
d = d[:_h0] + r("gh_header.js").replace("__OILSVG__", r("gh_drip.svg").strip()) + d[_h1:]
d = must_replace(d, "</head>", '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
    '<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,200..800&family=Instrument+Sans:wght@400..700&display=swap" rel="stylesheet">\n<style>\n' + r("gh_theme.css") + '</style>\n</head>', "head")

# 3) Score-store adapter: the game expects a Claude-style db (update = deep merge, set = replace)
ADAPTER = r("company_adapter.js").replace("/*ADMIN*/", r("gh_admin.js") + r("gh_insights.js"), 1)
FOOT = '<div class="wrap" id="app"></div>\n<div id="orgfoot" style="text-align:center;font-size:12px;opacity:.55;margin:18px 0 28px"></div>\n'
d = must_replace(d, '<div class="wrap" id="app"></div>\n', FOOT + ADAPTER, "app div")
d = must_replace(d, '<style>', '<style>\n#orgfoot a{color:inherit}', "style tag")

assert "claude.use" not in d, "Claude API still referenced"
assert "firebase" not in d.lower().replace("fbdb", ""), "Firebase still referenced"
os.makedirs(os.path.join(OUTDIR, "bank"), exist_ok=True)
open(os.path.join(OUTDIR, "index.html"), "w", encoding="utf-8").write(d)
ix = os.path.join(OUTDIR, "bank", "index.json")
if not os.path.exists(ix): open(ix, "w").write('{"batches": []}\n')
print(os.path.join(OUTDIR, "index.html"), len(d) // 1024, "KB · Day 1:", LAUNCH_TXT)
