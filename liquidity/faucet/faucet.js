/* Liquidity plug-in: the Devnet test token faucet box (giddys.ca/tokens, "For developers"). It holds no layout and no brand: the page
   gives it its form and the reCAPTCHA site key. The server is the points engine (src/faucet.js there), which checks the bot answer,
   the limits and the network, and sends from the faucet's own wallet on Solana's test network (Devnet) only.
   Madden, Dec 28: "a public Devnet testnet faucet on our token page", "Go with your picks", "Use recaptcha now".

     mountFaucet(form, { siteKey, api? })   wires the form; asks GET /v1/faucet once, loads Google's box only when mountCheck() runs
       form holds: [data-faucet-address] input, [data-faucet-check] box (core.css .captcha-box), [data-faucet-send] button,
                   [data-faucet-msg] message line, and optional [data-drip="<token id>"] spots for each drip amount
     -> { mountCheck() }   call it when the panel opens, so Google's script loads only for visitors who use the faucet

   The faucet's own address (topped up by hand) is caught on the page, before the bot check, with its own plain message.
   Google's box is the compact one where the normal one would be cut off (captchaSize, liquidity/wallet/redeem.js).

   Everything the server sends back is shown as text, never as HTML. The transaction link is used only for a real Solana signature. */

import '../../assets/js/site/servers.js';   // the site's server addresses (GIDDYS_SERVERS)
import { isSolanaAddress, loadRecaptcha, captchaTheme, captchaSize } from '../wallet/redeem.js';   // the shared address check and Google's box

const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;
const hours = (s) => Math.max(1, Math.round((Number(s) || 0) / 3600));

/** The message for a refusal, as [bold first line, plain line]. */
function refusal(code, retryAfter) {
  switch (code) {
    case 'address_waiting': return ['This address had test tokens today.', `Try again in about ${hours(retryAfter)} hours.`];
    case 'visitor_waiting': return ['You had test tokens today.', `Try again in about ${hours(retryAfter)} hours.`];
    case 'daily_cap': return ['Today\'s test tokens are all given out.', 'Try again tomorrow.'];
    case 'no_answer': case 'failed_check': case 'too_old': case 'wrong_site': return ['Please do the bot check first.', 'Then press Send test tokens again.'];
    case 'bad_address': return ['That doesn\'t look like a Solana address.', 'Check it and try again.'];
    case 'not_a_wallet': return ['Send to a wallet address.', 'Program and token account addresses can\'t take test tokens.'];
    case 'faucet_wallet': return ['That\'s the faucet\'s own wallet.', 'Put your own Devnet wallet address here.'];
    case 'faucet_off': case 'not_devnet': return ['The faucet is resting right now.', 'Try again later.'];
    default: return ['The test tokens couldn\'t be sent right now.', 'Try again later.'];
  }
}

/** Puts a bold first line and a plain line in `el`, as text; an optional link after them. */
function say(el, [head, body], link) {
  el.replaceChildren();
  const b = document.createElement('strong'); b.textContent = head; el.append(b);
  if (body) el.append(document.createTextNode(body));
  if (link) { const a = document.createElement('a'); a.href = link.href; a.textContent = link.text; a.rel = 'noopener'; el.append(document.createTextNode(' '), a); }
}

export function mountFaucet(form, { siteKey, api = globalThis.GIDDYS_SERVERS.points, fetch: doFetch = globalThis.fetch, load = loadRecaptcha } = {}) {
  const input = form.querySelector('[data-faucet-address]'), box = form.querySelector('[data-faucet-check]');
  const button = form.querySelector('[data-faucet-send]'), msg = form.querySelector('[data-faucet-msg]');
  let on = false, widget = null, g = null, faucetAddress = '';   // faucetAddress: the faucet's own wallet, from GET /v1/faucet

  const ready = doFetch(`${api}/v1/faucet`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json()).then((info) => {
    on = !!info?.on;
    faucetAddress = typeof info?.faucetAddress === 'string' ? info.faucetAddress : '';
    for (const d of Array.isArray(info?.drip) ? info.drip : []) {
      const spot = form.querySelector(`[data-drip="${CSS.escape(String(d.id))}"]`);
      if (spot) spot.textContent = `${Number(d.amount).toLocaleString('en-CA')} ${d.symbol}`;
    }
    if (!on) { button.disabled = true; say(msg, refusal('faucet_off')); }
  }).catch(() => { button.disabled = true; say(msg, refusal('faucet_off')); });

  async function mountCheck() {
    await ready;
    if (!on || widget !== null || !siteKey || !box) return;
    widget = false;
    try {
      g = await load();
      box.hidden = false;
      widget = g.render(box, { sitekey: siteKey, theme: captchaTheme(), size: captchaSize(box) });
    } catch { widget = null; }
  }

  let sending = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending || !on) return;
    const address = input.value.trim();
    if (!isSolanaAddress(address)) { say(msg, refusal('bad_address')); input.focus(); return; }
    if (faucetAddress && address === faucetAddress) { say(msg, refusal('faucet_wallet')); input.focus(); return; }   // the engine refuses it too
    const token = g && typeof widget === 'number' ? g.getResponse(widget) : '';
    if (!token) { say(msg, refusal('no_answer')); mountCheck(); return; }
    sending = true; button.disabled = true;
    say(msg, ['Sending your test tokens…', 'This takes a few seconds.']);
    try {
      const res = await doFetch(`${api}/v1/faucet`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address, token }), signal: AbortSignal.timeout(45000) });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.ok) {
        const sig = SIGNATURE.test(String(body.signature)) ? body.signature : '';
        say(msg, ['Sent.', ' Your test tokens are on their way on Devnet.'], sig ? { href: `https://solscan.io/tx/${sig}?cluster=devnet`, text: 'See it on Solscan (Devnet)' } : null);
        input.value = '';
      } else {
        say(msg, refusal(body?.error?.code, body?.error?.retryAfter));
      }
    } catch {
      say(msg, refusal('send_failed'));
    } finally {
      sending = false; button.disabled = !on;
      try { if (g && typeof widget === 'number') g.reset(widget); } catch { /* gone */ }
    }
  });

  return { mountCheck };
}
