// assets/js/wallet/ofid-wallet.js
// The site's wallet module. Pages talk to this, never to a wallet app directly.
//
//   import { ofidWallet } from '/assets/js/wallet/ofid-wallet.js';
//   ofidWallet.listWallets()          wallets found in this browser [{ name, icon, source }]
//   ofidWallet.connect(name)          ask that wallet to connect -> address
//   ofidWallet.restore()              quiet reconnect of the last wallet, no popup -> address or null
//   ofidWallet.disconnect()           also from a page that never reconnected (ends a sign-in wallet's session)
//   window event 'ofid-wallet:change' the same as on('change'), for plain scripts
//   ofidWallet.address / walletName / saved
//   ofidWallet.on('change', cb)       cb({ address, walletName }) on connect, disconnect, account switch
//   ofidWallet.on('wallets', cb)      cb(list) when wallets appear
//   ofidWallet.signAndSendTransaction(tx, { chain })   tx = bytes, base64 or a transaction object -> signature;
//                                     chain defaults to the main network ('solana:devnet' for test sends). Where that network
//                                     has serverSends (liquidity/wallet/network.js), the wallet only signs and the site's own
//                                     node sends it; a wallet that can't sign without sending still sends it itself.
//   ofidWallet.signTransaction(tx, { chain })   signs only, nothing is sent; chain as above
//   ofidWallet.signMessage(bytes)
//   ofidWallet.signer                 old-style signer for code that calls signer.signAndSendTransaction(vtx)
//   ofidWallet.getAWalletLinks() / openInAppLinks()
//   ofidWallet.signInMethods          [{ id, label }] for people with no wallet app (SIGN_IN in config.js)
//   ofidWallet.signIn(id)             sign in (Google, Apple, email), then connect the wallet it gives -> address
//   ofidWallet.canExportKey           true while that sign-in wallet is connected
//   ofidWallet.exportKey()            open the sign-in provider's own key export window
//
// It is also on window.ofidWallet for plain scripts such as swap-engine.js.

import { PROVIDERS, STORAGE_KEY, GET_A_WALLET, OPEN_IN_APP, SIGN_IN } from './config.js';
import { toBytes } from './shared.js';
import { NETWORKS, sendSigned } from '../../../liquidity/wallet/network.js';

const listeners = { change: new Set(), wallets: new Set() };
const emit = (type, value) => {
    listeners[type].forEach((cb) => { try { cb(value); } catch (e) { console.error(e); } });
    // Plain scripts on the page hear connects and disconnects too (liquidity/wallet/wallet-status.js, the header's wallet chip)
    if (type === 'change') window.dispatchEvent(new CustomEvent('ofid-wallet:change', { detail: value }));
};

let active = null;      // connected wallet handle
let address = null;
let stopWatching = null;
let signInApi = null;   // the sign-in plug-in once loaded
let signInLoad = null;  // its loading promise (loaded on first use)

function readSaved() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null; } catch { return null; }
}
function writeSaved(value) {
    if (value) localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...value, savedAt: Date.now() }));
    else localStorage.removeItem(STORAGE_KEY);
}

function listWallets() {
    const byName = new Map();
    for (const p of PROVIDERS) for (const h of p.list()) if (!byName.has(h.name)) byName.set(h.name, h);
    return [...byName.values()];
}
const findWallet = (name) => listWallets().find((w) => w.name === name) || null;

function setActive(handle, addr) {
    stopWatching?.();
    stopWatching = null;
    active = addr ? handle : null;
    address = addr || null;
    if (active) {
        writeSaved({ address, walletName: active.name, signIn: isSignInWallet(active) });
        stopWatching = active.onAccountChange((next) => {
            if (!next) return setActive(null, null);
            address = next;
            writeSaved({ address, walletName: active.name, signIn: isSignInWallet(active) });
            emit('change', { address, walletName: active.name });
        });
    }
    emit('change', { address, walletName: active ? active.name : null });
}

// Wait up to `ms` for a wallet with this name to register
function waitForWallet(name, ms = 1500) {
    const found = findWallet(name);
    if (found || ms <= 0) return Promise.resolve(found);
    return new Promise((resolve) => {
        const done = (w) => { listeners.wallets.delete(check); clearTimeout(timer); resolve(w); };
        const check = () => { const w = findWallet(name); if (w) done(w); };
        const timer = setTimeout(() => done(findWallet(name)), ms);
        listeners.wallets.add(check);
    });
}

async function connect(name) {
    const handle = name ? findWallet(name) : listWallets()[0];
    if (!handle) throw new Error(name ? `${name} was not found in this browser` : 'NO_WALLET');
    const addr = await handle.connect({ silent: false });
    if (!addr) throw new Error('The wallet did not share an address');
    setActive(handle, addr);
    return addr;
}

