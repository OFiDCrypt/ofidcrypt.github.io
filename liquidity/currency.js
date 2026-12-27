// liquidity/currency.js - the currency a visitor chose to see money in, shared by every Liquidity page.
//
// The wallet's switch (wallet.html .seg, liquidity/wallet/wallet-page.js) saves the choice here; Ask Giddy's panel
// (liquidity/chat/site-panel.js) reads it and sends it with each question, so the chat's prices come back in the
// same currency. Four for now, as the wallet offers them; CAD when nothing was chosen.
// Kept in a cookie for the whole giddys.ca domain (so wallet.giddys.ca and shop.giddys.ca share it) and in this
// site's own storage. It holds only the three-letter code. No libraries.

export const CURRENCIES = Object.freeze(["CAD", "USD", "MXN", "NGN"]);
export const DEFAULT_CURRENCY = "CAD";
const KEY = "lq_currency";
const YEAR = 60 * 60 * 24 * 365;

const valid = (code) => (CURRENCIES.includes(String(code || "").toUpperCase()) ? String(code).toUpperCase() : null);

// giddys.ca pages share one cookie; any other site keeps its own
function cookieDomain(host = location.hostname) {
  return /(^|\.)giddys\.ca$/i.test(host) ? "; domain=.giddys.ca" : "";
}

/** The chosen currency, or CAD when none was chosen (or storage is off) */
export function readChosenCurrency() {
  try {
    const m = document.cookie.match(/(?:^|;\s*)lq_currency=([A-Za-z]{3})/);
    const fromCookie = m && valid(m[1]);
    if (fromCookie) return fromCookie;
  } catch { /* cookies blocked */ }
  try {
    return valid(localStorage.getItem(KEY)) || DEFAULT_CURRENCY;
  } catch {
    return DEFAULT_CURRENCY;
  }
}

/** Saves a choice (one of CURRENCIES); anything else is ignored */
export function saveChosenCurrency(code) {
  const c = valid(code);
  if (!c) return;
  try { document.cookie = `${KEY}=${c}; path=/; max-age=${YEAR}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}${cookieDomain()}`; } catch { /* cookies blocked */ }
  try { localStorage.setItem(KEY, c); } catch { /* storage blocked */ }
}
