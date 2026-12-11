"""End-to-end test of the Vitol build in a real browser.

    pip install playwright && playwright install chromium
    python3 server/test_e2e.py

Builds a throwaway copy of the site with Day 1 two days ago, starts the score store on a temporary
database, then signs in five people through the identity header: three play (one of them with
"Hide my result" ticked), one looks on, one is the organiser. Screenshots go to /tmp/ca-e2e/.
"""
import asyncio, datetime, os, shutil, subprocess, sys, tempfile, time, urllib.request
from zoneinfo import ZoneInfo
from playwright.async_api import async_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
PORT = int(os.environ.get("PORT", "8099")); BASE = "http://localhost:%d/" % PORT
SHOTS = "/tmp/ca-e2e"; os.makedirs(SHOTS, exist_ok=True)
fails = []
def ok(cond, msg):
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond: fails.append(msg)

def build(launch):
    site = tempfile.mkdtemp(prefix="ca-site-")
    shutil.copytree(os.path.join(ROOT, "docs", "bank"), os.path.join(site, "bank"))
    subprocess.run([sys.executable, os.path.join(ROOT, "src", "build_gh.py")], check=True, env=dict(os.environ, LAUNCH=launch, OUTDIR=site), stdout=subprocess.DEVNULL)
    return site
def serve(site):
    env = dict(os.environ, PORT=str(PORT), STATIC_DIR=site, DB_FILE=os.path.join(site, "t.db"), ADMINS="boss@co.com", MIN_STATS="3", DEV_USER="", NAME_HEADER="x-forwarded-name")
    p = subprocess.Popen(["node", "--no-warnings", os.path.join(ROOT, "server", "server.mjs")], env=env, stdout=subprocess.DEVNULL)
    for _ in range(50):
        try: urllib.request.urlopen(BASE + "healthz", timeout=1); return p
        except Exception: time.sleep(0.2)
    p.kill(); raise SystemExit("server did not start")

async def open_as(b, email, errs, sso_name=None):
    h = {"x-forwarded-email": email}
    if sso_name: h["x-forwarded-name"] = sso_name
    ctx = await b.new_context(extra_http_headers=h, viewport={"width": 390, "height": 844})
    await ctx.route("**/fonts.g*/**", lambda r: r.abort())   # web fonts are optional (the page falls back)
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(email + ": " + str(e)))
    pg.on("console", lambda m: errs.append(email + ": console: " + m.text) if m.type == "error" and "ERR_FAILED" not in m.text else None)
    await pg.goto(BASE); await pg.wait_for_selector("#in-name, [data-a='play'], .hero", timeout=15000)
    return pg
async def join(pg, name, hide=False):
    await pg.fill("#in-name", name)
    if hide: await pg.check("#in-hide")
    await pg.click('[data-a="save-profile"]'); await pg.wait_for_selector(".hero", timeout=8000)
async def play(pg, right):
    """Play today's set; `right` = how many to answer (any option; the test doesn't know the answers)."""
    await pg.click('[data-a="play"]')
    for i in range(10):
        await pg.wait_for_selector('[data-a="ans"]', timeout=10000)
        await pg.locator('[data-a="ans"]').nth(i % 4).click()
        await pg.wait_for_selector('.fb', timeout=5000)
    await pg.wait_for_selector("text=Copy result to share", timeout=10000)

