// plugins/privy/privy-sign-in.js
// ======================================================================================
// Privy sign-in plug-in: Google, Apple or email sign-in for people with no wallet app.
// Privy makes them a Solana wallet that is theirs; they can export its key at any time.
//
// Built by Vite to /assets/js/wallet/sign-in/privy.js and loaded only when someone taps
// a sign-in button, or comes back already signed in. Pages never talk to Privy: this
// module registers Privy's Solana wallet with the Wallet Standard, so the site's wallet
// module (assets/js/wallet/ofid-wallet.js) uses it like any other wallet app.
//
// Contract (what ofid-wallet.js calls):
//   start(settings)        mount Privy (once), wait until it is ready -> api
//   api.signIn(method)     'google' | 'apple' | 'email' -> wallet name, once its wallet is ready
//   api.finishSignIn()     after Google or Apple sends the person back to the page -> wallet name
//   api.exportKey()        Privy's own key export window (the site never sees the key)
//   api.signOut()          end the Privy session and take its wallet off the page
//   api.isSignInWallet(name)
//
// To take Privy out (for example at the Kinnected swap): delete this folder, the SIGN_IN
// entry in assets/js/wallet/config.js, the privy-sign-in input in vite.config.js and the
// Privy packages in package.json. Ask people to export their key first (Wallet menu).
// ======================================================================================

import { createElement, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { PrivyProvider, usePrivy, useLogin } from '@privy-io/react-auth';
import { useStandardWallets, useExportWallet, useCreateWallet } from '@privy-io/react-auth/solana';
import { createSolanaRpc, createSolanaRpcSubscriptions } from '@solana/kit';

const READY_WAIT_MS = 20000;  // how long Privy may take to start (it checks this site with Privy first)
const WALLET_WAIT_MS = 15000; // after sign-in, how long Privy may take to make or load the wallet

// The latest Privy state, copied out of React on every render
const live = { privy: null, wallet: null, exportWallet: null, createWallet: null };
let unregister = null; // takes Privy's wallet off the page again
let pendingLogin = null; // { resolve, reject } while the Privy window is open

// ---------- waiting on Privy ----------
const waiters = new Set();
function settle() {
    for (const w of [...waiters]) if (w.test()) { waiters.delete(w); clearTimeout(w.timer); w.resolve(); }
}
function waitFor(test, ms, message) {
    if (test()) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const w = { test, resolve };
        w.timer = ms ? setTimeout(() => { waiters.delete(w); reject(new Error(message)); }, ms) : null;
        waiters.add(w);
    });
}

// ---------- the Privy wallet on the page ----------
const isPrivyWallet = (w) => Boolean(w?.features?.['privy:'] && w.isPrivyWallet);

// The Wallet Standard handshake (as in @wallet-standard/wallet's registerWallet)
function showWalletOnPage(wallet) {
    if (live.wallet === wallet) return;
    unregister?.();
    live.wallet = wallet;
    const callback = (api) => { unregister = api.register(wallet); };
    window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: callback }));
}
function hideWalletFromPage() {
    unregister?.();
    unregister = null;
    live.wallet = null;
}

// ---------- React side: one hidden component that reports Privy's state ----------
function Bridge() {
    const privy = usePrivy();
    const { ready, wallets } = useStandardWallets();
    const { exportWallet } = useExportWallet();
    const { createWallet } = useCreateWallet();
    const { login } = useLogin({
        onComplete: () => { pendingLogin?.resolve(); pendingLogin = null; },
        onError: (error) => { pendingLogin?.reject(new Error(`Sign-in cancelled (${error})`)); pendingLogin = null; },
    });

    const wallet = ready && privy.authenticated
        ? wallets.find((w) => isPrivyWallet(w) && w.accounts.length) || null
        : null;

    useEffect(() => {
        Object.assign(live, { privy: { ...privy, login }, exportWallet, createWallet });
        if (wallet) showWalletOnPage(wallet);
        else if (live.wallet) hideWalletFromPage();
        settle();
    });
    return null;
}

// ---------- start ----------
// Privy is mounted once per page; each call then waits for it to be ready, so a retry works
let mounted = false;

export async function start(settings) {
    if (!mounted) { mount(settings); mounted = true; }
    // Privy stays not-ready if this site isn't on the app's allowed list in Privy's dashboard
    await waitFor(() => live.privy?.ready, READY_WAIT_MS, 'Sign-in is not available on this site yet.');
    return api;
}

