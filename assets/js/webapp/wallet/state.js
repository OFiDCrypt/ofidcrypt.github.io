// ================================================
// assets/js/webapp/wallet/state.js
// What the wallet page's files share: the token lists and the page's current state (the connected wallet,
// the latest prices and balances, and the swap sheet). One object, so every file reads the same values.
// ================================================

// One list of the wallet page's tokens; COMMUNITY_TOKENS are the ONE KIN rows, KINNECTED_TOKENS the Kinnected token
// library rows (Madden, Dec 27, 2026), CARD_TOKENS the large cards. Mints, decimals and coins: swap-engine.js OFID_TOKENS.
export const COMMUNITY_TOKENS = ['ONE', 'KIN', 'DOBBY', 'MYLO', 'DUNO', 'CPT', 'SINU'];
export const KINNECTED_TOKENS = ['RENDER', 'W', 'GRASS', 'JITOSOL', 'SANC', '2Z', 'BP', 'ME', 'IO', 'ZEC', 'WETH', 'WBTC', 'CBLTC', 'TIP', 'CASH'];
export const CARD_TOKENS = ['EXPB', 'GIDDY', 'CADG'];
// Tokens shown as list rows (their values carry the currency code, big amounts are shortened)
export const LIST_TOKENS = [...COMMUNITY_TOKENS, ...KINNECTED_TOKENS];
export const WALLET_TOKENS = ['SOL', 'USDC', ...CARD_TOKENS, ...LIST_TOKENS];

// The swap sheet's headed lists, in the order Show all lists them (liquidity/wallet/swap-sheet.js)
export const TOKEN_GROUPS = Object.freeze([
    { id: 'giddy', title: 'Giddy Money', symbols: CARD_TOKENS },
    { id: 'worldwide', title: 'Worldwide', symbols: ['SOL', 'USDC'] },
    { id: 'onekin', title: 'ONE KIN tokens', symbols: COMMUNITY_TOKENS },
    { id: 'kinnected', title: 'Kinnected tokens', symbols: KINNECTED_TOKENS },
]);

// How a token's symbol is written where it differs from its key
const LABELS = { EXPB: 'eXPB', JITOSOL: 'jitoSOL', CBLTC: 'cbLTC' };
export const tokenLabel = (sym) => LABELS[sym] || sym;

// Each list row's name under its symbol (wallet/token-rows.js). Pictures: swap-engine.js OFID_TOKENS logo.
export const TOKEN_NAMES = Object.freeze({
    ONE: 'ONE KIN', KIN: 'Kin', DOBBY: 'Dobby', MYLO: 'MYLO Cat', DUNO: 'DUNO Global', CPT: 'Captain Trench', SINU: 'Sock Inu',
    RENDER: 'Render', W: 'Wormhole', GRASS: 'Grass', JITOSOL: 'Jito Staked SOL', SANC: 'Sanctum (was CLOUD)', '2Z': 'DoubleZero',
    BP: 'Backpack', ME: 'Magic Eden', IO: 'io.net', ZEC: 'Zcash', WETH: 'Wrapped Ether (Wormhole)', WBTC: 'Wrapped BTC (Wormhole)',
    CBLTC: 'Coinbase Wrapped LTC', TIP: 'Token Index Protocol', CASH: 'Phantom Cash',
});

export const state = {
    connectedWallet: null,   // the connected address, or null
    connectionMethod: null,  // how it connected (a wallet app's name, or a sign-in method)
    latestPrices: {},        // USD price per symbol
    latestChanges: {},       // 24 h change in percent per symbol, or null when no price source has one
    latestBalances: {},      // exact token amounts as decimal text, from the server (the page shows big ones shortened, e.g. 1.20M)
    network: 'main',         // the wallet's network: 'main', or 'devnet' in Demo mode (liquidity/wallet/network.js)
    netTokens: null,         // in Demo mode the devnet test tokens, { SYM: { mint, decimals } }; null on the main network
    netPool: null,           // in Demo mode what the test swap wallet holds, { SYM: 'amount' } (the swap sheet stops what it can't pay)
    netCadPrices: null,      // in Demo mode the prices the network sets itself, in CAD (test GIDDY: 1)
    swapSheet: null,         // the swap sheet, set up at the end of wallet.js
    sendSheet: null,         // the send sheet, set up at the end of wallet.js
    activity: null,          // the Activity list (liquidity/wallet/activity.js), set up at the end of wallet.js
    lastFetchWallet: null,   // the address the last balance read was for
    isUpdating: false,       // a balance read is running
    balancesAgain: false,    // another read was asked for while it ran: one more follows it
};
