/* Liquidity wallet: the Getting SOL and USDC help page (pages/get-sol.html), opened from the ? beside SOL and USDC.
   Each card has a <div data-partner="KEY"> box; this fills it from liquidity/wallet/partners.js, the one list of
   referral links and codes the wallet's own sheets use, so a link changes in one place.
   A partner with a referral link gets a Referral link label and a full-width Sign up button that opens the link (the
   link carries the code, so no code line); one without (NDAX, until Madden sends it) gets Sign up to its own site.
   data-bonus on the box: a gold Sign-up bonus plate (core .badge-soon) and its one line, only where the partner's own
   page confirms a bonus for new users (Wealthsimple, KOHO on Jan 2 2027). Buttons just say Sign up: the card names the
   service, and every one is the purple button (Tokin, Jan 2). The cards carry .project, so the button row sits 6 px under the text (pages.css), like the partner cards. */
import { PARTNERS, markClass, markHtml } from './partners.js';
import { fadeIn, h } from '../dom.js';

// Each card's round logo: the same mark the wallet's sheets draw (partner-mark.css), so KOHO sits on the Giddy's circle
for (const mark of document.querySelectorAll('[data-mark]')) {
    const p = PARTNERS[mark.dataset.mark];
    if (!p) continue;
    mark.className = `partner-mark ${markClass(p)}`;
    mark.innerHTML = markHtml(p);
    const img = mark.querySelector('img');
    if (img) fadeIn(img);   // fades in once loaded, never pops in (core.css img.fade-in)
}

for (const box of document.querySelectorAll('[data-partner]')) {
    const p = PARTNERS[box.dataset.partner];
    if (!p) continue;
    const out = { target: '_blank', rel: 'noopener' };
    const bonus = p.url && box.dataset.bonus;   // only with our referral link: the words are checked on the card's own page
    box.className = 'actions';
    box.replaceChildren(...[
        bonus
            ? h('div', { class: 'tag-row' }, [h('span', { class: 'badge' }, 'Referral link'), h('span', { class: 'plus', 'aria-hidden': 'true' }, '+'), h('span', { class: 'badge badge-soon' }, 'Sign-up bonus')])
            : p.url ? h('span', { class: 'badge' }, 'Referral link') : null,
        bonus ? h('p', { class: 'note' }, bonus) : null,
        h('a', { class: 'btn btn-primary', href: p.url || p.site, ...out }, 'Sign up'),   // the referral link carries the code itself
    ].filter(Boolean));
}
