// Phone pictures and checks of the page lock behind the open Ask Giddy chat (side branch site-scroll-lock only; nothing here builds or publishes).
// node site-scroll-lock.js <after base url> <before base url> <out dir>
// Chromium already ignores page scrolls under overflow: hidden, so the iPhone's flicker can't be filmed here. What is checked instead:
// a finger on the page behind the chat is held (its touchmove is cancelled, which is what stops Safari), the page and the chat stay put,
// the chat's own messages still scroll, and the page scrolls again once the chat closes. The chat server is a stand-in.
const { chromium } = require("playwright");
const fs = require("fs");
const [AFTER, BEFORE, OUT] = process.argv.slice(2);
const W = 390, H = 844;
const lines = [];
const note = (s) => { lines.push(s); console.log(s); };

async function phone(browser, base, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => note("FAIL page error: " + e.message));
  await page.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === "localhost") return r.continue();
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
    if (u.pathname.endsWith("/api/chat/config")) return r.fulfill({ status: 200, contentType: "application/json", headers: cors, body: '{"success":true,"open":true}' });
    if (u.pathname.endsWith("/api/chat") && r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    if (u.pathname.endsWith("/api/chat")) return r.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ success: true,
      reply: "You can browse Giddys Shop now. For orders, email hello@giddys.ca. For business, me@ofidcrypt.com. (Test answer from a stand-in; fake@giddys.ca stays plain.)",
      links: [{ label: "Giddys Shop", url: "https://shop.giddys.ca/" }] }) });
    return r.abort();
  });
  if (opts.keyboard) await page.addInitScript(() => {
    // A stand-in visual viewport, so a keyboard can be "opened": __kb(hidden px at the bottom, how far the view has slid down)
    const real = window.visualViewport;
    const fake = new EventTarget();
    let hidden = 0, top = 0;
    Object.defineProperties(fake, {
      height: { get: () => innerHeight - hidden }, width: { get: () => innerWidth },
      offsetTop: { get: () => top }, offsetLeft: { get: () => 0 }, scale: { get: () => 1 },
      pageTop: { get: () => scrollY + top }, pageLeft: { get: () => 0 },
    });
    Object.defineProperty(window, "visualViewport", { get: () => fake });
    window.__kb = (h, t = 0) => { hidden = h; top = t; fake.dispatchEvent(new Event("resize")); fake.dispatchEvent(new Event("scroll")); };
    void real;
  });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  page.swipe = async (x, y0, y1, steps = 10) => {
    await touch("touchStart", x, y0);
    for (let i = 1; i <= steps; i++) { await touch("touchMove", x, y0 + ((y1 - y0) * i) / steps); await page.waitForTimeout(16); }
    await touch("touchEnd");
  };
  await page.goto(base + "/shop.html", { waitUntil: "load" });
  await page.waitForTimeout(800);
  // record, last in line, whether each finger move was held (cancelled) by the page
  await page.evaluate(() => { window.__held = []; addEventListener("touchmove", (e) => window.__held.push(e.defaultPrevented), { passive: true }); });
  return page;
}
const box = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; });
const tapAt = async (page, sel) => { const b = await box(page, sel); await page.touchscreen.tap((b.left + b.right) / 2, (b.top + b.bottom) / 2); };
const heldShare = (page) => page.evaluate(() => { const h = window.__held; window.__held = []; return h.length ? `${h.filter(Boolean).length} of ${h.length}` : "none"; });

