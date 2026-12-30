/* Wallet plug-in: the Activity list (Madden, Dec 29: "We need transaction history in wallet"). One list, newest first, of:
     - the wallet's tokens in and out: the swap server's GET /api/history/:wallet (Helius first; giddy-key-swaps solana/history.js),
       each row with a "View on Solscan" link (a plain link to solscan.io, no key);
     - the account's points, rounds, cards and unlocks: the points engine's GET /v1/me/history, when this browser is signed in
       (liquidity/points/site-session.js, the same sign-in as the Leaderboard).
   Chips pick All, Wallet or Points & cards. Show more asks each side for its next page. Rows that are most likely spam (tokens we
   don't list arriving alone) fold into one line that opens them. Nothing is kept in the browser.

   Used by assets/js/webapp/wallet.js:
     const activity = createActivityList({ root, apiUrl, tokenLabel })
     activity.show(wallet)   after each balance read: reads once for each wallet, then leaves the list as it is
     activity.refresh()      pull to refresh, after a send or swap: reads the first pages again, quietly (no loading line)
     activity.hide()         on disconnect
   Look: activity.css (the wallet's .list rows; no colours of its own, all from the brand pack). Remove both files, the section in
   wallet.html and the three calls in wallet.js, and nothing else changes. */

const SOLSCAN = 'https://solscan.io/tx/';
const PAGE = 15;

