// Checks of the shared page lock (side branch page-lock-shared only; nothing here builds or publishes).
// node page-lock-shared.js <base url> <out dir>
// Every panel now asks LiquidityPageLock (liquidity/core.js) for the lock instead of switching body.is-locked itself.
// Checked: each panel still locks and unlocks the page as before, and two panels at once keep the page locked until both close.
const { chromium } = require("playwright");
const fs = require("fs");
const [BASE, OUT] = process.argv.slice(2);
const lines = [];
const note = (s) => { lines.push(s); console.log(s); };
const ok = (c, s) => note(`${c ? "ok" : "FAIL"} ${s}`);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" });
  const errors = [];
  const open = async (path) => {
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(path + ": " + e.message));
    await page.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.hostname === "localhost") return r.continue();
      if (u.pathname.endsWith("/api/chat/config")) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"success":true,"open":true}' });
      return r.abort();
    });
    await page.goto(BASE + path, { waitUntil: "load" });
    await page.waitForTimeout(900);
    return page;
  };
  const locked = (p) => p.evaluate(() => document.body.classList.contains("is-locked"));
  const tap = async (p, sel) => { const el = await p.$(sel); await el.scrollIntoViewIfNeeded(); const b = await el.boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(700); };

  // 1. the lock itself: counted by owner
  {
    const p = await open("/shop.html");
    const r = await p.evaluate(() => {
      const L = window.LiquidityPageLock, b = () => document.body.classList.contains("is-locked"), out = [];
      L.set("a", true); out.push(b()); L.set("b", true); L.set("a", false); out.push(b()); L.set("b", false); out.push(b()); L.set("b", false); out.push(b());
      return out;
    });
    ok(JSON.stringify(r) === "[true,true,false,false]", `two holders: locked, still locked after one lets go, unlocked after both, a second let-go is harmless ${JSON.stringify(r)}`);

    // 2. menu
    await tap(p, ".menu-btn"); ok(await locked(p), "shop: menu open locks the page");
    await p.touchscreen.tap(195, 760); await p.waitForTimeout(500); ok(!(await locked(p)), "shop: menu closed by a tap outside unlocks it");
    // 3. shop product sheet
    await tap(p, ".pcard .pic"); ok(await locked(p), "shop: product sheet open locks the page");
    await p.keyboard.press("Escape"); await p.evaluate(() => document.getElementById("scrim")?.click()); await p.waitForTimeout(500);
    ok(!(await locked(p)), "shop: product sheet closed unlocks it");
    // 4. Ask Giddy
    await tap(p, ".tabs [data-ask-giddy]"); ok(await locked(p), "shop: Ask Giddy open locks the page");
    await tap(p, ".tabs [data-ask-giddy]"); ok(!(await locked(p)), "shop: Ask Giddy closed unlocks it");
    // 4b. picture: a short conversation, your bubbles clear of the scroll bar on the right
    await tap(p, ".tabs [data-ask-giddy]");
    await p.evaluate(() => {
      const log = document.querySelector(".askg-log");
      for (const [me, t] of [[1, "Hi"], [0, "Hello! How can I help you today?"], [1, "What's OFiDCrypt ?"], [0, "OFiDCrypt is a Canadian family business in British Columbia making simple storefronts, custom apps and digital gifts."], [1, "Tell me about Blinko"], [0, "A free tap-and-drop game: tap to drop, catch 30 and collect the holo cards."]]) {
        const b = document.createElement("div"); b.className = "askg-b" + (me ? " me" : ""); b.textContent = t; log.append(b);
      }
      log.scrollTop = 120;
    });
    await p.waitForTimeout(300);
    const gap = await p.evaluate(() => { const log = document.querySelector(".askg-log"), me = log.querySelector(".askg-b.me"); return Math.round(log.getBoundingClientRect().right - me.getBoundingClientRect().right); });
    ok(gap >= 12, `your bubbles end ${gap}px before the right edge of the message list (scroll bar lane)`);
    await p.screenshot({ path: `${OUT}/chat-bubbles-clear-of-scroll-bar.png` });
    await tap(p, ".tabs [data-ask-giddy]");

    // 5. the old trouble: two panels, one closes. A sheet held open from code while the chat opens and closes over it.
    await p.evaluate(() => window.LiquidityPageLock.set("test-sheet", true));
    await tap(p, ".tabs [data-ask-giddy]");
    await tap(p, ".tabs [data-ask-giddy]");
    ok(await locked(p), "shop: closing Ask Giddy leaves the page locked while another panel still holds it");
    await p.evaluate(() => window.LiquidityPageLock.set("test-sheet", false));
    ok(!(await locked(p)), "shop: unlocked once that panel lets go too");
    await p.close();
  }
  // 6. wallet sheets (the page's own sheets show with style display flex)
  {
    const p = await open("/wallet.html");
    const has = await p.$(".wsheet");
    if (has) {
      await p.evaluate(() => { document.querySelector(".wsheet").style.display = "flex"; });
      await p.waitForTimeout(200);
      ok(await locked(p), "wallet: a sheet showing locks the page");
      await p.evaluate(() => { document.querySelector(".wsheet").style.display = "none"; });
      await p.waitForTimeout(200);
      ok(!(await locked(p)), "wallet: the sheet gone unlocks it");
    } else note("FAIL wallet: no .wsheet found");
    await p.close();
  }
  // 7. docs search (blog)
  {
    const p = await open("/blog/ofidcrypt-evolving-with-web3.html");
    if (await p.$(".search-btn")) {
      await p.evaluate(() => document.querySelector(".search-btn").click()); await p.waitForTimeout(300);
      ok(await locked(p), "blog: search open locks the page");
      await p.keyboard.press("Escape"); await p.waitForTimeout(300);
      ok(!(await locked(p)), "blog: search closed unlocks it");
    } else note("skip blog: no search button on this page");
    await p.close();
  }
  const mine = errors.filter((e) => /liquidity\//.test(e) || /LiquidityPageLock|pageLock/.test(e));
  ok(mine.length === 0, `no page errors from the liquidity files${mine.length ? ": " + mine.join(" | ") : ""}`);
  if (errors.length) note("other page errors (outside sites are blocked in this test): " + errors.slice(0, 4).join(" | "));
  fs.writeFileSync(`${OUT}/result.txt`, lines.join("\n") + "\n");
  await browser.close();
})().catch((e) => { console.error(e); fs.writeFileSync(`${OUT}/result.txt`, lines.join("\n") + "\nFAIL " + e.message + "\n"); process.exit(1); });