(async () => {
  const browser = await chromium.launch();

  // ---- Before (live today): a finger on the page behind the open chat is not held, so an iPhone scrolls the page
  {
    const page = await phone(browser, BEFORE);
    await page.evaluate(() => scrollTo(0, 600));
    await tapAt(page, ".tabs [data-ask-giddy]");
    await page.waitForTimeout(900);
    await heldShare(page);
    await page.swipe(W / 2, 250, 120);
    note(`before: finger moves on the page behind the chat held: ${await heldShare(page)}`);
    await page.close();
  }

  const page = await phone(browser, AFTER);
  await page.evaluate(() => scrollTo(0, 600));
  await page.waitForTimeout(300);
  await tapAt(page, ".tabs [data-ask-giddy]");
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/1-chat-open-page-scrolled.png` });
  const y0 = await page.evaluate(() => scrollY), d0 = await box(page, ".askg");
  await heldShare(page);

  // 1. a finger on the dark page behind the chat: held, nothing moves
  await page.swipe(W / 2, 250, 60);
  await page.swipe(W / 2, 100, 320);
  await page.waitForTimeout(300);
  const held = await heldShare(page);
  const y1 = await page.evaluate(() => scrollY), d1 = await box(page, ".askg");
  note(`${held.startsWith("0 ") || held === "none" ? "FAIL" : "ok"} finger moves on the page behind the chat held: ${held}`);
  note(`${y1 === y0 && d1.top === d0.top ? "ok" : "FAIL"} page stayed at ${y1} (was ${y0}); chat top ${d1.top} (was ${d0.top})`);

  // 2. a finger on the chat's text box area: held too (the page can't be dragged through the chat)
  const f = await box(page, ".askg-form");
  await page.swipe(W / 2, f.top + 10, f.top - 150);
  await page.waitForTimeout(300);
  note(`${(await page.evaluate(() => scrollY)) === y0 ? "ok" : "FAIL"} finger on the chat's text box: page stayed (${await heldShare(page)} held)`);

  // 3. a long conversation: the chat's messages still scroll under the finger, the page doesn't
  await page.evaluate(() => {
    const log = document.querySelector(".askg-log");
    for (let i = 1; i <= 24; i++) { const b = document.createElement("div"); b.className = "askg-b" + (i % 2 ? " me" : ""); b.textContent = i % 2 ? `Test question ${i}` : `Test answer ${i}, a few words long so the line wraps once or twice on a phone.`; log.append(b); }
    log.scrollTop = log.scrollHeight;
  });
  await page.waitForTimeout(200);
  const lg = await box(page, ".askg-log");
  const s0 = await page.$eval(".askg-log", (e) => e.scrollTop);
  await page.swipe(W / 2, lg.top + 60, lg.bottom - 40);
  await page.waitForTimeout(500);
  const s1 = await page.$eval(".askg-log", (e) => e.scrollTop);
  note(`${s1 < s0 ? "ok" : "FAIL"} chat messages scroll under the finger: ${s0} -> ${s1} (${await heldShare(page)} held)`);
  note(`${(await page.evaluate(() => scrollY)) === y0 ? "ok" : "FAIL"} page still at ${await page.evaluate(() => scrollY)}`);
  await page.screenshot({ path: `${OUT}/2-chat-messages-scrolled.png` });

  // 4. a wheel over the page behind: held
  await page.mouse.move(W / 2, 200);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(300);
  note(`${(await page.evaluate(() => scrollY)) === y0 ? "ok" : "FAIL"} wheel over the page behind: page stayed`);

  // 5. chat closed: the page scrolls again
  await tapAt(page, ".tabs [data-ask-giddy]");
  await page.waitForTimeout(700);
  await page.swipe(W / 2, 600, 300);
  await page.waitForTimeout(600);
  const y5 = await page.evaluate(() => scrollY);
  note(`${y5 !== y0 ? "ok" : "FAIL"} chat closed: the page scrolls again (${y0} -> ${y5}); moves held: ${await heldShare(page)}`);
  await page.screenshot({ path: `${OUT}/3-chat-closed-page-scrolls.png` });

  // 6. a shop sheet (product) still opens and the page behind holds while it's open
  const pic = await page.$(".pcard .pic");
  if (pic) {
    await pic.scrollIntoViewIfNeeded();
    const yb = await page.evaluate(() => scrollY);
    await pic.tap();
    await page.waitForTimeout(700);
    await heldShare(page);
    await page.swipe(W / 2, 80, 20);
    note(`${(await page.evaluate(() => scrollY)) === yb ? "ok" : "FAIL"} product sheet open: page behind stayed (${await heldShare(page)} held)`);
    await page.screenshot({ path: `${OUT}/4-product-sheet-open.png` });
  }

  // 7. emails in an answer become mail buttons beside the link buttons (the answer comes from a stand-in server)
  {
    const p2 = await phone(browser, AFTER, { keyboard: true });
    await tapAt(p2, ".tabs [data-ask-giddy]");
    await p2.waitForTimeout(900);
    await tapAt(p2, ".askg-form input");
    await p2.keyboard.type("How do I order?");
    await p2.keyboard.press("Enter");
    await p2.waitForTimeout(6000);
    const hrefs = await p2.$$eval(".askg-links a", (as) => as.map((a) => a.getAttribute("href")));
    note(`${hrefs.includes("mailto:hello@giddys.ca") && hrefs.includes("mailto:me@ofidcrypt.com") && hrefs.includes("https://shop.giddys.ca/") && !hrefs.some((h) => h.includes("fake")) ? "ok" : "FAIL"} answer buttons: ${hrefs.join(", ")}`);
    await p2.evaluate(() => document.activeElement.blur());
    await p2.waitForTimeout(300);
    await p2.screenshot({ path: `${OUT}/5-email-and-link-buttons.png` });

    // 8. keyboard up (stand-in): the drawer sits right on top of it and fits the space left, frame by frame as the view slides
    const n = await box(p2, ".tabs");
    await tapAt(p2, ".askg-form input");
    await p2.waitForTimeout(300);
    await p2.evaluate(() => window.__kb(336, 0));
    await p2.waitForTimeout(120);
    let d = await box(p2, ".askg");
    const seenBottom = H - 336;
    const hb = (await box(p2, ".header")).bottom;
    note(`${Math.abs(d.bottom - seenBottom) <= 2 && d.top >= hb ? "ok" : "FAIL"} keyboard up: drawer bottom ${d.bottom} on the keyboard's top ${seenBottom}; drawer top ${d.top}, under the site header (${hb})`);
    await p2.screenshot({ path: `${OUT}/6-keyboard-up-drawer-on-top.png` });
    for (const t of [40, 90, 140]) { await p2.evaluate((t) => window.__kb(336, t), t); await p2.waitForTimeout(40); }
    d = await box(p2, ".askg");
    note(`${Math.abs(d.bottom - (seenBottom + 140)) <= 2 && d.top >= 140 + hb ? "ok" : "FAIL"} view slid 140 px down the page: drawer followed (bottom ${d.bottom}, top ${d.top})`);
    await p2.evaluate(() => window.__kb(0, 0));
    await p2.evaluate(() => document.activeElement.blur());
    await p2.waitForTimeout(200);
    d = await box(p2, ".askg");
    note(`${Math.abs(d.bottom - n.top) <= 2 ? "ok" : "FAIL"} keyboard down: drawer back on the nav (${d.bottom} vs ${n.top})`);
    // 9. at the top of the messages, pulling down is held (an iPhone would hand that pull to the page)
    await p2.$eval(".askg-log", (e) => { for (let i = 0; i < 20; i++) { const b = document.createElement("div"); b.className = "askg-b"; b.textContent = "Line " + i; e.append(b); } e.scrollTop = 0; });
    const lg = await box(p2, ".askg-log");
    await heldShare(p2);
    await p2.swipe(W / 2, lg.top + 40, lg.top + 200);
    note(`top of the messages, pulling down: ${await heldShare(p2)} moves held`);
    await p2.close();
  }

  fs.writeFileSync(`${OUT}/result.txt`, lines.join("\n") + "\n");
  await browser.close();
})().catch((e) => { console.error(e); fs.writeFileSync(`${OUT}/result.txt`, lines.join("\n") + "\nFAIL " + e.message + "\n"); process.exit(1); });
