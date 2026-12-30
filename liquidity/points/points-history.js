/* Points history: the account's points, rounds, cards, card swaps, unlocks and wheel spins, newest first, in the history drawer
   (liquidity/history/history-drawer.js). Moved here from the wallet (Madden, Dec 30: "move the points history to
   leaderboard/account and keep wallet on chain records"). Opened from the clock button beside "Signed in as" on the website's
   Leaderboard (liquidity/points/site-board.js) and on the Giddy's Shop app's Points tab (apps/giddys-shop/mobile/native/points.js).

   Rows: the points engine's GET /v1/me/history (points-engine src/history.js), read through the page's own signed-in call.

     const h = createPointsHistory({ call })   call(method, path) -> Promise<{ status, body }>, signed in as the account
     h.open()                                  slides the drawer up and reads the newest page
     h.reset()                                 on sign-out: closes it and forgets every row
     clockButton(label)                        the round clock button (liquidity/history/history.css .hist-btn) */
import { createHistoryDrawer } from "../history/history-drawer.js";
import { el, whenText, solscanLink, rowShell } from "../history/rows.js";

const PAGE = 15;

/** One engine row: a card swap gets the swap arrows, cards alone the card, the rest the star */
function pointsRow(it) {
  const kind = it.kind === "swap" ? "swap" : it.cards && it.cards.length && !it.points ? "card" : "points";
  const sub = [whenText(it.at)];
  if (it.cards && it.cards.length) sub.push(it.cards.slice(0, 2).map((c) => `${c.name} copy ${c.copy}`).join(", ") + (it.cards.length > 2 ? ` and ${it.cards.length - 2} more` : ""));
  if (it.detail) sub.push(it.detail);
  if (it.link && it.link.signature) sub.push(solscanLink(it.link.signature, it.link.network));
  const amounts = it.points ? [el("b", it.points < 0 ? "hist-out" : "hist-in", `${it.points < 0 ? "−" : "+"}${Math.abs(it.points).toLocaleString("en-CA")} pts`)] : [];
  return rowShell(kind, it.title, sub, amounts);
}

export function createPointsHistory({ call }) {
  return createHistoryDrawer({
    name: "points",
    title: "Points history",
    lead: "Your rounds, cards, swaps and spins, newest first",
    empty: "Nothing yet. Play a round of Blinko or spin the Daily Wheel.",
    failed: "Your history isn’t available right now. Try again in a moment.",
    async read({ cursor }) {
      const r = await call("GET", `/v1/me/history?limit=${PAGE}${cursor ? `&before=${encodeURIComponent(cursor)}` : ""}`);
      if (r.status !== 200 || !r.body) throw new Error(String(r.status));
      return { items: r.body.items || [], next: r.body.next || null };
    },
    rows: (items) => items.map(pointsRow),
  });
}

/** The round clock button that opens it, for a page to place where it likes */
export function clockButton(label = "Points history") {
  const b = el("button", "hist-btn hist-btn-points");
  b.type = "button"; b.title = label; b.setAttribute("aria-label", label);
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
  return b;
}