/* ---- small helpers ---- */
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const shortAddr = (a) => (a && a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || '');
/** '+1234.5' -> '+1,234.5' (exact digits kept up to 6 decimals; never rounded up to a bigger number) */
function amountText(text) {
  const m = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(String(text || ''));
  if (!m) return String(text || '');
  const whole = Number(m[2]).toLocaleString('en-CA');
  const frac = (m[3] || '').slice(0, 6).replace(/0+$/, '');
  return `${m[1] === '-' ? '−' : '+'}${whole}${frac ? `.${frac}` : ''}`;
}
function whenText(iso) {
  if (!iso) return 'Pending';
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleString('en-CA', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }), hour: 'numeric', minute: '2-digit' });
}
const ICONS = {
  in: '<path d="M12 4v12m0 0-5-5m5 5 5-5M5 20h14"/>',
  out: '<path d="M12 20V8m0 0-5 5m5-5 5 5M5 4h14"/>',
  swap: '<path d="M7 7h12l-4-4M17 17H5l4 4"/>',
  points: '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
  card: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6"/>',
  other: '<circle cx="12" cy="12" r="8"/>',
};
const icon = (kind) => { const s = el('span', `act-ic act-ic-${kind}`); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[kind] || ICONS.other}</svg>`; return s; };

export function createActivityList({ root, apiUrl, tokenLabel = (s) => s }) {
  if (!root) return { show() {}, refresh() {}, hide() {} };
  const list = root.querySelector('.act-list');
  const more = root.querySelector('.act-more');
  const note = root.querySelector('.act-note');
  const chips = [...root.querySelectorAll('[data-act-filter]')];

  let wallet = null, filter = 'all', busy = false, showHidden = false;
  let chain = { items: [], next: null, done: false, failed: false };    // the wallet's on-chain rows
  let points = { items: [], next: null, done: false, failed: false, off: false };  // the engine's rows

  const session = () => window.LiquiditySiteSession;
  const pointsOn = () => Boolean(session() && session().signedIn && session().signedIn());

  /* ---- reading ---- */
  async function readChain() {
    if (chain.done) return;
    const q = new URLSearchParams({ limit: String(PAGE) });
    if (chain.next) q.set('cursor', chain.next);
    try {
      const res = await fetch(apiUrl(`/api/history/${wallet}?${q}`));
      const body = await res.json();
      if (!res.ok || !body.success) throw new Error(String(res.status));
      chain.items.push(...body.items);
      chain.next = body.next; chain.done = !body.next; chain.failed = false;
    } catch { chain.failed = true; }
  }
  async function readPoints() {
    if (!pointsOn()) { points.off = true; points.done = true; return; }
    if (points.done) return;
    const r = await session().call('GET', `/v1/me/history?limit=${PAGE}${points.next ? `&before=${encodeURIComponent(points.next)}` : ''}`);
    if (r.status !== 200 || !r.body) { points.failed = true; return; }
    points.items.push(...(r.body.items || []));
    points.next = r.body.next; points.done = !r.body.next; points.failed = false; points.off = false;
  }
  async function load({ more = false, quiet = false } = {}) {
    if (busy || !wallet) return;
    busy = true; root.setAttribute('aria-busy', 'true');
    if (!more && !quiet) draw('loading');
    if (!more) reset();   // a fresh read: the rows on screen stay until the new ones arrive
    await Promise.all([readChain(), readPoints()]);
    busy = false; root.removeAttribute('aria-busy');
    draw();
  }

  /* ---- one row ---- */
  function chainRow(it) {
    const row = el('div', 'trow act-row');
    const kind = it.kind === 'received' ? 'in' : it.kind === 'sent' ? 'out' : it.kind === 'swap' ? 'swap' : 'other';
    row.append(icon(kind));
    const who = it.counterparty ? (it.counterparty.label || shortAddr(it.counterparty.address)) : null;
    const title = it.kind === 'received' ? `Received${who ? ` from ${who}` : ''}`
      : it.kind === 'sent' ? `Sent${who ? ` to ${who}` : ''}`
      : it.kind === 'swap' ? 'Swapped' : 'Wallet activity';
    const mid = el('div', 'act-mid');
    mid.append(el('h4', null, it.ok === false ? `${title} (failed)` : title));
    const sub = el('div', 'sub');
    sub.append(document.createTextNode(`${whenText(it.at)} · `));
    const link = el('a', 'act-link', 'View on Solscan');
    link.href = `${SOLSCAN}${encodeURIComponent(it.signature)}${it.network === 'devnet' ? '?cluster=devnet' : ''}`;
    link.target = '_blank'; link.rel = 'noopener';
    sub.append(link);
    mid.append(sub);
    row.append(mid);
    const val = el('div', 'val act-val');
    const changes = it.changes.length ? it.changes : [];
    for (const c of changes.slice(0, 3)) {
      const name = c.symbol ? tokenLabel(c.symbol) : `token ${shortAddr(c.mint)}`;
      val.append(el('b', c.amount.startsWith('-') ? 'act-out' : 'act-in', `${amountText(c.amount)} ${name}`));
    }
    if (changes.length > 3) val.append(el('span', null, `and ${changes.length - 3} more`));
    if (!changes.length) val.append(el('span', null, 'No token change'));
    row.append(val);
    return row;
  }
  function pointsRow(it) {
    const row = el('div', 'trow act-row');
    row.append(icon(it.kind === 'swap' ? 'swap' : it.cards && it.cards.length && !it.points ? 'card' : 'points'));   // a card swap gets the swap arrows
    const mid = el('div', 'act-mid');
    mid.append(el('h4', null, it.title));
    const bits = [whenText(it.at)];
    if (it.cards && it.cards.length) bits.push(it.cards.slice(0, 2).map((c) => `${c.name} copy ${c.copy}`).join(', ') + (it.cards.length > 2 ? ` and ${it.cards.length - 2} more` : ''));
    if (it.detail) bits.push(it.detail);
    const sub = el('div', 'sub', bits.join(' · '));
    if (it.link && it.link.signature) {
      sub.append(document.createTextNode(' · '));
      const a = el('a', 'act-link', 'View on Solscan');
      a.href = `${SOLSCAN}${encodeURIComponent(it.link.signature)}${it.link.network === 'devnet' ? '?cluster=devnet' : ''}`;
      a.target = '_blank'; a.rel = 'noopener';
      sub.append(a);
    }
    mid.append(sub);
    row.append(mid);
    const val = el('div', 'val act-val');
    if (it.points) val.append(el('b', it.points < 0 ? 'act-out' : 'act-in', `${it.points < 0 ? '−' : '+'}${Math.abs(it.points).toLocaleString('en-CA')} pts`));
    row.append(val);
    return row;
  }

  /* ---- the list ---- */
  function draw(stateName) {
    list.replaceChildren();
    if (stateName === 'loading') {
      list.append(el('div', 'act-empty', 'Loading your activity…'));
      more.hidden = true;
      return;
    }
    const rows = [];
    if (filter !== 'points') for (const it of chain.items) rows.push({ at: it.at ? Date.parse(it.at) : Infinity, it, src: 'chain' });
    if (filter !== 'wallet') for (const it of points.items) rows.push({ at: Date.parse(it.at), it, src: 'points' });
    rows.sort((a, b) => b.at - a.at);
    const spam = rows.filter((r) => r.src === 'chain' && r.it.hidden);
    let shown = 0;
    for (const r of rows) {
      if (r.src === 'chain' && r.it.hidden && !showHidden) continue;
      list.append(r.src === 'chain' ? chainRow(r.it) : pointsRow(r.it));
      shown += 1;
    }
    if (spam.length) {
      const fold = el('button', 'act-fold');
      fold.type = 'button';
      fold.textContent = showHidden ? 'Hide tokens we don’t list' : `${spam.length} hidden: tokens we don’t list, often spam`;
      fold.addEventListener('click', () => { showHidden = !showHidden; draw(); });
      list.append(fold);
    }
    if (!shown && !spam.length) {
      const why = filter === 'points' && points.off ? 'Sign in to see your points and cards here.'
        : (chain.failed && filter !== 'points') ? 'Activity isn’t available right now. Pull down to try again.'
        : 'Nothing here yet.';
      list.append(el('div', 'act-empty', why));
    }
    const canMore = (filter !== 'points' && !chain.done && !chain.failed) || (filter !== 'wallet' && !points.done && !points.failed);
    more.hidden = !canMore;
    note.hidden = filter === 'points';
  }

  chips.forEach((c) => c.addEventListener('click', () => {
    filter = c.dataset.actFilter;
    chips.forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
    draw();
  }));
  more.addEventListener('click', () => load({ more: true }));

  const reset = () => { chain = { items: [], next: null, done: false, failed: false }; points = { items: [], next: null, done: false, failed: false, off: false }; showHidden = false; };

  return {
    show(address) {
      if (!address) return;
      root.hidden = false;
      if (address === wallet) return;
      wallet = address;
      load();
    },
    refresh() { if (wallet) load({ quiet: true }); },
    hide() { wallet = null; reset(); root.hidden = true; list.replaceChildren(); },
  };
}
