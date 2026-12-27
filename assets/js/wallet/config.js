// assets/js/wallet/config.js
// The one place to change wallet behaviour.
// To add a wallet provider (for example Kinnected later): write one file in ./providers
// that exports the same functions as wallet-standard.js, import it here and add it to PROVIDERS.
// Sign-in for people with no wallet app is one plug-in, set in SIGN_IN below.

import '../site/servers.js';   // the site's server addresses (GIDDYS_SERVERS)
import * as walletStandard from './providers/wallet-standard.js';
import * as injected from './providers/injected.js';

// Order = priority. The first provider that knows a wallet by name wins.
export const PROVIDERS = [walletStandard, injected];

// Saved connection: { address, walletName, savedAt }
export const STORAGE_KEY = 'ofid_wallet';

// Shown when someone has no wallet app yet. Self-custody wallets only.
// An entry with no url is hidden until a url is filled in.
export const GET_A_WALLET = [
    // Kinnected is public on Google Play (Android); its page has the Get it on Google Play button
    { name: 'Kinnected', note: 'Android, on Google Play', url: '/pages/kinnected.html' },
    { name: 'Solflare', note: 'iPhone, Android and desktop', url: 'https://solflare.com/download' },
];

// On a phone with no wallet in the browser, offer to reopen this page inside a wallet app's own browser,
// where that app's wallet shows as installed. Each link is the app's own "browse" deep link
// (docs.solflare.com, docs.backpack.app and docs.phantom.com, deeplinks > browse). logo is the wallet's own icon,
// as each wallet gave it to the Solana Wallet Adapter (assets/images/wallets/). Shown in this order on the
// Connect sheet's Wallet apps row (liquidity/wallet/open-in-row.js).
const browseLink = (base) => (pageUrl, refUrl) => `${base}/${encodeURIComponent(pageUrl)}?ref=${encodeURIComponent(refUrl)}`;
export const OPEN_IN_APP = [
    { name: 'Solflare', logo: '/assets/images/wallets/solflare.svg', link: browseLink('https://solflare.com/ul/v1/browse') },
    { name: 'Backpack', logo: '/assets/images/wallets/backpack.png', link: browseLink('https://backpack.app/ul/v1/browse') },
    { name: 'Phantom', logo: '/assets/images/wallets/phantom.svg', link: browseLink('https://phantom.com/ul/browse') },
];

// Sign in with Google, Apple or email (Privy, until the Kinnected swap). People get a Solana
// wallet of their own and can export its key from the Wallet menu.
// The plug-in's code is plugins/privy/, built to `module`. Set SIGN_IN to null to switch it off;
// to remove it, see the top of plugins/privy/privy-sign-in.js.
export const SIGN_IN = {
    module: '/assets/js/wallet/sign-in/privy.js',
    appId: 'cmxtxlkcg00490gkzc1d2rghc', // Privy App ID (public; the secret stays on the server)
    // on: false hides a method. Apple waits on OFiDCrypt's own Apple developer sign-in keys.
    methods: [
        { id: 'google', label: 'Sign in with Google', on: true },
        { id: 'apple', label: 'Sign in with Apple', on: false },
        { id: 'email', label: 'Sign in with email', on: true },
    ].filter((m) => m.on),
    returnParam: 'privy_oauth_code', // on the page's address when Google or Apple sends someone back
    // Solana calls go to the site's own node address (giddy-key-swaps /api/rpc: Helius first, the public node as backup),
    // so the sign-in wallet uses the same nodes as the servers. Live updates (a websocket) use servers.js's solanaSocket.
    rpcUrl: `${globalThis.GIDDYS_SERVERS.swap}/api/rpc`,
    rpcSocketUrl: globalThis.GIDDYS_SERVERS.solanaSocket,
    // Solana's test network, only for Demo mode (no real money): sent with chain 'solana:devnet'. Its calls go to the shop
    // server's devnet address (giddy-key-swaps /api/rpc/devnet: Helius's devnet node), because the free public devnet node
    // turns busy apps away. Live updates (a websocket) stay on the public devnet node; they are few.
    devnetRpcUrl: `${globalThis.GIDDYS_SERVERS.swap}/api/rpc/devnet`,
    devnetSocketUrl: 'wss://api.devnet.solana.com',
};
