/* Ask Giddy, the website's panel: slides up out of the lower nav (the shared .tabs-drawer in liquidity/tabs.css,
   from the Trip Sheet's add-trip drawer), with the drawer's inset top line and shade.
   Everything about the conversation comes from the shared chat core that Giddy's Blinko also uses
   (apps/giddys-blinko/src/chat/chatCore.js, the giddys-blinko channel's file; never edited here): the server call,
   the visit's session id, the greeting and kind lines, limits, the Online check and the typing pace.
   This file only draws it, in the site's look. The game draws the same core in its own side drawer.

   Cloudflare Turnstile (team 2's server, when GET /api/chat/config says turnstile.required): the core sends the
   question, so this panel hands it a fetch that adds turnstileToken to each question (one token each, reset after)
   and turns the check's own answers into lines the core already shows. Turnstile loads only when required
   (liquidity/chat/turnstile.js, removable). What should move into the core one day is marked "core:" below.

   Files beside this one: site-panel.css (the look), keyboard-pin.js (keeps the drawer on top of a phone keyboard while the
   text box has the cursor; loaded with this file, so it is ready before the keyboard starts to open), turnstile.js (the
   human check). The page lock behind the open drawer is the site's one lock for every panel, in liquidity/core.js.

   mount({ anchor, page, fetch }) -> { open(), close(), isOpen() }
     anchor: the lower nav (.tabs) the drawer slides out of; fetch: optional stand-in for window.fetch (previews, tests). */
import { pinAboveKeyboard } from "./keyboard-pin.js";
await import(new URL("../../apps/giddys-blinko/src/chat/chatCore.js", import.meta.url).href);
const Core = globalThis.GiddyChatCore;

const PLACE = "site"; // tells the server this question comes from the website, so it answers as the site's general helper
const WORDS = {
  hello: "Hi, I'm Giddy. Ask me about the shop, your wallet, the cards, the Cash Wheel or Blinko.",
  placeholder: "Ask a question",
  send: "Send",
  off: "Chat isn't switched on yet. Check back soon. The docs have the basics in the meantime.",
  resting: "Giddy is resting for today. Check back tomorrow. The docs have the basics in the meantime.",
};
// Email addresses an answer may turn into mail buttons (core: these could move into the core's WORDS one day so the game's
// panel gets them too). Add an address here when Giddy is told about a new one in giddy-key-swaps knowledge.js.
const EMAILS = ["hello@giddys.ca", "me@ofidcrypt.com"];
/** The known addresses in a piece of text, each once, in the order they first appear. */
export function emailsIn(text) {
  const seen = [];
  for (const m of String(text || "").toLowerCase().matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g)) {
    const addr = m[0].replace(/\.+$/, ""); // a full stop after the address ends the sentence, not the address
    if (EMAILS.includes(addr) && !seen.includes(addr)) seen.push(addr);
  }
  return seen;
}
// Lines for the check's own answers (core: these belong with the core's WORDS once it knows the codes)
const CHECK_WORDS = {
  unavailable: "The safety check isn't available just now. Try again in a moment.",
  failed: "Giddy couldn't check this device just now. Try again in a moment.",
};

/** The fetch the core uses for this panel: adds a Turnstile token to each question when the server's config asks
    for one, retries once on check_failed, and turns the check's own answers into lines the core shows as Giddy's words. */
