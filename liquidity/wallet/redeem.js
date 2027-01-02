/* Liquidity wallet: redeeming a Giddy Key gift code. One module for every page that redeems
   (giddys.ca/redeem and the wallet page), so the rules, the server address and the receipt
   live in one place. It holds no page layout: each page wires its own form to these calls.

   Two ways to redeem a 13-digit code:
     1. Here, into a Solana wallet: redeemToWallet() asks the giddy-key-swaps server, which
        holds the Kinnected API key and checks the code with Kinnected. The browser never
        sees the key; it only checks the code's and the address's format before sending.
     2. In the Kinnected app: kinnectedRedeemUrl() is the address of Kinnected's own redeem
        page for that code (Kinnected is owned and operated by GFDevSoft).

   Safety:
     - Only the live server is called (no local test addresses), with a time limit.
     - Everything the server sends back is shown as text, never as HTML (renderReceipt).
     - The transaction link is used only when it is a real Solana signature.

   Exports: REDEEM_URL, isGiftCode, isSolanaAddress, redeemToWallet, kinnectedRedeemUrl,
            renderReceipt, captchaTheme, loadRecaptcha (Google's box, shared with the Devnet faucet). */

import '../../assets/js/site/servers.js';   // the site's server addresses (GIDDYS_SERVERS)
import { fillReceipt } from './receipt.js';   // the receipt's rows, as text

// ---------- settings ----------

/** The giddy-key-swaps redeem endpoint (address from assets/js/site/servers.js). It forwards { linkId, destinationWallet } to Kinnected. */
export const REDEEM_URL = `${globalThis.GIDDYS_SERVERS.swap}/api/secure-redeem`;

/** Whether the server wants a reCAPTCHA answer with each try, and the box's public site key (redeemRoute.js on giddy-key-swaps). */
export const REDEEM_CONFIG_URL = `${globalThis.GIDDYS_SERVERS.swap}/api/redeem/config`;

/** Google's reCAPTCHA script, loaded only on a page whose server asks for the box. */
const RECAPTCHA_SCRIPT = 'https://www.google.com/recaptcha/api.js?render=explicit';

/** Kinnected's own redeem page; the code is added as ?id=. */
const KINNECTED_REDEEM_PAGE = 'https://kinnected-links.com/k7m9x2qw8e4r5t6y/pay.html';

/** How long to wait for the server before giving up (milliseconds). */
const TIMEOUT_MS = 20000;

// Solana addresses and transaction signatures are base58 (no 0, O, I or l).
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;

// ---------- checks ----------

/** True when the gift code is exactly 13 digits. */
export function isGiftCode(code) {
  return /^\d{13}$/.test(String(code ?? '').trim());
}

/** True when the text looks like a Solana wallet address (base58, 32 to 44 characters).
    Where the page has loaded @solana/web3.js, its PublicKey check is used as well. */
export function isSolanaAddress(address) {
  const a = String(address ?? '').trim();
  if (a.length < 32 || a.length > 44 || !BASE58.test(a)) return false;
  const web3 = globalThis.solanaWeb3;
  if (web3?.PublicKey) {
    try { new web3.PublicKey(a); } catch { return false; }
  }
  return true;
}

/** True when the text is a Solana transaction signature (base58, 64 to 88 characters). */
function isSignature(sig) {
  return typeof sig === 'string' && sig.length >= 64 && sig.length <= 88 && BASE58.test(sig);
}

// ---------- way 1: redeem into a wallet ----------

/**
 * Redeems a gift code into a Solana wallet through the giddy-key-swaps server.
 * @param {{ code: string, wallet: string, captchaToken?: string, fetch?: typeof fetch }} input
 *        captchaToken: the reCAPTCHA answer from mountRedeemCheck(), when the server asks for one. fetch is for tests.
 * @returns {Promise<{ ok: boolean, message: string, amount?: string, token?: string,
 *                     model?: string, signature?: string, solscanUrl?: string }>}
 *          Never throws: a failure comes back as { ok: false, message }.
 */