async def main():
    london = datetime.datetime.now(ZoneInfo("Europe/London")).date()
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])

        # --- 1. Before Day 1 is set: nobody can play
        site = build("TBD"); srv = serve(site)
        try:
            pg = await open_as(b, "early@co.com", errs, sso_name="Early Bird")
            ok(await pg.input_value("#in-name") == "Early Bird", "name is pre-filled from the company sign-in")
            ok(await pg.locator('[data-a="dept"]').count() == 0, "no team picker on the profile")
            await join(pg, "Early")
            txt = await pg.inner_text("body")
            ok("Opening soon" in txt and await pg.locator('[data-a="play"]').count() == 0, "before Day 1 is set the page says 'Opening soon' and offers no Play button")
            await pg.screenshot(path=SHOTS + "/0-opening-soon.png", full_page=True)
        finally:
            srv.kill(); srv.wait(); shutil.rmtree(site, ignore_errors=True)

        # --- 2. Game open (Day 3)
        site = build(str(london - datetime.timedelta(days=2))); srv = serve(site)
        try:
            a = await open_as(b, "alice@co.com", errs); await join(a, "Alice")
            await a.screenshot(path=SHOTS + "/1-home.png", full_page=True)
            ok("#3" in await a.inner_text(".hero"), "two days after Day 1 the page shows set #3")
            await play(a, 10)
            c = await open_as(b, "carl@co.com", errs)
            await c.screenshot(path=SHOTS + "/2-profile.png", full_page=True)
            await join(c, "Carl", hide=True); await play(c, 10)
            d = await open_as(b, "dana@co.com", errs); await join(d, "Dana"); await play(d, 10)
            for pg in (a, c, d): await pg.reload(); await pg.wait_for_selector(".lb, .hero"); await pg.wait_for_timeout(1500)
            ta, tc, td = [await pg.inner_text("body") for pg in (a, c, d)]
            ok("Alice" in td and "Dana" in ta, "visible players see each other on the board")
            ok("Carl" not in ta and "Carl" not in td, "the hidden player's name appears nowhere for other players")
            lb = await c.inner_text(".lb")
            ok("Carl" not in lb and "Alice" in lb and "Dana" in lb, "the hidden player sees the board without himself")
            ok("hidden from the board" in tc and "you would rank" in tc and "of 3" in tc, "the hidden player sees his private rank among all 3")
            ok("ranked" in ta and "of 2 today" in ta, "visible players are ranked among the 2 on the board")
            ok("across 3 players" in ta and "across 3 players" in tc, "mark to market averages all 3 players, the hidden one included")
            ok("Teams" not in ta and "Trading" not in ta, "no Teams tab")
            await a.screenshot(path=SHOTS + "/3-alice-home.png", full_page=True)
            await c.screenshot(path=SHOTS + "/4-carl-home.png", full_page=True)
            await c.click('[data-a="result"]'); await c.wait_for_selector("text=Copy result to share")
            await c.screenshot(path=SHOTS + "/5-carl-result.png", full_page=True)
            # the API itself gives nothing away
            api = await a.evaluate("fetch('api/col/players').then(r => r.text())")
            ok("Carl" not in api, "the player list the server sends Alice does not contain the hidden player")
            # un-hide
            await c.click('[data-a="home"]') if await c.locator('[data-a="home"]').count() else None
            await c.click('button.me'); await c.uncheck("#in-hide"); await c.click('[data-a="save-profile"]'); await c.wait_for_timeout(800)
            await a.reload(); await a.wait_for_selector(".lb"); await a.wait_for_timeout(1200)
            ok("Carl" in await a.inner_text(".lb"), "after he unticks the box he is back on the board")
            await c.click('button.me'); await c.check("#in-hide"); await c.click('[data-a="save-profile"]'); await c.wait_for_timeout(800)
            # organiser
            o = await open_as(b, "boss@co.com", errs); await join(o, "Boss")
            ok(await a.locator("#admopen").count() == 0 and await o.locator("#admopen").count() == 1, "only the organiser gets the dashboard link")
            ok("Carl" not in await o.inner_text(".lb"), "the organiser's own leaderboard also leaves hidden players off")
            await o.click("#admopen"); await o.wait_for_selector("#lnk"); await o.wait_for_timeout(2000)
            t = await o.inner_text("#lnk")
            ok("Hidden results" in t and "1 of 4 players" in t, "the dashboard reports how many players hide their result")
            await o.click('[data-adm-tab="players"]'); await o.wait_for_timeout(800)
            t = await o.inner_text("#lnk")
            ok("Carl" in t and "hides result" in t, "the organiser sees the hidden player by name, marked as hidden")
            await o.screenshot(path=SHOTS + "/6-dashboard.png", full_page=True)
            await o.click("#lnkclose"); await o.click('[data-a="admin"]'); await o.wait_for_timeout(2500)
            t = await o.inner_text("body")
            ok("docs/bank/settings.json" in t and "Physical trading" in t, "organiser tools preview upcoming sets with their categories")
            await o.screenshot(path=SHOTS + "/7-organiser-tools.png", full_page=True)
        finally:
            srv.kill(); srv.wait(); shutil.rmtree(site, ignore_errors=True)
        # --- 3. Day 1 set but five days away: rehearsal sets
        site = build(str(london + datetime.timedelta(days=5))); srv = serve(site)
        try:
            a = await open_as(b, "alice@co.com", errs); await join(a, "Alice")
            t = await a.inner_text(".hero")
            ok("Opens" in t and await a.locator('[data-a="play"]').count() == 0, "before Day 1 the page says when it opens and offers no Play button")
            o = await open_as(b, "boss@co.com", errs); await join(o, "Boss")
            await o.click('[data-a="admin"]'); await o.wait_for_selector('[data-a="testtoggle"]')
            await o.click('[data-a="testtoggle"]'); await o.wait_for_selector('[data-a="testfresh"]')
            await o.locator('[data-a="testfresh"]').first.click(); await o.wait_for_selector('[data-a="play"]', timeout=30000)
            ok("Rehearsal" in await o.inner_text(".hero"), "an organiser can open a rehearsal set before Day 1")
            await a.reload(); await a.wait_for_selector('[data-a="play"]', timeout=15000)
            await play(a, 10); await a.reload(); await a.wait_for_selector(".lb"); await a.wait_for_timeout(1000)
            ok("Alice" in await a.inner_text(".lb") and "Rehearsal" in await a.inner_text(".hero"), "players can play the rehearsal set and see the rehearsal board")
            await a.screenshot(path=SHOTS + "/8-rehearsal.png", full_page=True)
        finally:
            srv.kill(); srv.wait(); shutil.rmtree(site, ignore_errors=True)
        await b.close()
    bad = [e for e in errs if "favicon" not in e]
    ok(not bad, "no browser errors" + (": " + "; ".join(bad[:5]) if bad else ""))
    print("\n%d FAILED" % len(fails) if fails else "\nall passed"); sys.exit(1 if fails else 0)
asyncio.run(main())