async function restore() {
    if (SIGN_IN && new URLSearchParams(window.location.search).has(SIGN_IN.returnParam)) return finishSignIn();
    const saved = readSaved();
    if (!saved?.walletName) return null;
    if (saved.signIn) {
        try { await loadSignIn(); } catch (e) { return null; } // sign-in plug-in off or unreachable
    }
    const handle = await waitForWallet(saved.walletName, saved.signIn ? SIGN_IN_WAIT_MS : undefined);
    if (!handle) return null;
    try {
        const addr = await handle.connect({ silent: true });
        if (addr) { setActive(handle, addr); return addr; }
    } catch (e) { /* the wallet wants a tap first; stay disconnected */ }
    return null;
}

async function disconnect() {
    const handle = active;
    // A page that never reconnected (the header's wallet chip on another page) still ends a sign-in wallet's session
    const wasSignIn = handle ? isSignInWallet(handle) : Boolean(readSaved()?.signIn);
    writeSaved(null);
    setActive(null, null);
    try { await handle?.disconnect(); } catch (e) { /* ignore */ }
    if (wasSignIn) await loadSignIn().then((plugin) => plugin.signOut()).catch(() => {});
}

// ---------- Sign-in plug-in (people with no wallet app) ----------
const SIGN_IN_WAIT_MS = 15000; // a returning sign-in wallet can take a few seconds to load

function loadSignIn() {
    if (!SIGN_IN) return Promise.reject(new Error('Sign-in is off'));
    signInLoad ??= import(/* @vite-ignore */ SIGN_IN.module)
        .then((m) => m.start(SIGN_IN))
        .then((plugin) => { signInApi = plugin; return plugin; })
        .catch((e) => { signInLoad = null; throw e; });
    return signInLoad;
}

const isSignInWallet = (handle) => Boolean(handle && signInApi?.isSignInWallet(handle.name));

async function signIn(methodId) {
    const name = await (await loadSignIn()).signIn(methodId);
    await waitForWallet(name, SIGN_IN_WAIT_MS);
    return connect(name);
}

// Back from Google or Apple: let the plug-in finish, then connect the wallet it gives
async function finishSignIn() {
    try {
        const name = await (await loadSignIn()).finishSignIn();
        await waitForWallet(name, SIGN_IN_WAIT_MS);
        return await connect(name);
    } catch (e) {
        console.warn('[wallet] sign-in did not finish', e);
        return null;
    }
}

async function exportKey() {
    const plugin = await loadSignIn();
    await plugin.exportKey();
}

// Signing needs a live connection. Reconnect the saved wallet if the page lost it.
async function ensureConnected() {
    if (active) return active;
    if (await restore()) return active;
    const saved = readSaved();
    if (saved?.walletName && findWallet(saved.walletName)) { await connect(saved.walletName); return active; }
    throw new Error('Please connect your wallet first');
}

const ofidWallet = {
    listWallets: () => listWallets().map(({ name, icon, source }) => ({ name, icon, source })),
    connect,
    restore,
    disconnect,
    get address() { return address; },
    get walletName() { return active ? active.name : null; },
    get saved() { return readSaved(); },
    on(type, cb) { listeners[type].add(cb); return () => listeners[type].delete(cb); },
    async signAndSendTransaction(tx, { chain } = {}) {
        const wallet = await ensureConnected();
        const net = chain === NETWORKS.devnet.chain ? NETWORKS.devnet : NETWORKS.main;
        if (!net.serverSends || !wallet.canSignOnly) return wallet.signAndSend(toBytes(tx), chain);
        return sendSigned(net, await wallet.signTransaction(toBytes(tx), net.chain));
    },
    async signTransaction(tx, { chain } = {}) { return (await ensureConnected()).signTransaction(toBytes(tx), chain); },
    async signMessage(bytes) { return (await ensureConnected()).signMessage(bytes); },
    signer: {
        signAndSendTransaction: async (tx) => ({ signature: await ofidWallet.signAndSendTransaction(tx) }),
    },
    getAWalletLinks: () => GET_A_WALLET.filter((w) => w.url),
    signInMethods: SIGN_IN ? SIGN_IN.methods.map(({ id, label }) => ({ id, label })) : [],
    signIn,
    get canExportKey() { return isSignInWallet(active); },
    exportKey,
    openInAppLinks(pageUrl = window.location.href) {
        return OPEN_IN_APP.map((w) => ({ name: w.name, logo: w.logo, url: w.link(pageUrl, window.location.origin) }));
    },
};

// Start every provider once
for (const p of PROVIDERS) p.start(() => emit('wallets', listWallets()));

window.ofidWallet = ofidWallet;
export { ofidWallet };
