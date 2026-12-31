/* Wallet plug-in: the wallet's history, on-chain records only, in a drawer that a clock button opens (Madden, Dec 30: "The
   transactions shouldn't lead, they should be in an expandable drawer or time icon button"; "keep wallet on chain records").
   The points and card history moved to the Leaderboard and the app's Points tab (liquidity/points/points-history.js).

   Rows: the swap server's GET /api/history/:wallet (Helius first; giddy-key-swaps solana/history.js), each with a "View on Solscan"
   link. Tokens we don't list arriving alone (most likely spam) fold into one line that opens them. Nothing is kept in the browser.

   Staying up to date (Madden, Dec 30: "I don't think web wallet is up to date with new transactions"). The list used to be read
   once per visit, and once more 5 seconds after a swap, which is often before Solana's history lists it. Now it reads:
     - each time the drawer opens, and when the page comes back into view while it is open (a phone keeps the tab alive);
     - after a swap or send, again and again until that transaction's own row is there (expect(signature)), asking the server
       past its 30-second cache (fresh=1), for up to about two minutes.

   Used by assets/js/webapp/wallet.js:
     const activity = createActivityList({ button, apiUrl, tokenLabel })
     activity.show(wallet)     the wallet is connected: shows the clock button (reads only when the drawer opens)
     activity.expect(sig)      after a send or swap: reads until that signature's row is in the list
     activity.refresh()        pull to refresh: reads again if the drawer is open
     activity.hide()           on disconnect: hides the button, closes the drawer and forgets every row
   Look: liquidity/history/history.css (rows and drawer) and the button's place in liquidity/wallet/address-pill.css.
   To take it out: delete this file, the button in wallet.html and its lines in wallet.js; nothing else changes. */

import { createHistoryDrawer } from '../history/history-drawer.js';
import { el, shortAddr, amountText, whenText, solscanLink, rowShell } from '../history/rows.js';

const PAGE = 15;
const WAIT_MS = [4000, 8000, 12000, 20000, 30000, 45000];   // after a send or swap: when to look again for its row (about 2 minutes in all)

export function createActivityList({ button, apiUrl, tokenLabel = (s) => s }) {
  if (!button) return { show() {}, expect() {}, refresh() {}, hide() {} };

  let wallet = null, showHidden = false, waiting = null;

  /* ---- reading: one page of the wallet's on-chain rows ---- */
  async function read({ cursor, fresh }) {
    const q = new URLSearchParams({ limit: String(PAGE) });
    if (cursor) q.set('cursor', cursor);
    if (fresh) q.set('fresh', '1');   // past the server's 30-second first-page cache (servers before Dec 30 ignore it)
    const res = await fetch(apiUrl(`/api/history/${wallet}?${q}`), { cache: 'no-store' });
    const body = await res.json();
    if (!res.ok || !body.success) throw new Error(String(res.status));
    return { items: body.items || [], next: body.next || null };
  }

  /* ---- one row ---- */
  function chainRow(it) {
    const kind = it.kind === 'received' ? 'in' : it.kind === 'sent' ? 'out' : it.kind === 'swap' ? 'swap' : 'other';
    const who = it.counterparty ? (it.counterparty.label || shortAddr(it.counterparty.address)) : null;
    const title = it.kind === 'received' ? `Received${who ? ` from ${who}` : ''}`
      : it.kind === 'sent' ? `Sent${who ? ` to ${who}` : ''}`
      : it.kind === 'swap' ? 'Swapped' : 'Wallet activity';
    const changes = it.changes || [];
    const amounts = changes.slice(0, 3).map((c) => {
      const name = c.symbol ? tokenLabel(c.symbol) : `token ${shortAddr(c.mint)}`;
      return el('b', c.amount.startsWith('-') ? 'hist-out' : 'hist-in', `${amountText(c.amount)} ${name}`);
    });
    if (changes.length > 3) amounts.push(el('span', null, `and ${changes.length - 3} more`));
    if (!changes.length) amounts.push(el('span', null, 'No token change'));
    return rowShell(kind, it.ok === false ? `${title} (failed)` : title, [whenText(it.at), solscanLink(it.signature, it.network)], amounts);
  }

  /* ---- the list: rows newest first, with the likely spam folded into one line at the end ---- */
  function rows(items, redraw) {
    const out = [];
    const spam = items.filter((it) => it.hidden);
    for (const it of items) if (!it.hidden || showHidden) out.push(chainRow(it));
    if (spam.length) {
      const fold = el('button', 'hist-fold', showHidden ? 'Hide tokens we don’t list' : `${spam.length} hidden: tokens we don’t list, often spam`);
      fold.type = 'button';
      fold.addEventListener('click', () => { showHidden = !showHidden; redraw(); });
      out.push(fold);
    }
    return out;
  }

  const history = createHistoryDrawer({
    name: 'wallet',
    title: 'Wallet history',
    lead: 'Tokens in and out of this wallet, newest first',
    note: 'Each line opens on Solscan, Solana’s public record.',
    empty: 'No transactions yet.',
    failed: 'History isn’t available right now. Try again in a moment.',
    read,
    rows,
  });

  button.addEventListener('click', () => { if (wallet) history.open({ fresh: Boolean(waiting) }); });   // fresh while a send or swap is still on its way
  // A phone keeps the tab alive in the background: coming back reads again if the drawer is open (the next open reads anyway)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wallet) history.refresh({ fresh: true }); });

  /** After a send or swap: look again on WAIT_MS until the row for `signature` shows (or the wallet changes) */
  function expect(signature) {
    if (!wallet || !signature) return;
    clearTimeout(waiting?.timer);
    const mine = { signature, wallet, step: 0, timer: null };
    waiting = mine;
    const tick = () => {
      if (waiting !== mine || wallet !== mine.wallet) return;
      if (history.items().some((it) => it.signature === signature)) { waiting = null; return; }
      history.refresh({ fresh: true });   // reads only while the drawer is open; closed, the next open reads anyway
      if (mine.step < WAIT_MS.length) mine.timer = setTimeout(tick, WAIT_MS[mine.step++]);
      else waiting = null;
    };
    mine.timer = setTimeout(tick, WAIT_MS[mine.step++]);
  }

  return {
    show(address) {
      if (!address) return;
      button.hidden = false;
      if (address !== wallet) { history.reset(); showHidden = false; }
      wallet = address;
    },
    expect,
    refresh() { if (wallet) history.refresh({ fresh: true }); },
    hide() { wallet = null; waiting = null; button.hidden = true; history.reset(); },
  };
}
