/* Liquidity wallet: the Send drawer. Pick SOL or a token, paste the other person's address, type an amount,
   then check everything on one confirm step (amount, network fee, the full address and what the address
   check found) before the visitor's own wallet signs and sends it. The site's servers never send money.

   Steps: form -> check -> done (one shown at a time, the others hidden).
   Network: the wallet's own (network() from wallet.js, liquidity/wallet/network.js): the main network, or devnet in Demo mode,
   where the test tokens (SOL, devnet USDC, test GIDDY) send with their devnet addresses.
   send-transfer.js builds and checks the transfer; wallet.js wires this sheet to the page (createSendSheet).
   No libraries beyond the page's @solana/web3.js (passed in as web3). */

import { NETWORKS } from './network.js';
import { tick } from '../ticker.js';   // a balance too long for its line scrolls sideways
import { toRaw, fromRaw, groupAddress, readBalance, checkRecipient, buildTransfer, maxSolRaw, simulate, waitForConfirm } from './send-transfer.js';
import { appLockOk } from '../app-lock/gate.js';   // the app's fingerprint or face confirm, when it's on; passes at once elsewhere

const SOL_DECIMALS = 9;
const sol = (lamports) => fromRaw(lamports, SOL_DECIMALS);
const CALL_MS = 15000;   // the longest one call to Solana may take before the sheet says so (Madden, Jan 2: Review stayed on Checking)
/** Every call the sheet's connection makes stops after CALL_MS, so a node that never answers ends in words, not a button that waits */
const fetchInTime = (url, opts = {}) => fetch(url, { ...opts, signal: AbortSignal.timeout(CALL_MS) });

/**
 * @param {{ root: HTMLElement, web3: object, tokens: Record<string, { mint: string, decimals: number, logo?: string, logoShape?: string }>,
 *           symbols: string[], label: (sym: string) => string, priceUsd: (sym: string) => number, money: (usd: number) => string,
 *           address: () => string|null, network: () => { name: 'main' | 'devnet', tokens: object | null }, connect: () => void,
 *           signAndSend: (tx, opts: { chain: string }) => Promise<string>, onSent?: (signature: string) => void }} deps
 *   signAndSend: the visitor's wallet signs and sends (ofidWallet.signAndSendTransaction) and gives back the signature.
 */