export async function redeemToWallet({ code, wallet, captchaToken = '', fetch: doFetch = globalThis.fetch }) {
  const linkId = String(code ?? '').trim();
  const destinationWallet = String(wallet ?? '').trim();

  if (!linkId) return { ok: false, message: 'Please enter a code.' };
  if (!isGiftCode(linkId)) return { ok: false, message: 'The code must be exactly 13 digits.' };
  if (!destinationWallet) return { ok: false, message: 'Please enter or add a wallet address.' };
  if (!isSolanaAddress(destinationWallet)) return { ok: false, message: 'That Solana address is not valid. Please check it and try again.' };

  let data;
  try {
    const res = await doFetch(REDEEM_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ linkId, destinationWallet, ...(captchaToken ? { captchaToken } : {}) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = await res.json();
  } catch {
    return { ok: false, message: 'The redeem service could not be reached. Please try again in a moment.' };
  }

  if (!data || data.success !== true) {
    const said = typeof data?.message === 'string' ? data.message : typeof data?.error === 'string' ? data.error : '';
    return { ok: false, message: said || 'Invalid, expired or used code. Check it or try another.' };
  }

  const signature = isSignature(data.transaction_hash) ? data.transaction_hash : '';
  return {
    ok: true,
    message: 'Gift redeemed.',
    amount: data.amount == null ? '' : String(data.amount),
    token: data.token_name == null ? '' : String(data.token_name),
    model: data.model == null ? '' : String(data.model),
    signature,
    solscanUrl: signature ? `https://solscan.io/tx/${signature}` : '',
  };
}

// ---------- the reCAPTCHA box (only when the server asks for it) ----------

let scriptLoading = null;
export function loadRecaptcha() {
  if (globalThis.grecaptcha?.render) return Promise.resolve(globalThis.grecaptcha);
  scriptLoading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = RECAPTCHA_SCRIPT;
    s.async = true;
    s.onerror = () => { scriptLoading = null; reject(new Error('reCAPTCHA did not load')); };
    s.onload = () => {
      const wait = (tries) => (globalThis.grecaptcha?.render ? resolve(globalThis.grecaptcha) : tries ? setTimeout(() => wait(tries - 1), 100) : reject(new Error('reCAPTCHA did not load')));
      globalThis.grecaptcha?.ready ? globalThis.grecaptcha.ready(() => wait(50)) : wait(50);
    };
    document.head.appendChild(s);
  });
  return scriptLoading;
}

/** The reCAPTCHA theme the site's brand pack asks for (brand.css --captcha-theme): 'dark' or 'light'. */
/** Google's box size for `box` (core.css .captcha-box): 'compact' (164 px wide) where the normal one (304 px) would be cut off,
 *  as on a phone inside a card inside a panel; 'normal' otherwise. */
export function captchaSize(box) {
  const w = box && typeof box.clientWidth === 'number' ? box.clientWidth : 0;
  if (!w) return 'normal';
  const cs = typeof getComputedStyle === 'function' ? getComputedStyle(box) : null;
  const pad = cs ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) : 0;
  return w - pad < 304 ? 'compact' : 'normal';   // the room inside the box's padding
}

export function captchaTheme() {
  if (typeof getComputedStyle !== 'function' || !globalThis.document) return 'dark';   // no page (tests)
  const t = getComputedStyle(document.documentElement).getPropertyValue('--captcha-theme').trim();
  return t === 'light' ? 'light' : 'dark';
}

/**
 * Asks the server whether redeeming needs a reCAPTCHA answer and, when it does, shows the box in `container` (left hidden otherwise).
 * @returns {Promise<{ required: boolean, token(): string, reset(): void }>}  Never throws: a box that can't load reads as required with
 *          no answer, so the server refuses the try and says why.
 */
export async function mountRedeemCheck(container, { fetch: doFetch = globalThis.fetch, load = loadRecaptcha } = {}) {
  const none = { required: false, token: () => '', reset() {} };
  let cfg;
  try {
    const res = await doFetch(REDEEM_CONFIG_URL, { signal: AbortSignal.timeout(8000) });
    cfg = (await res.json())?.captcha;
  } catch { return none; }
  if (!cfg?.required || typeof cfg.siteKey !== 'string' || !container) return none;
  try {
    const g = await load();
    container.hidden = false;
    const id = g.render(container, { sitekey: cfg.siteKey, theme: captchaTheme(), size: captchaSize(container) });
    return { required: true, token: () => g.getResponse(id) || '', reset: () => { try { g.reset(id); } catch { /* gone */ } } };
  } catch {
    return { required: true, token: () => '', reset() {} };
  }
}

// ---------- way 2: redeem in the Kinnected app ----------

/** Kinnected's redeem page for a code, or '' when the code is not 13 digits. */
export function kinnectedRedeemUrl(code) {
  const c = String(code ?? '').trim();
  if (!isGiftCode(c)) return '';
  const url = new URL(KINNECTED_REDEEM_PAGE);
  url.searchParams.set('id', c);
  return url.toString();
}

// ---------- receipt ----------

/**
 * Fills `container` with the receipt rows (Amount, Model, Transaction) as text.
 * Rows: <div class="redeem-row"><span>label</span><span or a>value</span></div> (receipt.js).
 * @param {HTMLElement} container
 * @param {Awaited<ReturnType<typeof redeemToWallet>>} result  a successful result
 */
export function renderReceipt(container, result) {
  const tx = result.solscanUrl ? `${result.signature.slice(0, 8)}…${result.signature.slice(-6)}` : '';
  fillReceipt(container, [
    { label: 'Amount', value: [result.amount, result.token].filter(Boolean).join(' ') },
    { label: 'Model', value: result.model || 'escrow' },
    { label: 'Transaction', value: tx, href: result.solscanUrl || undefined, linkClass: 'redeem-tx' },
  ], { rowClass: 'redeem-row' });
}
