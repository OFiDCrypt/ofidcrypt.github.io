// assets/js/wallet/ofid-wallet.js
// The site's wallet module. Pages talk to this, never to a wallet app directly.
//
//   import { ofidWallet } from '/assets/js/wallet/ofid-wallet.js';
//   ofidWallet.listWallets()          wallets found in this browser [{ name, icon, source }]
//   ofidWallet.connect(name)          ask that wallet to connect -> address
//   ofidWallet.restore()              quiet reconnect of the last wallet, no popup -> address or null
//   ofidWallet.disconnect()
//   ofidWallet.address / walletName / saved
//   ofidWallet.on('change', cb)       cb({ address, walletName }) on connect, disconnect, account switch
//   ofidWallet.on('wallets', cb)      cb(list) when wallets appear
//   ofidWallet.signAndSendTransaction(tx)   tx = bytes, base64 or a transaction object -> signature
//   ofidWallet.signTransaction(tx) / signMessage(bytes)
//   ofidWallet.signer                 old-style signer for code that calls signer.signAndSendTransaction(vtx)
//   ofidWallet.getAWalletLinks() / openInAppLinks()
//
// It is also on window.ofidWallet for plain scripts such as swap-engine.js.

import { PROVIDERS, STORAGE_KEY, GET_A_WALLET, OPEN_IN_APP } from './config.js';
import { toBytes } from './shared.js';

const listeners = { change: new Set(), wallets: new Set() };
const emit = (type, value) => listeners[type].forEach((cb) => { try { cb(value); } catch (e) { console.error(e); } });

let active = null;      // connected wallet handle
let address = null;
let stopWatching = null;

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
        writeSaved({ address, walletName: active.name });
        stopWatching = active.onAccountChange((next) => {
            if (!next) return setActive(null, null);
            address = next;
            writeSaved({ address, walletName: active.name });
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
    const saved = readSaved();
    if (!saved?.walletName) return null;
    const handle = await waitForWallet(saved.walletName);
    if (!handle) return null;
    try {
        const addr = await handle.connect({ silent: true });
        if (addr) { setActive(handle, addr); return addr; }
    } catch (e) { /* the wallet wants a tap first; stay disconnected */ }
    return null;
}

async function disconnect() {
    const handle = active;
    writeSaved(null);
    setActive(null, null);
    try { await handle?.disconnect(); } catch (e) { /* ignore */ }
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
    async signAndSendTransaction(tx) { return (await ensureConnected()).signAndSend(toBytes(tx)); },
    async signTransaction(tx) { return (await ensureConnected()).signTransaction(toBytes(tx)); },
    async signMessage(bytes) { return (await ensureConnected()).signMessage(bytes); },
    signer: {
        signAndSendTransaction: async (tx) => ({ signature: await ofidWallet.signAndSendTransaction(tx) }),
    },
    getAWalletLinks: () => GET_A_WALLET.filter((w) => w.url),
    openInAppLinks(pageUrl = window.location.href) {
        return OPEN_IN_APP.map((w) => ({ name: w.name, url: w.link(pageUrl, window.location.origin) }));
    },
};

// Start every provider once
for (const p of PROVIDERS) p.start(() => emit('wallets', listWallets()));

window.ofidWallet = ofidWallet;
export { ofidWallet };
