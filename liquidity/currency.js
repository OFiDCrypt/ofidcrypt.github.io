// liquidity/currency.js - the currency a visitor sees money in, for any Liquidity page that needs it.
//
// Ask Giddy's panel (liquidity/chat/site-panel.js) sends it with each question, so the chat's prices come back in it.
// Where it comes from, in order:
//   1. a source set with setCurrencySource(), for later: the currency a signed-in account picks as its default;
//   2. on the wallet page, the currency switch's current pick (wallet.html .seg; one is always pressed);
//   3. otherwise CAD, as it's a Canadian site.
// Nothing is saved, so leaving the wallet page goes back to CAD. Four currencies for now, as the wallet offers them.
// No libraries.

export const CURRENCIES = Object.freeze(["CAD", "USD", "MXN", "NGN"]);
export const DEFAULT_CURRENCY = "CAD";

const valid = (code) => (CURRENCIES.includes(String(code || "").toUpperCase()) ? String(code).toUpperCase() : null);
let source = null;

/** For later: a function that gives the account's default currency (or nothing when there is none) */
export function setCurrencySource(fn) {
  source = typeof fn === "function" ? fn : null;
}

/** The currency to show money in on this page right now */
export function readChosenCurrency(doc = globalThis.document) {
  try {
    const fromAccount = source && valid(source());
    if (fromAccount) return fromAccount;
  } catch { /* the account source failed: carry on */ }
  const pressed = doc?.querySelector?.('.seg button[data-cur][aria-pressed="true"]');
  return valid(pressed?.dataset?.cur) || DEFAULT_CURRENCY;
}