export function guardedFetch(base, checkBox, loadCheck = () => import("./turnstile.js")) {
  let check = null, required = false;
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const codeOf = async (res) => (res.status >= 400 ? res.clone().json().then((b) => b?.code || b?.error?.code || b?.error || "", () => "") : "");
  return async function guarded(url, init = {}) {
    if ((init.method || "GET").toUpperCase() !== "POST") {
      const res = await base(url, init);
      try { // read the config's turnstile part without using up the core's copy of the answer
        const cfg = await res.clone().json();
        required = !!cfg?.turnstile?.required && !!cfg.turnstile.siteKey;
        if (required && !check) check = (await loadCheck()).createCheck(checkBox, cfg.turnstile);
      } catch { /* not JSON: the core treats it as offline */ }
      return res;
    }
    if (!required || !check) return base(url, init);
    const send = async () => {
      const token = await check.get();
      const body = Object.assign(JSON.parse(init.body), { turnstileToken: token });
      return base(url, Object.assign({}, init, { body: JSON.stringify(body) }));
    };
    try {
      let res = await send();
      let code = await codeOf(res);
      if (code === "check_failed") { check.reset(); res = await send(); code = await codeOf(res); } // a new token, sent once more
      // core: it reads 403 and 503 as "switched off"; until it knows these codes, hand it a line it shows as Giddy's own words
      if (code === "check_unavailable") return reply(429, { success: false, code, message: CHECK_WORDS.unavailable });
      if (code === "check_failed") return reply(429, { success: false, code, message: CHECK_WORDS.failed });
      return res; // "wrong_address" comes only after team 2 moves the chat to api.giddys.ca; then the address changes (core: DEFAULT_URL)
    } catch {
      return reply(429, { success: false, code: "check_failed", message: CHECK_WORDS.failed });
    } finally {
      check.reset(); // one token per question
    }
  };
}

let styled = false;
function addStyles() {
  if (styled) return;
  styled = true;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL("site-panel.css", import.meta.url).href;
  document.head.append(link);
}

