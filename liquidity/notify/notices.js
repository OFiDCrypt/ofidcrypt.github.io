/* Liquidity notices: the bell in a host's header and the list it opens (Madden, Dec 29: "We probably need to add a notifications
   icon through apps too"; Dec 30: "Start the bell build"). One module for every host; each host adds its own sources.

   The bell never pops anything up on its own: it only changes its count, so it can't interrupt a game or a checkout. The list
   opens in the shared drawer (liquidity/drawer.js: shade, page lock, swipe down to close) when the bell is pressed.

   The bell button: [data-tool="bell"] inside .header .tools (liquidity/header-tools.js draws it in the app's first frame).
   A source, from any host script, before or after this module loads:
     (window.LiquidityNoticeSources = window.LiquidityNoticeSources || []).push({ load: () => Promise<[notice]> })
     notice: { id, title, text, counts (true: adds to the bell's count until the list is opened), badge(el)?, action?: { label, run } }
   window.LiquidityNotices: { add(source), refresh(), open(), close(), clear() }.
   Clear all (Madden, Jan 1, 2027: "Add a clear all read to notifications"): takes every note now listed off the list on this
   device until it comes back as a new one (a note with a new id, such as the next day's spin). No libraries. */
import { createDrawer } from "../drawer.js";

const SEEN = "lq:notices:seen";
const read = () => { try { return JSON.parse(localStorage.getItem(SEEN)) || []; } catch (e) { return []; } };
const keep = (ids) => { try { localStorage.setItem(SEEN, JSON.stringify(ids.slice(-60))); } catch (e) { /* private mode */ } };
const CLEARED = "lq:notices:cleared";
const cleared = () => { try { return JSON.parse(localStorage.getItem(CLEARED)) || []; } catch (e) { return []; } };
const keepCleared = (ids) => { try { localStorage.setItem(CLEARED, JSON.stringify(ids.slice(-60))); } catch (e) { /* private mode */ } };

const btn = document.querySelector('.header .tools [data-tool="bell"]');
const sources = [];
let items = [];
let drawer = null;

function count() {
  const seen = read();
  const n = items.filter((i) => i.counts && !seen.includes(i.id)).length;
  if (!btn) return;
  const c = btn.querySelector(".count");
  if (c) c.textContent = n ? String(n) : "";
  btn.setAttribute("aria-label", n ? `Notifications, ${n} new` : "Notifications");
}

function render() {
  if (!drawer) return;
  const list = drawer.el.querySelector(".ntc-list");
  list.replaceChildren();
  drawer.el.querySelector(".ntc-clear").hidden = !items.length;
  if (!items.length) {
    const p = document.createElement("p");
    p.className = "ntc-empty";
    p.textContent = "Nothing new right now.";
    list.append(p);
    return;
  }
  items.forEach((i) => {
    const row = document.createElement("div");
    row.className = "ntc";
    const words = document.createElement("div");
    words.className = "ntc-words";
    const b = document.createElement("b");
    b.textContent = i.title;
    words.append(b, document.createTextNode(i.text || ""));
    row.append(words);
    if (i.badge) { const s = document.createElement("span"); row.append(s); i.badge(s); }
    list.append(row);
    if (i.action) {
      const go = document.createElement("button");
      go.type = "button";
      go.className = "btn btn-primary ntc-go";
      go.textContent = i.action.label;
      go.addEventListener("click", () => { close(); setTimeout(i.action.run, 380); });   // after the drawer has slid away
      list.append(go);
    }
  });
}

function make() {
  drawer = createDrawer({
    anchor: document.querySelector(".tabs"),
    className: "ntc-drawer",
    labelledBy: "ntcT",
    grips: ["h2"],
    lock: "notices",
    html: '<button class="tabs-drawer-line" type="button" aria-label="Close"></button><div class="ntc-head"><h2 id="ntcT">Notifications</h2>'
      + '<button class="ntc-clear" type="button">Clear all</button></div><div class="ntc-list"></div>',
  });
  drawer.el.querySelector(".ntc-clear").addEventListener("click", clear);
}

function open() {
  if (!drawer) make();
  render();
  drawer.open();
  keep([...new Set(read().concat(items.map((i) => i.id)))]);   // opening the list clears the count
  count();
}
function close() { if (drawer) drawer.close(); }
function clear() {
  const ids = items.map((i) => i.id);
  keepCleared([...new Set(cleared().concat(ids))]);
  keep([...new Set(read().concat(ids))]);
  items = [];
  render();
  count();
}

function refresh() {
  return Promise.all(sources.map((s) => Promise.resolve().then(s.load).catch(() => [])))
    .then((r) => { const gone = cleared(); items = r.flat().filter((i) => i && !gone.includes(i.id)); count(); if (drawer && drawer.isOpen()) render(); });
}
function add(source) { sources.push(source); return refresh(); }

if (btn) {
  btn.addEventListener("click", open);
  const queued = window.LiquidityNoticeSources || [];
  queued.forEach((s) => sources.push(s));
  window.LiquidityNoticeSources = { push: (s) => add(s) };   // sources added later go straight in
  window.LiquidityNotices = Object.freeze({ add, refresh, open, close, clear });
  refresh();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refresh(); });   // back to the app
}
