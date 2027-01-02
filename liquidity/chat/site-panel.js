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

   Kept chats (Madden, Jan 2, 2027): a signed-in account's chat carries across pages, with History, a restore prompt in a new visit and
   an email transcript (chat-history.js keeps them on the points engine, chat-history-view.js shows History and Email inside this
   drawer). A guest's chat is never kept, as before. The header: Online on the left, the title in the middle, Email and History on the
   right (History is the round clock button of the wallet and Leaderboard, liquidity/history/history.css .hist-btn).

   Files beside this one: site-panel.css (the look), keyboard-pin.js (keeps the drawer on top of a phone keyboard while the
   text box has the cursor; loaded with this file, so it is ready before the keyboard starts to open), turnstile.js (the
   human check). The drawer itself (shade, page lock, closing by the line, the shade, a touch outside or Escape, the swipe
   down) is the shared one in liquidity/drawer.js, which the app's token drawer uses too; this file adds only the chat.

   mount({ anchor, page, fetch }) -> { open(), close(), isOpen() }
     anchor: the lower nav (.tabs) the drawer slides out of; fetch: optional stand-in for window.fetch (previews, tests). */
import { pinAboveKeyboard } from "./keyboard-pin.js";
import { readChosenCurrency } from "../currency.js"; // the currency the visitor chose in the wallet (CAD when none)
import { createDrawer } from "../drawer.js"; // the shared drawer: shade, page lock, closing, swipe down (liquidity/drawer.js)
import { createChatKeeper } from "./chat-history.js"; // kept chats for a signed-in account (points engine /v1/me/chats)
import { mountHistoryView } from "./chat-history-view.js"; // History and Email, inside this drawer
await import(new URL("../../apps/giddys-blinko/src/chat/chatCore.js", import.meta.url).href);
const Core = globalThis.GiddyChatCore;