export function mount({ anchor, fetch } = {}) {
  addStyles();
  const btn = anchor?.querySelector("[data-ask-giddy]");
  const shade = document.createElement("div");
  shade.className = "tabs-shade";
  const el = document.createElement("section");
  el.className = "tabs-drawer askg";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-labelledby", "askgT");
  el.tabIndex = -1;
  el.innerHTML = `<button class="tabs-drawer-line" type="button" aria-label="Close"></button>
    <header><span class="askg-side" aria-hidden="true"></span><h2 id="askgT"><span class="askg-emoji" aria-hidden="true">💬</span>Ask Giddy</h2><span class="askg-dot" aria-live="polite"><i></i><b>Offline</b></span></header>
    <div class="askg-log" aria-live="polite"></div>
    <form class="askg-form"><input name="q" maxlength="${Core.MAX_CHARS}" autocomplete="off" enterkeyhint="send" aria-label="Your question"><button type="submit">${WORDS.send}</button></form>`;
  document.body.append(shade, el);
  const log = el.querySelector(".askg-log");
  const form = el.querySelector(".askg-form");
  const input = form.q;
  const sendBtn = form.querySelector("button");
  const dot = el.querySelector(".askg-dot");
  input.placeholder = WORDS.placeholder;

  // ---------- Turnstile, only when the server asks for it ----------
  const checkBox = document.createElement("div");
  checkBox.className = "askg-check";
  form.before(checkBox); // Turnstile's box, if it ever has to be ticked, sits just above the text box
  const guarded = guardedFetch(fetch || globalThis.fetch.bind(globalThis), checkBox);

  const talk = new Core.Conversation({
    url: Core.DEFAULT_URL,
    place: PLACE,
    words: WORDS,
    fetch: guarded,
    onChange: () => render(),
    onService: (state) => showService(state),
  });

  // ---------- drawing the conversation ----------
  const shown = new WeakSet(); // lines already on screen (new ones ease in, as the core's MOTION says)
  let typing = 0;
  function line(item) {
    const div = document.createElement("div");
    div.className = "askg-b" + (item.who === "me" ? " me" : "") + (item.note ? " note" : "") + (item.thinking ? " thinking" : "");
    if (item.thinking) div.innerHTML = '<span class="askg-dots" aria-label="Giddy is thinking"><i></i><i></i><i></i></span>';
    else div.textContent = item.text; // plain text only, never HTML
    return div;
  }
  // The buttons under one of Giddy's answers: the site links the server named (https only, checked by the core), then a
  // mail button for each known address the answer mentions. Only addresses in EMAILS become buttons, so a made-up
  // address in an answer stays plain text, the same rule the server keeps for links (giddy-key-swaps links.js).
  function links(item) {
    const list = [...(item.links || [])];
    if (item.who === "giddy" && !item.thinking) {
      for (const addr of emailsIn(item.text)) list.push({ label: addr, url: "mailto:" + addr });
    }
    if (!list.length) return null;
    const row = document.createElement("div");
    row.className = "askg-links";
    for (const l of list) {
      const a = document.createElement("a");
      a.href = l.url; a.textContent = l.label;
      if (!l.url.startsWith("mailto:")) { a.target = "_blank"; a.rel = "noopener"; } // mail opens the mail app in place
      row.append(a);
    }
    return row;
  }
  function render() {
    cancelAnimationFrame(typing);
    log.textContent = "";
    for (const item of talk.items) {
      const b = line(item);
      log.append(b);
      if (!shown.has(item)) { shown.add(item); b.classList.add("in"); }
      const row = links(item);
      if (row) log.append(row);
      if (item.who === "giddy" && item.at && !item.thinking) typeOut(b, item, row);
    }
    busy(talk.busy);
    log.scrollTop = log.scrollHeight;
  }
  // Giddy's answer types itself out at the shared pace (the core's typed / typingMs), once
  function typeOut(b, item, row) {
    const all = Core.typingMs(item.text);
    if (Date.now() - item.at >= all || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (row) row.hidden = true;
    const step = () => {
      const ms = Date.now() - item.at;
      b.textContent = item.text.slice(0, Core.typed(item.text, ms));
      log.scrollTop = log.scrollHeight;
      if (ms < all) typing = requestAnimationFrame(step);
      else if (row) row.hidden = false;
    };
    step();
  }
  function busy(on) { sendBtn.disabled = on; }
  function showService(state) {
    dot.classList.toggle("on", state === "online");
    dot.querySelector("b").textContent = state === "online" ? talk.words.online : talk.words.offline;
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q || talk.busy) return;
    input.value = "";
    talk.send(q);
  });

  // ---------- opening and closing ----------
  // The site's one page lock (liquidity/core.js, LiquidityPageLock); the class by hand only on a page without core.js.
  const pageLock = (on) => (window.LiquidityPageLock ? LiquidityPageLock.set("ask-giddy", on) : document.body.classList.toggle("is-locked", on));
  // Opening never puts the cursor in the text box, so no keyboard pops up: the drawer slides up out of the lower nav and stays
  // docked on it (Madden, Dec 25). Only while the text box has the cursor does the keyboard pin (./keyboard-pin.js) run: with a
  // keyboard up it keeps the drawer sitting right on top of the keyboard, frame by frame, and shrinks it to fit the space that
  // is left above; with no keyboard the drawer sits on the nav. The page behind is held still the whole time the drawer is
  // open (the page lock in liquidity/core.js), so the view can't slide under the keyboard.
  const fit = () => { if (anchor) el.style.setProperty("--tabs-h", Math.round(anchor.getBoundingClientRect().height) + "px"); };
  let pin = null, open = false;
  const place = ({ covered, room, open: keyboard }) => {
    const tabs = anchor ? anchor.getBoundingClientRect().height : 0;
    // The drawer rests on the nav; the keyboard covers the nav too, so it lifts by what is covered beyond the nav.
    el.style.setProperty("--lift", (keyboard ? Math.max(0, Math.round(covered - tabs)) : 0) + "px");
    if (keyboard) {
      // Fit between the site's header (when it shows at the top of what can be seen) and the keyboard, with a small gap,
      // so the drawer's own header (Ask Giddy, Online) is never tucked under the site's.
      const seenTop = innerHeight - covered - room;
      const head = document.querySelector(".header")?.getBoundingClientRect();
      const top = Math.max(seenTop, head && head.bottom > seenTop ? head.bottom : seenTop) + 8;
      el.style.setProperty("--room", Math.max(160, Math.round(innerHeight - covered - top)) + "px");
    } else el.style.removeProperty("--room");
  };
  // Started in the focus itself, before the keyboard starts to open: on Android it tells Chrome to lay the keyboard over the
  // page (keyboard-pin.js), and that has to happen before Chrome moves the page for the keyboard.
  const pinKeys = () => { if (!pin && open) pin = pinAboveKeyboard({ onChange: place }); };
  const unpinKeys = () => { pin?.stop(); pin = null; }; // stop() reports nothing covered, so the drawer settles back on the nav
  input.addEventListener("focus", pinKeys);
  input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== input) unpinKeys(); }, 0));
  const set = (on) => {
    if (on === open) return;
    open = on;
    fit();
    el.classList.toggle("open", on);
    shade.classList.toggle("open", on);
    pageLock(on); // the page behind never scrolls while the drawer is open
    btn?.setAttribute("aria-expanded", String(on)); // the lower nav's chat button shows as on while the chat is open
    if (on) {
      talk.checkService(); // a GET, never a question: free, counts against no limit
      el.focus({ preventScroll: true }); // the drawer, not the text box: no keyboard until the text box is tapped
    } else {
      if (document.activeElement === input) input.blur();
      unpinKeys();
      if (el.contains(document.activeElement)) btn?.focus({ preventScroll: true });
    }
  };
  addEventListener("resize", fit);
  el.querySelector(".tabs-drawer-line").onclick = () => set(false);
  shade.onclick = () => set(false);
  // A touch anywhere else outside the drawer (the header, its menu button) closes it too; the lower nav keeps its own buttons.
  document.addEventListener("pointerdown", (e) => {
    if (open && !el.contains(e.target) && !shade.contains(e.target) && !anchor?.contains(e.target)) set(false);
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) set(false); });

  // Swipe the drawer down by its top (the line and the header) to close it: it follows the finger, and the shade fades with it.
  // Let go past a quarter of its height, or with a quick flick, and it slides on down behind the nav; otherwise it settles back.
  const grip = [el.querySelector(".tabs-drawer-line"), el.querySelector("header")];
  let drag = null, eatTap = 0;
  const onDown = (e) => {
    if (!open || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dy: 0, on: false, t: e.timeStamp, last: e.clientY, lastT: e.timeStamp, v: 0, from: e.currentTarget };
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dy) < 6 || Math.abs(dy) < Math.abs(dx)) return;
      drag.on = true;
      try { drag.from.setPointerCapture(e.pointerId); } catch {}
      el.style.transition = "none"; shade.style.transition = "none";
    }
    const dt = e.timeStamp - drag.lastT;
    if (dt > 0) drag.v = (e.clientY - drag.last) / dt; // px per ms, down is positive
    drag.last = e.clientY; drag.lastT = e.timeStamp;
    drag.dy = dy > 0 ? dy : dy / 4; // pulling up only stretches a little
    el.style.transform = `translate(-50%, ${drag.dy}px)`;
    shade.style.opacity = String(Math.max(0, 1 - Math.max(0, drag.dy) / (el.offsetHeight || 1)));
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.on) return;
    eatTap = Date.now(); // a swipe on the line is not also a tap on it
    if (e.timeStamp - d.lastT > 120) d.v = 0; // the finger stopped before it lifted: no flick
    el.style.transition = ""; shade.style.transition = "";
    el.style.transform = ""; shade.style.opacity = ""; // from where the finger left it: on down to closed, or back up to open
    const quick = d.dy > 40 && e.timeStamp - d.t < 300; // a short, fast flick
    if (d.dy > el.offsetHeight / 4 || d.v > 0.5 || quick) set(false);
  };
  for (const g of grip) {
    g.style.touchAction = "none";
    g.addEventListener("pointerdown", onDown);
    g.addEventListener("pointermove", onMove);
    g.addEventListener("pointerup", onUp);
    g.addEventListener("pointercancel", onUp);
  }
  el.querySelector(".tabs-drawer-line").addEventListener("click", (e) => {
    if (eatTap && Date.now() - eatTap < 800) e.stopImmediatePropagation();
    eatTap = 0;
  }, true);

  render();
  showService(talk.service);
  return { open: () => set(true), close: () => set(false), isOpen: () => open };
}
