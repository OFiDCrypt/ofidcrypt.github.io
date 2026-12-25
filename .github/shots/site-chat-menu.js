// Phone pictures of the site's Ask Giddy drawer and main menu (side branch site-chat-menu only; nothing here builds or publishes).
// node site-chat-menu.js <after base url> <before base url> <out dir>
// The chat server is a stand-in (config says open), so no question is ever sent anywhere; every other outside address is refused.
const { chromium } = require("playwright");
const fs = require("fs");
const [AFTER, BEFORE, OUT] = process.argv.slice(2);
const W = 390, H = 844;
const lines = [];
const note = (s) => { lines.push(s); console.log(s); };

async function phone(browser) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" });
  const page = await ctx.newPage();
  await page.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === "localhost") return r.continue();
    if (u.hostname.endsWith("railway.app") && u.pathname.endsWith("/api/chat/config")) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ success: true, open: true }) });
    return r.abort();
  });
  const cdp = await ctx.newCDPSession(page);
  const touch = async (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  // a finger that moves in small steps, like a real swipe; stop: leave it on the glass
  page.swipe = async (x, y0, y1, { steps = 12, stop = false } = {}) => {
    await touch("touchStart", x, y0);
    for (let i = 1; i <= steps; i++) { await touch("touchMove", x, y0 + ((y1 - y0) * i) / steps); await page.waitForTimeout(16); }
    if (!stop) await touch("touchEnd");
  };
  page.lift = () => touch("touchEnd");
  return page;
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const box = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height) }; });
const tapAt = async (page, sel) => { const b = await box(page, sel); await page.touchscreen.tap((b.left + b.right) / 2, (b.top + b.bottom) / 2); };

