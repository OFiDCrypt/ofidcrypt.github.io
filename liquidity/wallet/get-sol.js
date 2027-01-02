/* Liquidity wallet: the Getting SOL and USDC help page (pages/get-sol.html), opened from the ? beside SOL and USDC.
   Each card has a <div data-partner="KEY"> box; this fills it from liquidity/wallet/partners.js, the one list of
   referral links and codes the wallet's own sheets use, so a link changes in one place.
   A partner with a referral link gets a Referral link label, its code and a Sign up button; one without (NDAX, until
   Madden sends it) gets a plain button to its own site. data-primary makes the button the card's main one. */
import { PARTNERS } from './partners.js';
import { h } from '../dom.js';

for (const box of document.querySelectorAll('[data-partner]')) {
    const p = PARTNERS[box.dataset.partner];
    if (!p) continue;
    const cls = 'primary' in box.dataset ? 'btn btn-primary' : 'btn';
    const out = { target: '_blank', rel: 'noopener' };
    box.className = 'actions';
    box.replaceChildren(...(p.url
        ? [
            h('span', { class: 'badge' }, 'Referral link'),
            p.code ? h('span', { class: 'note' }, `Code ${p.code}`) : '',
            h('a', { class: cls, href: p.url, ...out }, `Sign up with ${p.name}`),
        ]
        : [h('a', { class: cls, href: p.site, ...out }, `Open ${p.name}`)]).filter(Boolean));
}
