/* History drawer: one list of past events in the shared drawer (liquidity/drawer.js), opened from a clock button. Used by
   the wallet's on-chain history (liquidity/wallet/activity.js) and the account's points history on the Leaderboard and the
   Giddy's Shop app's Points tab (liquidity/points/points-history.js). Madden, Dec 30: "The transactions shouldn't lead, they
   should be in an expandable drawer or time icon button"; "keep wallet on chain records" and points history on the Leaderboard.

   This file only knows how to show a list: the drawer, its head, loading, empty and failed lines, Show more, and reading again
   when it opens. Each caller says where the rows come from and how one row looks.

     const h = createHistoryDrawer({
       name,                       'wallet' | 'points': the drawer's class (hist-<name>) and its page-lock name
       title, lead,                the drawer's heading and the line under it
       note,                       optional line under the list (e.g. "Each line opens on Solscan")
       read({ cursor, fresh }),    -> Promise<{ items, next }>; throws when it can't read. fresh: true asks past a short cache
       rows(items, redraw),        -> the row elements for everything read so far, newest first
       empty,                      the line when there is nothing yet
       failed,                     the line when nothing could be read
     });
     h.open({ fresh })              slides it up and reads the first page again (rows already shown stay until the new ones land)
     h.refresh({ fresh })           reads the first page again, quietly; only while open, or the next open reads anyway
     h.items()                      what is shown now (for callers that wait for one row, e.g. a swap's signature)
     h.isOpen()
     h.reset()                      forgets every row (a wallet disconnected, an account signed out)

   Look: history.css beside this file (its own row look, so it works on pages without wallet.css). */
import { createDrawer } from "../drawer.js";
import { el } from "./rows.js";

const CSS = new URL("./history.css", import.meta.url).href;   // the same pattern as token-drawer.js, so the Vite build (wallet.html) ships it

export function createHistoryDrawer({ name, title, lead = "", note = "", read, rows, empty = "Nothing here yet.", failed = "History isn’t available right now. Try again in a moment." }) {
  if (![...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => l.href === CSS)) {   // a page may link it already (wallet.html)
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = CSS;
    document.head.append(l);
  }
  const titleId = `hist-${name}-t`;
  const drawer = createDrawer({
    anchor: document.querySelector(".tabs"),
    className: `hist hist-${name}`,
    labelledBy: titleId,
    grips: [".hist-head"],
    lock: `history-${name}`,
    html: `<button class="tabs-drawer-line" type="button" aria-label="Close"></button>
      <header class="hist-head">
        <span class="hist-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg></span>
        <div><h2 id="${titleId}"></h2><p></p></div>
      </header>
      <div class="hist-scroll">
        <div class="hist-list" aria-live="polite"></div>
        <button class="btn hist-more" type="button" hidden>Show more</button>
        <p class="hist-note" hidden></p>
      </div>`,
    onToggle: (on) => { if (on) drawer.el.focus({ preventScroll: true }); },
  });
  const box = drawer.el;
  box.querySelector("h2").textContent = title;
  box.querySelector(".hist-head p").textContent = lead;
  const list = box.querySelector(".hist-list");
  const more = box.querySelector(".hist-more");
  const noteEl = box.querySelector(".hist-note");
  noteEl.textContent = note;

  // ---- what has been read ----
  let items = [], next = null, done = false, broke = false, busy = false, ever = false, again = null;

  async function load({ more: andMore = false, fresh = false } = {}) {
    if (busy) { again = { more: andMore, fresh: fresh || again?.fresh }; return; }   // one read at a time; a later ask runs right after
    busy = true; box.setAttribute("aria-busy", "true");
    if (!ever) draw("loading");
    try {
      const page = await read({ cursor: andMore ? next : null, fresh });
      items = andMore ? items.concat(page.items || []) : (page.items || []);
      next = page.next || null; done = !next; broke = false; ever = true;
    } catch {
      broke = !items.length;   // a failed refresh keeps the rows already shown
    }
    busy = false; box.removeAttribute("aria-busy");
    draw();
    if (again) { const a = again; again = null; load(a); }
  }

  function draw(stateName) {
    if (stateName === "loading") {
      list.replaceChildren(el("div", "hist-empty", "Loading…"));
      more.hidden = true; noteEl.hidden = true;
      return;
    }
    const nodes = rows(items, () => draw());
    if (nodes.length) list.replaceChildren(...nodes);
    else list.replaceChildren(el("div", "hist-empty", broke ? failed : empty));
    more.hidden = done || broke || !items.length;
    noteEl.hidden = !note || !items.length;
  }
  more.addEventListener("click", () => load({ more: true }));

  return {
    open({ fresh = false } = {}) { drawer.open(); load({ fresh }); },
    refresh({ fresh = false } = {}) { if (drawer.isOpen()) load({ fresh }); },   // closed: the next open reads anyway
    items: () => items,
    isOpen: () => drawer.isOpen(),
    close: () => drawer.close(),
    reset() { items = []; next = null; done = false; broke = false; ever = false; list.replaceChildren(); drawer.close(); },
  };
}