(async () => {
  const browser = await chromium.launch();

  // ---- Before: the chat as it is live today
  {
    const page = await phone(browser);
    await page.goto(BEFORE + "/shop.html", { waitUntil: "load" });
    await page.waitForTimeout(800);
    await tapAt(page, ".tabs [data-ask-giddy]");
    await page.waitForTimeout(900);
    await shot(page, "0-before-chat-open");
    note(`before: text box has the cursor on open: ${await page.evaluate(() => document.activeElement?.name === "q")}`);
    await page.close();
  }

  // ---- After
  const page = await phone(browser);
  page.on("pageerror", (e) => note("FAIL page error: " + e.message));
  await page.goto(AFTER + "/shop.html", { waitUntil: "load" });
  await page.waitForTimeout(800);

  // 1. chat opens docked, no cursor in the text box, chat button on beside Shop
  await tapAt(page, ".tabs [data-ask-giddy]");
  await page.waitForTimeout(900);
  await shot(page, "1-chat-open");
  const focusQ = await page.evaluate(() => document.activeElement?.name === "q");
  note(`${focusQ ? "FAIL" : "ok"} chat open: text box has the cursor: ${focusQ} (no keyboard)`);
  const d = await box(page, ".askg"), n = await box(page, ".tabs");
  note(`${Math.abs(d.bottom - n.top) <= 2 ? "ok" : "FAIL"} drawer bottom ${d.bottom}, nav top ${n.top} (docked)`);
  const on = await page.$eval(".tabs [data-ask-giddy]", (a) => a.getAttribute("aria-expanded"));
  const shopOn = await page.$eval('.tabs a[aria-current="page"]', (a) => getComputedStyle(a).color);
  note(`${on === "true" ? "ok" : "FAIL"} chat button on: ${on}; Shop button colour ${shopOn}`);
  note(`${(await page.$(".askg-close")) ? "FAIL" : "ok"} no close button`);
  await page.screenshot({ path: `${OUT}/2-chat-header-close-up.png`, clip: { x: d.left, y: d.top, width: d.right - d.left, height: 70 } });

  // 3. tapping the text box: cursor goes in (a real phone shows its keyboard then)
  await tapAt(page, ".askg-form input");
  await page.waitForTimeout(400);
  note(`${(await page.evaluate(() => document.activeElement?.name === "q")) ? "ok" : "FAIL"} tap on the text box puts the cursor in`);
  const d2 = await box(page, ".askg");
  note(`${Math.abs(d2.bottom - n.top) <= 2 ? "ok" : "FAIL"} drawer still docked with the cursor in and no keyboard: bottom ${d2.bottom}`);
  await page.evaluate(() => document.activeElement.blur());

  // 4. swipe the chat down by its header: it follows the finger
  const hd = await box(page, ".askg header");
  await page.swipe(W / 2, hd.top + 10, hd.top + 10 + 150, { stop: true });
  await page.waitForTimeout(100);
  await shot(page, "3-chat-mid-swipe");
  const mid = await box(page, ".askg");
  note(`${mid.top - d.top > 120 ? "ok" : "FAIL"} chat follows the finger: moved ${mid.top - d.top}px of 150`);
  await page.lift();
  await page.waitForTimeout(700);
  const closed = await page.$eval(".askg", (e) => !e.classList.contains("open"));
  note(`${closed ? "ok" : "FAIL"} chat closed after the swipe`);
  await shot(page, "4-chat-closed-after-swipe");

  // 4b. a quick flick down closes it too; a short slow pull settles back
  await tapAt(page, ".tabs [data-ask-giddy]");
  await page.waitForTimeout(900);
  await page.evaluate(() => { window.__t = []; document.querySelector(".askg header").addEventListener("pointermove", (e) => window.__t.push(Math.round(e.timeStamp))); });
  const t0 = Date.now();
  await page.swipe(W / 2, hd.top + 10, hd.top + 10 + 60, { steps: 4 });
  note(`flick took ${Date.now() - t0} ms; move times ${await page.evaluate(() => window.__t.map((t, i, a) => t - a[0]).join(","))}`);
  await page.waitForTimeout(700);
  note(`${(await page.$eval(".askg", (e) => !e.classList.contains("open"))) ? "ok" : "FAIL"} quick flick closes the chat`);
  await tapAt(page, ".tabs [data-ask-giddy]");
  await page.waitForTimeout(900);
  await page.swipe(W / 2, hd.top + 10, hd.top + 10 + 40, { stop: true, steps: 10 });
  await page.waitForTimeout(300);
  await page.lift();
  await page.waitForTimeout(700);
  const chatBack = await box(page, ".askg");
  note(`${(await page.$eval(".askg", (e) => e.classList.contains("open"))) && Math.abs(chatBack.bottom - n.top) <= 2 ? "ok" : "FAIL"} short slow pull: chat settles back docked`);
  // 4c. the header's menu button closes the open chat
  await tapAt(page, ".menu-btn");
  await page.waitForTimeout(600);
  note(`${(await page.$eval(".askg", (e) => !e.classList.contains("open"))) ? "ok" : "FAIL"} menu button closes the chat`);
  await page.touchscreen.tap(W / 2, 760);
  await page.waitForTimeout(500);

  // 5. main menu open
  await tapAt(page, ".menu-btn");
  await page.waitForTimeout(500);
  await shot(page, "5-menu-open");
  const sh = await box(page, "#menu");

  // 6. swipe the menu up: it follows the finger and fades
  await page.swipe(W / 2, sh.bottom - 30, sh.bottom - 30 - 110, { stop: true });
  await page.waitForTimeout(100);
  await shot(page, "6-menu-mid-swipe");
  const m2 = await box(page, "#menu");
  note(`${sh.top - m2.top > 80 ? "ok" : "FAIL"} menu follows the finger: moved ${sh.top - m2.top}px of 110`);
  await page.lift();
  await page.waitForTimeout(600);
  const mClosed = await page.$eval(".menu-btn", (b) => b.getAttribute("aria-expanded") === "false");
  note(`${mClosed ? "ok" : "FAIL"} menu closed after the swipe`);
  await shot(page, "7-menu-closed-after-swipe");

  // 7. a short swipe settles back open
  await tapAt(page, ".menu-btn");
  await page.waitForTimeout(500);
  await page.swipe(W / 2, sh.bottom - 30, sh.bottom - 30 - 30, { steps: 10, stop: true });
  await page.waitForTimeout(300);
  await page.lift();
  await page.waitForTimeout(500);
  const stays = await page.$eval(".menu-btn", (b) => b.getAttribute("aria-expanded") === "true");
  const back = await box(page, "#menu");
  note(`${stays && Math.abs(back.top - sh.top) <= 1 ? "ok" : "FAIL"} short swipe: menu settles back open`);

  // 8. a tap on empty space under the menu closes it and goes nowhere
  const url = page.url();
  await page.touchscreen.tap(W / 2, sh.bottom + 120);
  await page.waitForTimeout(500);
  const tapClosed = await page.$eval(".menu-btn", (b) => b.getAttribute("aria-expanded") === "false");
  note(`${tapClosed && page.url() === url ? "ok" : "FAIL"} tap outside closes the menu (still on ${page.url().replace(AFTER, "")})`);
  await shot(page, "8-menu-closed-by-tap-outside");

  // 9. a tap on a link outside (the lower nav) only closes the menu
  await tapAt(page, ".menu-btn");
  await page.waitForTimeout(500);
  await tapAt(page, '.tabs a[aria-label="Wallet"]');
  await page.waitForTimeout(600);
  const navClosed = await page.$eval(".menu-btn", (b) => b.getAttribute("aria-expanded") === "false");
  note(`${navClosed && page.url() === url ? "ok" : "FAIL"} tap on the Wallet button outside the menu only closes it`);

  // 10. small phone, 320 px wide: header fits
  const small = await browser.newContext({ viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" });
  const sp = await small.newPage();
  await sp.route("**/*", (r) => { const u = new URL(r.request().url()); if (u.hostname === "localhost") return r.continue(); if (u.pathname.endsWith("/api/chat/config")) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"success":true,"open":true}' }); return r.abort(); });
  await sp.goto(AFTER + "/shop.html", { waitUntil: "load" });
  await sp.waitForTimeout(800);
  await tapAt(sp, ".tabs [data-ask-giddy]");
  await sp.waitForTimeout(900);
  await sp.screenshot({ path: `${OUT}/9-chat-open-320px.png` });

  fs.writeFileSync(`${OUT}/result.txt`, lines.join("\n") + "\n");
  await browser.close();
})().catch((e) => { console.error(e); fs.writeFileSync(`${OUT}/result.txt`, lines.join("\n") + "\nFAIL " + e.message + "\n"); process.exit(1); });
