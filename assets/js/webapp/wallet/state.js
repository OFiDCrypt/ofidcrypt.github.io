// ================================================
// assets/js/webapp/wallet/state.js
// What the wallet page's files share: the token lists and the page's current state (the connected wallet,
// the latest prices and balances, and the swap sheet). One object, so every file reads the same values.
// ================================================

// One list of the wallet page's tokens; COMMUNITY_TOKENS are the ONE KIN rows, CARD_TOKENS the large cards
export const COMMUNITY_TOKENS = ['ONE', 'KIN', 'DOBBY', 'MYLO', 'DUNO', 'CPT', 'SINU'];
export const CARD_TOKENS = ['EXPB', 'GIDDY', 'CADG'];
export const WALLET_TOKENS = ['SOL', 'USDC', ...CARD_TOKENS, ...COMMUNITY_TOKENS];

export const state = {
    connectedWallet: null,   // the connected address, or null
    connectionMethod: null,  // how it connected (a wallet app's name, or a sign-in method)
    latestPrices: {},        // USD price per symbol
    latestChanges: {},       // 24 h change in percent per symbol, or null when no price source has one
    latestBalances: {},      // exact token amounts as decimal text, from the server (the page shows big ones shortened, e.g. 1.20M)
    swapSheet: null,         // the swap sheet, set up at the end of wallet.js
    sendSheet: null,         // the send sheet, set up at the end of wallet.js
    lastFetchWallet: null,   // the address the last balance read was for
    isUpdating: false,       // a balance read is running
};
