// admin.giddys.ca/orders (Madden, Dec 26: "Refunds and receipts"): the shop's orders from the swap server, newest first, with where each
// ships, how it was paid, its card receipt and its refunds. Refund opens a box for the amount (all that's left by default) and a reason;
// one request key per press, so a double press refunds once. A refund shows as pending until the card processor confirms it.
(function () {
  'use strict';
  const { $, esc, status, api, ago } = window.Admin;
  const call = api('/admin/api/orders', 'X-Orders-Panel');
  const state = { orders: [], find: '', cardRefunds: false, mode: null, tests: true };
  const WHERE = { sandbox: 'Square sandbox', production: 'Square', devnet: 'Solana devnet', mainnet: 'Solana' };

  const money = (minor, cur = 'CAD') => `$${(minor / 100).toFixed(2)} ${cur}`;
  const cad = (n) => `$${Number(n || 0).toFixed(2)} CAD`;
  const day = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
  const short = (id) => String(id || '').slice(0, 8).toUpperCase();
  const STATUS = { paid: 'Paid', part_refunded: 'Part refunded', refunded: 'Refunded', awaiting_payment: 'Not paid', pending: 'Confirming', payment_failed: 'Payment failed' };
  const REFUND = { pending: 'pending', completed: 'done', failed: 'failed' };

  function paidBy(o) {
    if (o.method === 'card') return o.card?.last4 ? `Card, ${String(o.card.brand || '').replace(/_/g, ' ')} ending ${o.card.last4}` : 'Card';
    return `Token, ${o.payToken || ''}`;
  }
  function shipTo(s) {
    if (!s) return 'No delivery details';
    return [s.name, s.address1, s.address2, s.city, [s.region, s.postal].filter(Boolean).join(' '), s.email].filter(Boolean).join(', ');
  }
  function matches(o) {
    if (!state.tests && o.isTest) return false;
    if (!state.find) return true;
    const hay = [o.id, short(o.id), o.shipping?.name, o.shipping?.email, o.shipping?.city].join(' ').toLowerCase();
    return hay.includes(state.find);
  }

  function draw() {
    const list = state.orders.filter(matches);
    $('count').textContent = `${list.length} order${list.length === 1 ? '' : 's'}${state.find ? ' match' : ''}`;
    $('orders').innerHTML = list.length ? list.map((o) => `<li class="admin-order">
      <div class="admin-order-top">
        <strong>Order ${esc(short(o.id))}</strong>
        <span class="admin-tag">${esc(STATUS[o.status] || o.status)}</span>${o.isTest ? '<span class="admin-tag">Test</span>' : ''}${o.dispute ? `<span class="admin-tag">Disputed: ${esc(String(o.dispute.state || '').replace(/_/g, ' '))}</span>` : ''}
        <span class="admin-from">${esc(day(o.createdAt))} · ${esc(o.app)}</span>
        <b class="admin-order-total">${esc(cad(o.totalCad))}</b>
      </div>
      <p class="admin-order-lines">${esc((o.lines || []).map((l) => `${l.quantity} × ${l.title}`).join(', '))}</p>
      <p class="admin-sub">${esc(paidBy(o))} on ${esc(WHERE[o.network] || o.network)} · Ship to ${esc(shipTo(o.shipping))}</p>
      ${o.market ? `<p class="admin-sub">GIDDY at ${o.market.giddyCad != null ? `$${Number(o.market.giddyCad).toFixed(4)} CAD on the market, a ${o.market.gapPct >= 0 ? '+' : ''}${esc(o.market.gapPct)}% gap from 1 CAD` : 'an unknown market price'}${o.market.source === 'test' ? ' (test price)' : ''}</p>` : ''}
      ${(o.taxLines || []).length ? `<p class="admin-sub">Tax: ${esc(o.taxLines.map((t) => `${t.name} ${t.ratePct}% ${cad(t.cad)}`).join(', '))}</p>` : ''}
      ${o.dispute ? `<p class="admin-sub">Disputed ${esc(money(o.dispute.amountMinor, o.currency))}${o.dispute.reason ? ` (${esc(o.dispute.reason.replace(/_/g, ' '))})` : ''}${o.dispute.dueAt ? `. Answer in Square's Dashboard by ${esc(day(o.dispute.dueAt))}` : ''}.</p>` : ''}
      ${o.refunds.length ? `<ul class="admin-order-refunds">${o.refunds.map((r) => `<li>Refund ${esc(money(r.amountMinor, o.currency))} ${esc(REFUND[r.status] || r.status)} · ${esc(ago(r.createdAt))}${r.reason ? ` · ${esc(r.reason)}` : ''}</li>`).join('')}</ul>` : ''}
      <div class="admin-row">
        ${o.receiptUrl ? `<a class="btn" href="${esc(o.receiptUrl)}" target="_blank" rel="noopener noreferrer">Card receipt</a>` : ''}
        ${o.refundLeftMinor > 0 ? `<button class="btn" type="button" data-refund="${esc(o.id)}"${state.cardRefunds ? '' : ' disabled title="Card payments are switched off on the swap server"'}>Refund</button>` : ''}
      </div>
    </li>`).join('') : `<li class="admin-empty">${state.find ? 'No orders match.' : 'No orders yet.'}</li>`;
  }

  function show(v) {
    Object.assign(state, { orders: v.orders, cardRefunds: v.cardRefunds, mode: v.mode });
    draw();
  }

  async function load() {
    try {
      show(await call('GET'));
      status(state.cardRefunds ? (state.mode === 'production' ? 'Ready. The shop takes real cards; test shop orders stay in Square\'s sandbox.' : 'Ready. Card payments are in Square\'s sandbox: refunds here are test refunds.') : 'Ready. Card payments are switched off, so refunds can\'t be sent.', state.cardRefunds ? 'good' : '');
    } catch (e) { status(`Could not load: ${e.message}`, 'bad'); }
  }

  // The refund box: resolves { amount, reason } on Refund, or null
  function askRefund(o) {
    const d = $('refund');
    $('refundTitle').textContent = `Refund order ${short(o.id)}?`;
    $('refundBody').textContent = `${shipTo(o.shipping)}\nPaid ${cad(o.totalCad)} by ${paidBy(o).toLowerCase()}. Up to ${money(o.refundLeftMinor, o.currency)} can still be refunded.${o.network === 'production' ? '\nThis sends real money back to the card.' : '\nSquare sandbox: no real money moves.'}`;
    $('refundAmount').value = (o.refundLeftMinor / 100).toFixed(2);
    $('refundReason').value = '';
    d.showModal();
    return new Promise((done) => d.addEventListener(
      'close',
      () => done(d.returnValue === 'yes' ? { amount: $('refundAmount').value.trim(), reason: $('refundReason').value.trim() } : null),
      { once: true },
    ));
  }

  $('orders').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-refund]'); if (!b || b.disabled) return;
    const o = state.orders.find((x) => x.id === b.dataset.refund); if (!o) return;
    const ask = await askRefund(o); if (!ask) return;
    b.disabled = true;
    try {
      const r = await call('POST', `/${o.id}/refund`, { amount: ask.amount, reason: ask.reason || undefined, requestKey: crypto.randomUUID() });
      state.orders = state.orders.map((x) => (x.id === o.id ? r.order : x));
      draw();
      const last = r.order.refunds[r.order.refunds.length - 1];
      status(last?.status === 'completed' ? `Refunded ${money(last.amountMinor, r.order.currency)} on order ${short(o.id)}.` : `Refund of ${money(last?.amountMinor || 0, r.order.currency)} sent for order ${short(o.id)}. It shows as done once Square confirms it.`, 'good');
    } catch (err) { b.disabled = false; status(`Not refunded: ${err.message}`, 'bad'); }
  });

  $('tests').addEventListener('change', () => { state.tests = $('tests').checked; draw(); });

  let timer = 0;
  $('find').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { state.find = $('find').value.trim().toLowerCase(); draw(); }, 150); });

  load();
})();