// A domain's front page comes back as /index.html, because Privy refuses an address with no path.
// Inside a phone app (Giddy's Shop on Android) the page's own address is the app's https://localhost, which the phone's
// browser can't open: Google refuses to sign in inside the app's web view, so the app opens Google in a browser tab and
// claims a web address of its own for the way back (an App Link). The app's script sets GIDDYS_APP_SIGN_IN.returnUrl
// before this module loads (apps/giddys-shop/mobile/native/sign-in-return.js); the website never sets it.
function oauthReturnAddress() {
    const appReturn = globalThis.GIDDYS_APP_SIGN_IN?.returnUrl;
    if (appReturn) return appReturn;
    const path = window.location.pathname.replace(/\/$/, '') || '/index.html';
    return window.location.origin + path;
}

function mount({ appId, methods, rpcUrl, rpcSocketUrl, devnetRpcUrl, devnetSocketUrl }) {
    const holder = document.createElement('div');
    holder.id = 'privy-sign-in';
    document.body.appendChild(holder);

    // Privy's windows take the page's own accent colour (the palette is never changed here) and show the Giddy Key logo at the
    // top of each window (Madden, Dec 27: its sheets showed an empty circle)
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || undefined;
    const logo = new URL('/assets/images/webp/giddy-key-logo-2.webp', window.location.origin).href;
    // Privy's "Transaction signed!" circle: its fill is Privy's --privy-color-success-light and its tick --privy-color-success (both
    // Privy's own CSS variables, set on body so they win over the ones Privy puts on :root). The fill takes the same accent as
    // Privy's Close button, the tick black (Madden, Jan 2: "the same pink as button with black checkmark"). The palette is unchanged.
    if (accent) document.body.style.setProperty('--privy-color-success-light', accent);
    document.body.style.setProperty('--privy-color-success', '#000');

    createRoot(holder).render(
        createElement(PrivyProvider, {
            appId,
            config: {
                loginMethods: methods.map((m) => m.id),
                // Google and Apple send people back to this page, written as Privy's dashboard lists it
                // under Allowed OAuth redirect URLs (exact match, with a path, no query or trailing slash)
                customOAuthRedirectUrl: oauthReturnAddress(),
                appearance: { theme: 'dark', accentColor: accent, logo, walletChainType: 'solana-only' },
                embeddedWallets: { solana: { createOnLogin: 'users-without-wallets' } },
                solana: {
                    rpcs: {
                        'solana:mainnet': {
                            rpc: createSolanaRpc(rpcUrl),
                            rpcSubscriptions: createSolanaRpcSubscriptions(rpcSocketUrl),
                        },
                        // The test shop's devnet payments (no real money); only sent when a page asks for chain 'solana:devnet'
                        ...(devnetRpcUrl ? { 'solana:devnet': {
                            rpc: createSolanaRpc(devnetRpcUrl),
                            rpcSubscriptions: createSolanaRpcSubscriptions(devnetSocketUrl),
                        } } : {}),
                    },
                },
            },
        }, createElement(Bridge)),
    );
}

// Privy makes the wallet straight after sign-in; make it here if that didn't happen
async function walletReady() {
    try {
        await waitFor(() => live.wallet, WALLET_WAIT_MS, 'no wallet yet');
    } catch {
        await live.createWallet();
        await waitFor(() => live.wallet, WALLET_WAIT_MS, 'Privy could not make your wallet. Please try again.');
    }
    return live.wallet.name;
}

// ---------- what ofid-wallet.js calls ----------
const api = {
    async signIn(method) {
        if (!live.privy.authenticated) {
            await new Promise((resolve, reject) => {
                pendingLogin = { resolve, reject };
                live.privy.login({ loginMethods: [method] });
            });
        }
        return walletReady();
    },

    // Google and Apple leave the page; Privy finishes the sign-in when it starts on the way back
    async finishSignIn() {
        await waitFor(() => live.privy.authenticated, WALLET_WAIT_MS, 'Sign-in did not finish. Please try again.');
        return walletReady();
    },

    async exportKey() {
        const address = live.wallet?.accounts[0]?.address;
        if (!address) throw new Error('Sign in first to export your key');
        await live.exportWallet({ address });
    },

    async signOut() {
        hideWalletFromPage();
        if (live.privy?.authenticated) await live.privy.logout();
    },

    isSignInWallet: (name) => Boolean(live.wallet && live.wallet.name === name),
};
