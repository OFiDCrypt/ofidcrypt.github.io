// Liquidity store plug-in: an optional second place to buy (for Giddy's Shop, Amazon).
// Turned on from the store file only:
//   "distributor": { "name": "Amazon", "storeUrl": "https://...", "logo": "stores/NAME/media/..." }
//     storeUrl is the store's page there; logo is a small mark shown left of each button's words
//   "distributorUrl": "https://..."   on a product, its own page there (else it opens storeUrl)
// No "distributor" block: the switch is hidden and the shop works as before.
// A name with no addresses yet: the switch shows, and its buttons and store link say Coming soon.
// Buying here keeps the cart as it is.

import { keep } from './format.js';

// Only plain https addresses are used; anything else counts as not set
const safe = (u) => (/^https:\/\/[^\s"'<>]+$/.test(u || '') ? u : '');

export function createDistributor(store, onChange) {
    const d = store.distributor || {};
    const name = String(d.name || '').trim();
    const storeUrl = safe(d.storeUrl);
    const on = Boolean(name);
    const KEY = `lq-buy-${store.id}`;
    let away = on && keep('session', KEY) === 'away';

    return {
        on,
        name,
        storeUrl,
        logo: String(d.logo || '').trim(),
        away: () => away,
        set(next) {
            away = on && Boolean(next);
            keep('session', KEY, away ? 'away' : null);
            onChange();
        },
        urlOf: (p) => safe(p.distributorUrl) || storeUrl,
    };
}