export function createSendSheet({ root, web3, tokens, symbols, label, priceUsd, money, address, network = () => ({ name: 'main', tokens: null }), connect, signAndSend, onSent }) {
  const $ = (id) => root.querySelector(`#${id}`);
  const el = {
    net: $('sendNet'), steps: { form: $('sendForm'), check: $('sendCheck'), done: $('sendDone') },
    token: $('sendToken'), logo: $('sendLogo'), have: $('sendHave'), haveLabel: $('sendHaveLabel'), to: $('sendTo'), paste: $('sendPaste'),
    amount: $('sendAmount'), max: $('sendMax'), worth: $('sendWorth'), msg: $('sendMsg'), review: $('sendReview'),
    cLogo: $('sendCheckLogo'), cAmount: $('sendCheckAmount'), cWorth: $('sendCheckWorth'), cTo: $('sendCheckTo'),
    cFee: $('sendCheckFee'), cAccountRow: $('sendCheckAccountRow'), cAccount: $('sendCheckAccount'),
    cWarn: $('sendWarnings'), ok: $('sendChecked'), cMsg: $('sendCheckMsg'), go: $('sendGo'), back: $('sendBack'),
    doneText: $('sendDoneText'), doneLink: $('sendDoneLink'), doneClose: $('sendDoneClose'),
  };

  // The network is the wallet's, read each time the sheet opens (useNetwork): one connection each, made the first time it's needed
  const connections = {};
  let netName = 'main', net = NETWORKS.main, connection = null, list = symbols, testTokens = null;
  function useNetwork() {
    const n = network();
    netName = n && n.name === 'devnet' ? 'devnet' : 'main';
    net = NETWORKS[netName];
    connection = connections[netName] || (connections[netName] = new web3.Connection(net.rpc(), { commitment: 'confirmed', disableRetryOnRateLimit: true, fetch: fetchInTime }));
    testTokens = netName === 'devnet' ? n.tokens || { SOL: { mint: null, decimals: SOL_DECIMALS } } : null;
    list = testTokens ? symbols.filter((s) => testTokens[s]) : symbols;   // Demo mode: the test tokens only
    el.net.hidden = netName !== 'devnet';
    el.token.innerHTML = list.map((s) => `<option value="${s}">${label(s)}</option>`).join('');
    if (!list.includes(state.sym)) state.sym = list[0];
  }

  const state = { sym: symbols[0], balance: null, raw: 0n, plan: null, busy: false };
  // A token's address and decimals on the sheet's network (in Demo mode the test token's own)
  const token = () => {
    if (state.sym === 'SOL') return { symbol: 'SOL', decimals: SOL_DECIMALS };
    const t = testTokens ? testTokens[state.sym] : tokens[state.sym];
    return { symbol: state.sym, mint: t.mint, decimals: t.decimals };
  };
  const say = (node, text, tone = '') => { node.textContent = text || ''; node.dataset.tone = tone; };

  function show(step) {
    for (const [name, node] of Object.entries(el.steps)) node.hidden = name !== step;
  }

  // The round coin where the token has one (SOL, USDC: tokens[SYM].coin, as the swap sheet's tiles), else its logo; a square case
  // picture only for a token with no coin (Madden, Dec 30: "fix the circle icon setting for send menu")
  /** '27.178054876' -> '27.178054': at most 6 decimals for the "You have" line, cut (never rounded up), no trailing zeros */
  const shortAmount = (text) => {
    const m = /^(\d+)(?:\.(\d+))?$/.exec(String(text));
    if (!m) return String(text);
    const frac = (m[2] || '').slice(0, 6).replace(/0+$/, '');
    return frac ? `${m[1]}.${frac}` : m[1];
  };

  /** The balance at the right of the name's line, its You have label above it (wallet.html .send-have): a balance too long for
      its room scrolls sideways (ticker.js) */
  function showHave(text) {
    if (el.haveLabel) el.haveLabel.hidden = !text;
    const span = document.createElement('span');
    const [whole, frac] = String(text).split('.');
    // The part before the decimal point in bold (Madden, Jan 2), the decimals as they were
    if (/^\d+$/.test(whole || '')) span.append(Object.assign(document.createElement('b'), { textContent: whole }), frac ? `.${frac}` : '');
    else span.textContent = text;
    el.have.replaceChildren(span);
    tick(el.have);
  }
  addEventListener('resize', () => { if (root.style.display === 'flex') tick(el.have); });

  function setLogo(img, sym) {
    const t = tokens[sym];
    const src = t && (t.coin || t.logo);
    img.hidden = !src;
    if (src) { img.src = src; img.dataset.shape = t.coin || t.logoShape !== 'case' ? 'coin' : 'case'; }
  }

  // ---------- form ----------

  async function loadBalance() {
    const owner = address();
    if (!connection) useNetwork();
    state.balance = null;
    showHave(owner ? '…' : '');
    if (!owner) return;
    const sym = state.sym;
    try {
      const bal = await readBalance({ web3, connection, owner, token: token() });
      if (sym !== state.sym) return;   // the token changed while this was read
      state.balance = bal;
      // Up to 6 decimals, cut and never rounded up (Dec 30), under its You have label, scrolling when too long; Max sends it all
      showHave(shortAmount(fromRaw(bal, token().decimals)));
    } catch {
      showHave('');
    }
    validate();
  }

  function validate() {
    const t = token();
    const raw = toRaw(el.amount.value, t.decimals);
    state.raw = raw ?? 0n;
    // Demo mode: a test token counts at the real token's price, marked as a test value (Madden, Dec 28)
    const price = priceUsd(state.sym) || 0;
    const usd = raw ? Number(fromRaw(raw, t.decimals)) * price : 0;
    // An amount with no price yet says so, not a bare dash; prices() below fills it in when the price comes (Dec 30)
    // Demo mode: the small TEST tag before "Worth about", as on the swap sheet (wallet.css .swap-sum.is-test; Madden, Jan 2)
    el.worth.textContent = usd ? money(usd) : raw && !price ? 'Getting the price…' : '—';
    el.worth.closest('.swap-sum')?.classList.toggle('is-test', Boolean(usd && netName !== 'main'));
    let problem = '';
    if (el.amount.value && raw === null) problem = `Use a plain number with up to ${t.decimals} decimals.`;
    else if (raw && state.balance !== null && raw > state.balance) problem = `That's more ${label(state.sym)} than you have.`;
    say(el.msg, problem, problem ? 'bad' : '');
    el.review.disabled = !address() ? false : Boolean(problem) || !raw || !el.to.value.trim() || state.busy;
    el.review.textContent = address() ? 'Review' : 'Connect a wallet';
  }

  el.token.addEventListener('change', () => { state.sym = el.token.value; setLogo(el.logo, state.sym); el.amount.value = ''; loadBalance(); validate(); });
  el.amount.addEventListener('input', validate);
  el.to.addEventListener('input', validate);
  el.max.addEventListener('click', () => {
    if (state.balance === null) return;
    const raw = state.sym === 'SOL' ? maxSolRaw(state.balance) : state.balance;
    el.amount.value = fromRaw(raw, token().decimals);
    validate();
  });
  // Paste: the store app reads the clipboard natively (AppClipboard, the app's own plugin), because its web view can't;
  // a browser asks the visitor first. Either way an empty clipboard or a refusal says what to do instead.
  async function readClipboard() {
    const cap = globalThis.Capacitor;
    const native = cap?.isNativePlatform?.() && cap.Plugins?.AppClipboard;
    if (native?.readText) return String((await native.readText())?.value ?? '');
    return navigator.clipboard.readText();
  }
  el.paste.addEventListener('click', async () => {
    try {
      const text = (await readClipboard()).trim();
      if (!text) { el.to.focus(); say(el.msg, 'Nothing to paste yet. Copy the address first, then press Paste.'); return; }
      el.to.value = text; validate();
    } catch { el.to.focus(); say(el.msg, 'Press and hold in the box to paste the address.'); }
  });

  // ---------- check ----------

  el.review.addEventListener('click', async () => {
    if (!address()) return connect();
    state.busy = true;
    el.review.disabled = true;
    el.review.textContent = 'Checking…';
    say(el.msg, '');
    let step = 'checking the address', failed = '';
    try {
      const from = address();
      const t = token();
      const check = await checkRecipient({ web3, connection, from, to: el.to.value, token: t });
      if (!check.ok) { failed = check.error; return; }
      step = 'getting the network fee';
      const built = await buildTransfer({ web3, connection, from, to: check.address, raw: state.raw, token: t, check });
      step = 'trying the transfer';
      const refused = await simulate(connection, built.tx);
      if (refused) { failed = refused; return; }
      state.plan = { ...built, check, to: check.address, raw: state.raw, sym: state.sym, decimals: t.decimals, token: t };
      fillCheck();
      show('check');
    } catch (e) {
      // Our own plain sentences show as they are; anything else names the step it stopped at, so a retry or a report says where
      const where = netName === 'main' ? 'Solana' : 'Solana\'s test network';
      const msg = String(e?.message || '');
      const silent = e?.name === 'TimeoutError' || e?.name === 'AbortError' || /abort|timeout|failed to fetch|network/i.test(msg);
      if (!silent) console.error('[send] review stopped while', step, e);   // for a remote look at the phone's console
      failed = /^[A-Z][^{}]*\.$/.test(msg) && !silent ? msg
        : silent ? `${where} didn't answer while ${step}. Nothing was sent. Please try again.`
          : `Something went wrong while ${step}. Nothing was sent.${netName === 'main' ? '' : ` (${msg.slice(0, 80) || 'no reason given'})`}`;   // Demo mode names the page's own reason, for testing
    } finally {
      state.busy = false;
      validate();
      // validate() clears the line for a form with no problem, which wiped Review's own answer as soon as it was shown (Jan 2):
      // what Review found stays on the line until the visitor changes something
      if (failed && !el.msg.textContent) say(el.msg, failed, 'bad');
    }
  });

  function fillCheck() {
    const p = state.plan;
    setLogo(el.cLogo, p.sym);
    el.cAmount.textContent = `${fromRaw(p.raw, p.decimals)} ${label(p.sym)}`;
    const worth = /^[—G]/.test(el.worth.textContent) ? '' : el.worth.textContent;   // no price yet: no Worth line
    el.cWorth.textContent = worth ? `about ${worth}${netName === 'main' ? '' : ' test value'}` : '';
    // The full address in groups of four; the first and last groups stand out, as people check those
    const groups = groupAddress(p.to);
    el.cTo.replaceChildren(...groups.map((g, i) => {
      const span = document.createElement('span');
      span.textContent = g;
      if (i === 0 || i === groups.length - 1) span.className = 'key';
      return span;
    }));
    el.cFee.textContent = `${sol(p.feeLamports)} SOL`;
    el.cAccountRow.hidden = !p.check.needsAccount;
    el.cAccount.textContent = p.check.needsAccount ? `${sol(p.check.accountRent)} SOL, to open their ${label(p.sym)} account` : '';
    el.cWarn.replaceChildren(...p.check.warnings.map((w) => { const li = document.createElement('li'); li.textContent = w; return li; }));
    el.cWarn.hidden = !p.check.warnings.length;
    el.ok.checked = false;
    el.go.disabled = true;
    el.go.textContent = `Send ${label(p.sym)}`;
    say(el.cMsg, '');
  }

  el.ok.addEventListener('change', () => { el.go.disabled = !el.ok.checked || state.busy; });
  el.back.addEventListener('click', () => { state.plan = null; show('form'); });

  el.go.addEventListener('click', async () => {
    const p = state.plan;
    if (!p || state.busy) return;
    state.busy = true;
    el.go.disabled = true;
    el.back.disabled = true;
    if (!(await appLockOk(`Send ${fromRaw(p.raw, p.decimals)} ${label(p.sym)}`))) {
      say(el.cMsg, 'Not confirmed on your phone. Nothing was sent.', 'bad');
      state.busy = false; el.back.disabled = false; el.go.disabled = !el.ok.checked;
      return;
    }
    el.go.textContent = 'Waiting for your wallet…';
    let signature;
    try {
      // A fresh blockhash just before the wallet signs: the one from Review runs out after about a minute, while the check step and
      // the wallet's own screen are open (Dec 29, 02:24 UTC: a Demo mode SOL send refused with "Blockhash not found")
      const fresh = await buildTransfer({ web3, connection, from: address(), to: p.to, raw: p.raw, token: p.token, check: p.check });
      p.tx = fresh.tx;
      p.lastValidBlockHeight = fresh.lastValidBlockHeight;
      signature = await signAndSend(p.tx, { chain: net.chain });
    } catch (e) {
      const text = String(e?.message);
      const cancelled = /reject|cancel|denied|declin/i.test(text);
      const expired = /blockhash/i.test(text);
      say(el.cMsg, cancelled ? 'You cancelled it in your wallet. Nothing was sent.'
        : expired ? 'The network moved on before it went. Nothing was sent. Please press Send again.'
          : 'Your wallet did not send it. Nothing was sent.', 'bad');
      state.busy = false; el.back.disabled = false; el.go.disabled = !el.ok.checked; el.go.textContent = `Send ${label(p.sym)}`;
      return;
    }
    el.go.textContent = 'Sending…';
    const outcome = await waitForConfirm(connection, signature, p.lastValidBlockHeight).catch(() => 'unknown');
    state.busy = false;
    el.back.disabled = false;
    el.doneLink.href = net.explorer(signature);
    el.doneText.textContent = outcome === 'confirmed'
      ? `Sent ${fromRaw(p.raw, p.decimals)} ${label(p.sym)}. It's in their wallet now.`
      : outcome === 'failed' ? 'Solana refused the transfer, so nothing left your wallet except the network fee.'
        : 'Your wallet sent it, but it isn\'t confirmed yet. Check it on Solscan in a minute.';
    el.doneText.dataset.tone = outcome === 'confirmed' ? 'good' : 'bad';
    show('done');
    if (outcome === 'confirmed') onSent?.(signature);   // the signature lets the wallet's history wait for this row (activity.js expect)
  });

  el.doneClose.addEventListener('click', () => close());

  // ---------- open and close ----------

  function open(sym) {
    if (!state.busy) useNetwork();
    if (sym && list.includes(sym)) state.sym = sym;
    el.token.value = state.sym;
    setLogo(el.logo, state.sym);
    el.amount.value = '';
    el.to.value = '';
    state.plan = null;
    say(el.msg, '');
    show('form');
    root.style.display = 'flex';
    root.classList.remove('hidden');
    loadBalance();
    validate();
  }

  function close() {
    if (state.busy) return;   // a send in progress keeps the sheet open until the network answers
    root.style.display = 'none';
    state.plan = null;
  }

  // prices(): the wallet read new prices (wallet.js, after each price refresh): the Worth line counts again with them
  return { open, close, refresh: loadBalance, prices: () => { if (!root.classList.contains('hidden')) validate(); } };
}
