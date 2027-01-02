/* ================================================================
   liquidity/account/wallet-link.js
   Linking a Solana wallet to the OFiD account (selling step 4, Jan 2, 2027): the same three steps Blinko uses on the
   points engine (apps/giddys-blinko/src/walletLink.js), on the account service. Ask for a one-time message, have the wallet app
   sign it, send the signature back. Signing costs nothing and moves nothing, and no key ever leaves the wallet app.
   The wallet app is reached through the site's one wallet module (assets/js/wallet/ofid-wallet.js), so every wallet the site
   supports can link, and only wallets the person already has: no wallet is made here.

   A module, so it sets window.LiquidityWalletLink for the page's plain scripts (liquidity/signup/signup.js):
     LiquidityWalletLink.found()              wallet apps in this browser [{ name, icon }]
     LiquidityWalletLink.openInApp()          [{ name, url }] to open this page in a wallet app's own browser (phones)
     LiquidityWalletLink.link(name, call)     connects that wallet and links it; call(method, path, body) is the account
                                              service's signed-in request (LiquidityAccountSession.accounts). -> the wallet list
     LiquidityWalletLink.short(address)       "8czQ…vfGF"
     LiquidityWalletLink.cashOut              the cash-out partner for Canadian dollars (KOHO, liquidity/wallet/partners.js)
   ================================================================ */
import { ofidWallet } from '../../assets/js/wallet/ofid-wallet.js';
import { PARTNERS } from '../wallet/partners.js';

/** Signature bytes to base64, as the account service checks them (a wallet that answers with text gives base58 already) */
function toText(signature) {
    if (typeof signature === 'string') return signature;
    let s = '';
    for (const b of signature) s += String.fromCharCode(b);
    return btoa(s);
}

async function link(name, call) {
    const address = await ofidWallet.connect(name);
    if (!address) throw new Error('No wallet account was shared.');
    const ask = await call('POST', '/v1/me/wallets/challenge', { address });
    const signature = await ofidWallet.signMessage(new TextEncoder().encode(ask.message));
    return call('POST', '/v1/me/wallets/verify', { nonce: ask.nonce, signature: toText(signature) });
}

/** The site's own crisp logo for a wallet app, where it has one (Tokin's Phantom file, Jan 2), in place of the small icon the
    app announces. The mark is kept as it is, cut square around the ghost. */
const LOGOS = { Phantom: '/assets/images/wallets/phantom-logo.webp' };

const short = (address) => {
    const a = String(address || '');
    return a.length > 10 ? `${a.slice(0, 4)}\u2026${a.slice(-4)}` : a;
};

window.LiquidityWalletLink = {
    found: () => ofidWallet.listWallets().map(({ name, icon }) => ({ name, icon: LOGOS[name] || icon })),
    openInApp: () => ofidWallet.openInAppLinks().map(({ name, url }) => ({ name, url })),
    link,
    short,
    cashOut: PARTNERS.koho,
};
// Wallets can announce themselves a moment after load: the page draws the list again when they do
ofidWallet.on('wallets', () => window.dispatchEvent(new CustomEvent('liquidity-wallets:found')));
window.dispatchEvent(new CustomEvent('liquidity-wallets:found'));

/* ================================================================
   End of liquidity/account/wallet-link.js
   ================================================================ */
