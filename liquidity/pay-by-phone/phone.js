// ================================================================
// liquidity/pay-by-phone/phone.js
// Pay by phone, the phone's side (pay.html, opened at wallet.giddys.ca/pay?r=KEY when the phone's camera reads the code a
// computer's checkout shows). The buyer signs in with Giddy Key or connects a wallet, picks a token, and approves; the
// computer finishes the order. This page follows the same Solana Pay transaction request a wallet app uses
// (giddy-key-swaps payByPhone/): GET /p/KEY for the order, POST /p/KEY?token=SYM { account } for the unsigned transaction.
// The server picks the network from the wallet (tester list: devnet test tokens, everyone else: the main network) and
// makes the order with the checkout's own prices and guards. The wallet signs; this page never holds keys.
// ================================================================

import { ofidWallet } from '/assets/js/wallet/ofid-wallet.js';
import { NETWORKS } from '/liquidity/wallet/network.js';

// ====================== SETTINGS ======================
const API = globalThis.GIDDYS_SERVERS.swap;
const KEY = /^[A-Za-z0-9_-]{22}$/;
const POLL_MS = 2000;
const key = new URLSearchParams(location.search).get('r') || '';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const money = (n, cur = 'CAD') => new Intl.NumberFormat('en-CA', { style: 'currency', currency: cur }).format(Number(n) || 0);

// ====================== SERVER ======================
async function call(path, { method = 'GET', body } = {}) {
    const res = await fetch(API + path, { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    let out = {};
    try { out = await res.json(); } catch { /* empty */ }
    if (!res.ok || out.success === false) throw Object.assign(new Error(out.error || 'Something went wrong. Please try again.'), { code: out.code || null });
    return out;
}
const describe = (account) => call(`/p/${key}${account ? `?account=${encodeURIComponent(account)}` : ''}`);

// ====================== SCREEN ======================
function say(title, text, bad = false) {
    const box = el('div', bad ? 'pbp-box bad' : 'pbp-box');
    box.append(el('b', null, title), el('div', null, text));
    $('msg').replaceChildren(box);
}
function drawOrder(order) {
    const s = order.summary || {};
    const list = $('lines');
    list.replaceChildren();
    (s.lines || []).forEach((l) => { const li = el('li'); li.append(el('span', null, `${l.title} \u00d7 ${l.quantity}`), el('span', null, money(l.cad * l.quantity, s.currency))); list.append(li); });
    (s.taxLines || []).forEach((t) => { const li = el('li'); li.append(el('span', null, `${t.name} (${t.ratePct}%)`), el('span', null, money(t.cad, s.currency))); list.append(li); });
    const sum = el('li', 'pbp-sum');
    sum.append(el('span', null, 'Total'), el('span', null, money(s.totalCad, s.currency)));
    list.append(sum);
    $('demo').hidden = order.network !== 'devnet';
}

// ====================== WALLET ======================
function offerWallets() {
    const box = $('connect');
    box.replaceChildren(el('p', 'pbp-muted', 'Sign in to Giddy Key, or connect a wallet on this phone, to pay.'));
    const add = (label, fn) => { const b = el('button', 'btn btn-primary pbp-btn', label); b.type = 'button'; b.addEventListener('click', fn); box.append(b); };
    (ofidWallet.signInMethods || []).forEach((m) => add(m.label, () => ofidWallet.signIn(m.id).then(ready).catch((e) => say('Not signed in', e.message, true))));
    ofidWallet.listWallets().forEach((w) => add(`Connect ${w.name}`, () => ofidWallet.connect(w.name).then(ready).catch((e) => say('Not connected', e.message, true))));
    box.hidden = false;
}

// ====================== PAYING ======================
let picked = null, busy = false;
async function ready(address) {
    if (!address) return offerWallets();
    $('connect').hidden = true;
    $('who').textContent = `Paying from ${address.slice(0, 4)}\u2026${address.slice(-4)}`;
    let order;
    try { order = (await describe(address)).order; } catch (err) { return say('This code can\u2019t be paid', err.message, true); }
    drawOrder(order);
    picked = order.payToken;
    const chips = $('tokens');
    chips.replaceChildren();
    order.tokens.forEach((sym) => {
        const b = el('button', 'pbp-chip', sym);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(sym === picked));
        b.addEventListener('click', () => { picked = sym; chips.querySelectorAll('.pbp-chip').forEach((c) => c.setAttribute('aria-pressed', String(c === b))); });
        chips.append(b);
    });
    $('pick').hidden = false;
    const pay = $('pay');
    pay.hidden = false;
    pay.onclick = () => payNow(address);
}

async function payNow(address) {
    if (busy || !picked) return;
    busy = true;
    $('pay').disabled = true;
    say('Getting your payment ready\u2026', 'Please keep this page open.');
    try {
        const tx = await call(`/p/${key}?token=${encodeURIComponent(picked)}`, { method: 'POST', body: { account: address } });
        say('Approve the payment', tx.message);
        const chain = tx.network === 'devnet' ? NETWORKS.devnet.chain : NETWORKS.main.chain;
        const signature = await ofidWallet.signAndSendTransaction(tx.transaction, { chain });
        say('Sent', 'Checking the payment\u2026');
        await watch(signature);
    } catch (err) {
        busy = false;
        $('pay').disabled = false;
        say('Payment not made', (err && err.message) || 'Please try again.', true);
    }
}

async function watch(signature) {
    for (let i = 0; i < 60; i++) {
        const r = await call(`/api/pay-by-phone/${key}/sent`, { method: 'POST', body: i === 0 ? { signature } : {} }).catch(() => ({}));
        if (r.state === 'paid') {
            $('pick').hidden = true;
            $('pay').hidden = true;
            $('title').textContent = 'Paid, thank you';
            return say('Your order is in', 'Your computer finishes the order now. You can close this page.');
        }
        if (r.state === 'failed' || r.state === 'expired') throw new Error(r.error || 'The payment did not go through.');
        await new Promise((ok) => setTimeout(ok, POLL_MS));
    }
    say('Still checking', 'Solana is slow right now. Your computer will show the order once the payment arrives.');
}

// ====================== START ======================
(async function start() {
    if (!KEY.test(key)) return say('This page pays a code from a computer\u2019s checkout', 'Scan the code on the computer again.', true);
    try {
        const { order } = await describe();
        drawOrder(order);
    } catch (err) {
        return say('This code can\u2019t be paid', err.message, true);
    }
    ready(await ofidWallet.restore().catch(() => null));
})();

// ================================================================
// End of liquidity/pay-by-phone/phone.js
// ================================================================
