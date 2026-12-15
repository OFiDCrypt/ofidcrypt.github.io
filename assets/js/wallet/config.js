// assets/js/wallet/config.js
// The one place to change wallet behaviour.
// To add a wallet provider (for example Kinnected later): write one file in ./providers
// that exports the same functions as wallet-standard.js, import it here and add it to PROVIDERS.

import * as walletStandard from './providers/wallet-standard.js';
import * as injected from './providers/injected.js';

// Order = priority. The first provider that knows a wallet by name wins.
export const PROVIDERS = [walletStandard, injected];

// Saved connection: { address, walletName, savedAt }
export const STORAGE_KEY = 'ofid_wallet';

// Shown when someone has no wallet app yet. Self-custody wallets only.
// An entry with no url is hidden until a url is filled in.
export const GET_A_WALLET = [
    // Kinnected is an Android early-access beta: people register on this page first
    { name: 'Kinnected', note: 'Android early access', url: '/pages/kinnected.html' },
    { name: 'Solflare', note: 'iPhone, Android and desktop', url: 'https://solflare.com/download' },
];

// On a phone with no wallet in the browser, offer to reopen this page inside a wallet app.
// Format from docs.solflare.com (deeplinks, browse).
export const OPEN_IN_APP = [
    {
        name: 'Solflare',
        link: (pageUrl, refUrl) =>
            `https://solflare.com/ul/v1/browse/${encodeURIComponent(pageUrl)}?ref=${encodeURIComponent(refUrl)}`,
    },
];
