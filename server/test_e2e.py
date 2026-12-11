import asyncio, sys
from playwright.async_api import async_playwright
import os
BASE=os.environ.get("BASE","http://localhost:8099/")
async def player(b, email, name, team, answers=True):
    ctx = await b.new_context(extra_http_headers={"x-forwarded-email": email}, viewport={"width":390,"height":844})
    pg = await ctx.new_page(); errs=[]
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append("console:"+m.text) if m.type=="error" else None)
    await pg.goto(BASE); await pg.wait_for_timeout(2500)
    await pg.screenshot(path=f"/tmp/{name}-0.png")
    if await pg.locator("#in-name").count():
        await pg.fill("#in-name", name); await pg.click(f'[data-a="dept"][data-v="{team}"]'); await pg.click('[data-a="save-profile"]')
        await pg.wait_for_timeout(1500)
    await pg.screenshot(path=f"/tmp/{name}-1.png")
    if answers:
        await pg.click('[data-a="play"]'); 
        for i in range(10):
            await pg.wait_for_selector('[data-a="ans"]', timeout=8000)
            await pg.locator('[data-a="ans"]').nth(i%4).click()
            await pg.wait_for_timeout(300)
            nxt = pg.locator("button.btn").filter(has_text="Next")
            if await nxt.count(): await nxt.first.click()
            else:
                await pg.wait_for_timeout(2200)
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f"/tmp/{name}-2.png", full_page=True)
    return ctx, pg, errs
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        _, a, ea = await player(b, "alice@co.com", "Alice", "Trading")
        _, c, ec = await player(b, "carl@co.com", "Carl", "Research")
        txt = await c.inner_text("body")
        assert "Alice" in txt, "Carl should see Alice on the leaderboard"; print("leaderboard ok")
        _, o, eo = await player(b, "boss@co.com", "Boss", "Finance", answers=False)
        assert await o.locator("#admopen").count() == 1, "organiser link missing"
        await o.click("#admopen"); await o.wait_for_timeout(2500)
        await o.screenshot(path="/tmp/admin.png")
        assert "Organiser dashboard" in await o.inner_text("#lnk"); print("dashboard ok")
        assert await a.locator("#admopen").count() == 0, "players must not see the organiser link"
        bad = [e for e in ea + ec + eo if "favicon" not in e and "404" not in e]
        print("ERRORS", bad); assert not bad
        await b.close()
asyncio.run(main())
