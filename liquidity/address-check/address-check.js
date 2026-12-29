/* liquidity/address-check/address-check.js
   Liquidity plug-in: the address checker ("Check an address" on giddys.ca/tokens). Someone pastes a Solana address and
   learns whether it really belongs to Giddy's or OFiDCrypt before they send anything to it.
   Brought back from the original site's "Validate Address" box (onegiddy.html, bouncyball.html, cadg.html), Dec 28, 2026,
   on Madden's ask: "Did the address checker ever get added to the new site?" / "It was on the original site tokens page".

   It holds no layout and no brand: the page gives it the form, and the looks are in address-check.css. Nothing goes to a
   server: the check runs in the browser against TRUSTED (trusted-addresses.js).

     checkAddress(text, list?)  -> { kind, address, entry? }    the check itself, no page needed (tests use it)
        kind 'empty'      nothing typed
             'invalid'    not a Solana address (base58, 32 to 44 characters; same rule as the wallet's isSolanaAddress)
             'match'      one of ours; entry is the TRUSTED row (entry.kind says wallet, contract, test or test-wallet)
             'lookalike'  a real-looking address that starts and ends like one of ours but isn't it (an "address
                          poisoning" trick); entry is the row it imitates
             'unknown'    a Solana address that isn't ours
     resultText(result)  -> { tone, head, body }                 the words for each result, as plain text
     mountAddressCheck(form)                                     wires a form holding:
        [data-check-input] the text box, [data-check-msg] the result box (aria-live), and a submit button

   Safety: the result is built from text nodes only (never HTML), and the only link it makes is to Solscan for an address
   from TRUSTED, never for what the visitor typed.                                                                        */

import { isSolanaAddress } from '../wallet/redeem.js';   // the site's one Solana address format check
import { TRUSTED } from './trusted-addresses.js';

// Spaces, line breaks and invisible characters that come along when an address is copied from a chat or a page.
const INVISIBLE = /[\s\u200B-\u200D\u2060\uFEFF]/g;

// How many letters at each end make an address "look like" ours. Wallets show about 4 at each end, which is what a
// poisoned address copies.
const ENDS = 4;

/** The pasted text with spaces and invisible characters taken out. */
export function cleanAddress(text) {
  return String(text ?? '').replace(INVISIBLE, '');
}

/** Checks `text` against our addresses. See the top of this file for the kinds. */
export function checkAddress(text, list = TRUSTED) {
  const address = cleanAddress(text);
  if (!address) return { kind: 'empty', address };
  const entry = list.find((e) => e.address === address);
  if (entry) return { kind: 'match', address, entry };
  if (!isSolanaAddress(address)) return { kind: 'invalid', address };
  const twin = list.find((e) => e.address.slice(0, ENDS) === address.slice(0, ENDS) && e.address.slice(-ENDS) === address.slice(-ENDS));
  if (twin) return { kind: 'lookalike', address, entry: twin };
  return { kind: 'unknown', address };
}

/** The words for a result. tone is 'good' | 'test' | 'bad' | 'plain' (address-check.css colours each one). */
export function resultText({ kind, entry }) {
  switch (kind) {
    case 'match':
      if (entry.kind === 'test-wallet') return { tone: 'test', head: `Match: Giddy\u2019s ${entry.name}.`, body: 'This wallet is ours, on Solana\u2019s test network (Devnet). Only test tokens go here, never real ones.' };
      if (entry.kind === 'test') return { tone: 'test', head: `Match: ${entry.name}.`, body: 'This is a Giddy\u2019s test token on Solana\u2019s test network. It has no money value, and it isn\u2019t the real token.' };
      return { tone: 'good', head: `Match: ${entry.name}.`, body: entry.kind === 'wallet' ? 'This wallet belongs to Giddy\u2019s and OFiDCrypt.' : 'This is our real token contract on Solana.' };
    case 'lookalike':
      return { tone: 'bad', head: 'Careful: this is not our address.', body: `It starts and ends like our ${entry.name}, but the middle is different. Scammers make addresses like this. Don\u2019t send anything to it.` };
    case 'unknown':
      return { tone: 'bad', head: 'No match: this address isn\u2019t ours.', body: 'Don\u2019t send anything to it for Giddy\u2019s or OFiDCrypt promotions or services.' };
    case 'invalid':
      return { tone: 'plain', head: 'That isn\u2019t a Solana address.', body: 'Solana addresses are 32 to 44 letters and numbers. Check it and try again.' };
    default:
      return { tone: 'plain', head: 'Paste a Solana address to check it.', body: '' };
  }
}

/** Fills the result box with the words for `result`, as text, plus a Solscan link for one of our own addresses. */
function show(box, result) {
  const { tone, head, body } = resultText(result);
  box.replaceChildren();
  box.dataset.tone = tone;
  const b = document.createElement('strong'); b.textContent = head; box.append(b);
  if (body) { const p = document.createElement('span'); p.textContent = body; box.append(p); }
  if (result.kind === 'match') {
    const a = document.createElement('a');
    const { kind, address } = result.entry;
    const page = kind === 'wallet' || kind === 'test-wallet' ? 'account' : 'token';
    const devnet = kind === 'test' || kind === 'test-wallet';
    a.href = `https://solscan.io/${page}/${address}${devnet ? '?cluster=devnet' : ''}`;
    a.target = '_blank'; a.rel = 'noopener';
    a.textContent = 'See it on Solscan';
    box.append(a);
  }
  box.hidden = false;
}

export function mountAddressCheck(form) {
  const input = form.querySelector('[data-check-input]'), box = form.querySelector('[data-check-msg]');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const result = checkAddress(input.value);
    show(box, result);
    if (result.kind === 'empty' || result.kind === 'invalid') input.focus();
  });
  // A new address clears the last answer, so an old "Match" never sits under a different address.
  input.addEventListener('input', () => { box.hidden = true; box.replaceChildren(); delete box.dataset.tone; });
  return { check: (text) => { input.value = text; form.requestSubmit(); } };
}