const PLACE = "site"; // tells the server this question comes from the website, so it answers as the site's general helper
const WORDS = {
  hello: "Hi, I'm Giddy. Ask me about the shop, your wallet, the cards, the Cash Wheel or Blinko.",
  placeholder: "Ask a question",
  send: "Send",
  off: "Chat isn't switched on yet. Check back soon. The docs have the basics in the meantime.",
  resting: "Giddy is resting for today. Check back tomorrow. The docs have the basics in the meantime.",
  report: "Report",
  reported: "Reported. Thanks for telling us.",
  reportAgain: "Couldn't send. Tap to try again.",
  restore: "Pick up your last chat from",
  restoreYes: "Restore",
  restoreNo: "Start fresh",
};
// The header's two round buttons: the clock is history.css's (the wallet's and Leaderboard's history button), the envelope its pair
const ICON = {
  history: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  email: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/></svg>',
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

/** The fetch under the core's: each question carries the visitor's chosen currency, so the server writes prices in it
    (team 2's POST /api/chat reads `currency`; CAD when missing). The core itself is left as it is. */
export function withCurrency(base, read = readChosenCurrency) {
  return function currencyFetch(url, init = {}) {
    if ((init.method || "GET").toUpperCase() !== "POST" || typeof init.body !== "string") return base(url, init);
    try {
      const body = Object.assign(JSON.parse(init.body), { currency: read() });
      return base(url, Object.assign({}, init, { body: JSON.stringify(body) }));
    } catch {
      return base(url, init);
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
  const hist = new URL("../history/history.css", import.meta.url).href; // .hist-btn, the round clock button's look
  if (![...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => l.href === hist)) {
    const h = document.createElement("link");
    h.rel = "stylesheet"; h.href = hist;
    document.head.append(h);
  }
}

export function mount({ anchor, fetch } = {}) {
  addStyles();
  const btn = anchor?.querySelector("[data-ask-giddy]");
  // The drawer (liquidity/drawer.js); onToggle is filled in below, once the chat's own parts exist
  let onToggle = () => {};
  const drawer = createDrawer({
    anchor,
    className: "askg",
    labelledBy: "askgT",
    grips: ["header"],   // a swipe down can start on the header as well as the line
    lock: "ask-giddy",
    onToggle: (on) => onToggle(on),
    html: `<button class="tabs-drawer-line" type="button" aria-label="Close"></button>
    <header><span class="askg-dot" aria-live="polite"><i></i><b>Offline</b></span><h2 id="askgT"><span class="askg-emoji" aria-hidden="true">💬</span>Ask Giddy</h2><span class="askg-tools"><button class="hist-btn askg-tool" type="button" data-askg="email" title="Email transcript" aria-label="Email transcript">${ICON.email}</button><button class="hist-btn askg-tool" type="button" data-askg="history" title="Chat history" aria-label="Chat history">${ICON.history}</button></span></header>
    <div class="askg-log" aria-live="polite"></div>
    <form class="askg-form"><input name="q" maxlength="${Core.MAX_CHARS}" autocomplete="off" enterkeyhint="send" aria-label="Your question"><button type="submit">${WORDS.send}</button></form>`,
  });
  const el = drawer.el;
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
  const guarded = guardedFetch(withCurrency(fetch || globalThis.fetch.bind(globalThis)), checkBox);

  const keeper = createChatKeeper({ place: PLACE });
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
  // The row under one of Giddy's answers: the site links the server named (https only, checked by the core), then a
  // mail button for each known address the answer mentions, then Report. Only addresses in EMAILS become buttons, so a made-up
  // address in an answer stays plain text, the same rule the server keeps for links (giddy-key-swaps links.js).
  // Report (Google Play's AI-Generated Content policy asks for in-app reporting, Jan 2, 2027): the core's report(item) sends only
  // that answer and the question before it (giddy-key-swaps chatReports.js, kept with no account or address), as Blinko's does.
  function links(item) {
    const answer = item.who === "giddy" && !item.thinking && !item.note;
    const list = [...(item.links || [])];
    if (answer) for (const addr of emailsIn(item.text)) list.push({ label: addr, url: "mailto:" + addr });
    if (!list.length && !answer) return null;
    const row = document.createElement("div");
    row.className = "askg-links";
    for (const l of list) {
      const a = document.createElement("a");
      a.href = l.url; a.textContent = l.label;
      if (!l.url.startsWith("mailto:")) { a.target = "_blank"; a.rel = "noopener"; } // mail opens the mail app in place
      row.append(a);
    }
    if (answer) {
      const r = document.createElement("button");
      r.type = "button"; r.className = "askg-link askg-report";
      r.textContent = item.reported ? WORDS.reported : item.reportFailed ? WORDS.reportAgain : WORDS.report;
      r.disabled = !!item.reported;
      r.addEventListener("click", () => { r.disabled = true; talk.report(item); }); // the core redraws through onChange
      row.append(r);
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
    if (keeper.offer && !talk.said.length) log.append(offerRow(keeper.offer));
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

  // ---------- kept chats (signed-in accounts only) ----------
  // core: Conversation has no way to be handed earlier lines yet, so a kept chat goes into its `said` list here (the same shape it keeps)
  const showKept = (lines) => { talk.said = (lines || []).map((l) => ({ who: l.who, text: l.text })); render(); };
  // The restore prompt, once in a new visit, under the greeting while nothing has been asked
  function offerRow(chat) {
    const row = document.createElement("div");
    row.className = "askg-offer";
    const words = document.createElement("span");
    words.textContent = `${WORDS.restore} ${new Date(chat.updatedAt).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}?`;
    const yes = document.createElement("button"); yes.type = "button"; yes.className = "askg-act primary"; yes.textContent = WORDS.restoreYes;
    const no = document.createElement("button"); no.type = "button"; no.className = "askg-act"; no.textContent = WORDS.restoreNo;
    yes.addEventListener("click", async () => { yes.disabled = true; try { showKept(await keeper.use(chat.id)); } catch { keeper.answered(); render(); } });
    no.addEventListener("click", () => { keeper.answered(); render(); });
    row.append(words, yes, no);
    return row;
  }
  const view = mountHistoryView({ box: el, keeper, line, onContinue: showKept });
  el.querySelector('[data-askg="history"]').addEventListener("click", () => view.history());
  el.querySelector('[data-askg="email"]').addEventListener("click", () => view.email());
  let resumed = false;
  const resume = async () => { if (resumed) return; resumed = true; const lines = await keeper.resume(); if (lines) showKept(lines); else render(); };
  // Signed out (here or in another tab): the kept chat leaves the screen, so the next person on this device doesn't see it
  keeper.onAccount(() => {
    if (keeper.account().signedIn) return;
    if (keeper.current() || keeper.offer) { keeper.clear(); keeper.offer = null; showKept([]); }
    view.close();
  });
  function showService(state) {
    dot.classList.toggle("on", state === "online");
    dot.querySelector("b").textContent = state === "online" ? talk.words.online : talk.words.offline;
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q || talk.busy) return;
    input.value = "";
    talk.send(q).then((item) => keeper.save(q, item));
  });

  // ---------- opening and closing ----------
  // Opening never puts the cursor in the text box, so no keyboard pops up: the drawer slides up out of the lower nav and stays
  // docked on it (Madden, Dec 25). Only while the text box has the cursor does the keyboard pin (./keyboard-pin.js) run: with a
  // keyboard up it keeps the drawer sitting right on top of the keyboard, frame by frame, and shrinks it to fit the space that
  // is left above; with no keyboard the drawer sits on the nav. The page behind is held still the whole time the drawer is
  // open (the shared drawer's page lock), so the view can't slide under the keyboard.
  let pin = null;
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
  const pinKeys = () => { if (!pin && drawer.isOpen()) pin = pinAboveKeyboard({ onChange: place }); };
  const unpinKeys = () => { pin?.stop(); pin = null; }; // stop() reports nothing covered, so the drawer settles back on the nav
  input.addEventListener("focus", pinKeys);
  input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== input) unpinKeys(); }, 0));
  // The chat's own work when the shared drawer opens or closes
  onToggle = (on) => {
    btn?.setAttribute("aria-expanded", String(on)); // the lower nav's chat button shows as on while the chat is open
    if (on) {
      talk.checkService(); // a GET, never a question: free, counts against no limit
      resume(); // the first open on a page: this tab's kept chat, or the restore prompt in a new visit
      el.focus({ preventScroll: true }); // the drawer, not the text box: no keyboard until the text box is tapped
    } else {
      view.close();
      if (document.activeElement === input) input.blur();
      unpinKeys();
      if (el.contains(document.activeElement)) btn?.focus({ preventScroll: true });
    }
  };

  render();
  showService(talk.service);
  return { open: drawer.open, close: drawer.close, isOpen: drawer.isOpen };
}
