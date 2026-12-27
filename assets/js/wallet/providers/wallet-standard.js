// assets/js/wallet/providers/wallet-standard.js
// Wallet Standard provider: finds every Solana wallet that registers itself with the page
// (Solflare, Backpack, Phantom, and any wallet app's in-app browser that supports the standard).
//
// Provider contract (every provider file exports these):
//   id                      short name
//   start(onListChange)     begin finding wallets; call onListChange() when the list changes
//   list()                  array of wallet handles
// Wallet handle contract:
//   name, icon, source
//   connect({ silent })     -> address string or null
//   disconnect()
//   signAndSend(bytes, chain) -> signature (base58 string); chain defaults to the main network
//   signTransaction(bytes)  -> signed transaction bytes
//   signMessage(bytes)      -> signature bytes
//   onAccountChange(cb)     cb(address or null); returns an unsubscribe function

import { base58 } from '../shared.js';
import { NETWORKS } from '../../../../liquidity/wallet/network.js';

const CHAIN = NETWORKS.main.chain;   // the main network: outside wallets never sign Demo mode payments

export const id = 'wallet-standard';

const handles = new Map(); // wallet name -> handle
let notify = () => {};

function supportsSolana(w) {
    const f = w.features || {};
    if (!f['standard:connect']) return false;
    if (!(w.chains || []).some((c) => c.startsWith('solana:'))) return false;
    const send = f['solana:signAndSendTransaction'];
    if (!send) return false;
    // Jupiter swaps are version 0 transactions
    const versions = send.supportedTransactionVersions;
    return !versions || versions.includes(0);
}

function pickAccount(accounts) {
    return accounts.find((a) => (a.chains || []).includes(CHAIN)) || accounts[0] || null;
}

function makeHandle(w) {
    let account = null;
    const f = w.features;
    return {
        name: w.name,
        icon: w.icon,
        canSignOnly: Boolean(f['solana:signTransaction']),   // can sign without sending (ofid-wallet.js then sends it)
        source: id,
        async connect({ silent = false } = {}) {
            const out = await f['standard:connect'].connect({ silent });
            const accounts = out?.accounts?.length ? out.accounts : w.accounts || [];
            account = pickAccount(accounts);
            return account ? account.address : null;
        },
        async disconnect() {
            account = null;
            await f['standard:disconnect']?.disconnect();
        },
        async signAndSend(bytes, chain = CHAIN) {
            if (!account) throw new Error('Wallet is not connected');
            const [out] = await f['solana:signAndSendTransaction'].signAndSendTransaction({
                account, chain, transaction: bytes,
            });
            return base58(out.signature);
        },
        async signTransaction(bytes, chain = CHAIN) {
            const feature = f['solana:signTransaction'];
            if (!feature) throw new Error(`${w.name} cannot sign without sending`);
            const [out] = await feature.signTransaction({ account, chain, transaction: bytes });
            return out.signedTransaction;
        },
        async signMessage(bytes) {
            const feature = f['solana:signMessage'];
            if (!feature) throw new Error(`${w.name} cannot sign messages`);
            const [out] = await feature.signMessage({ account, message: bytes });
            return out.signature;
        },
        onAccountChange(cb) {
            const events = f['standard:events'];
            if (!events) return () => {};
            return events.on('change', ({ accounts }) => {
                if (!accounts) return;
                account = pickAccount(accounts);
                cb(account ? account.address : null);
            });
        },
    };
}

function register(...wallets) {
    for (const w of wallets) {
        if (supportsSolana(w) && !handles.has(w.name)) handles.set(w.name, makeHandle(w));
    }
    notify();
    return () => {
        wallets.forEach((w) => handles.delete(w.name));
        notify();
    };
}

export function start(onListChange) {
    notify = onListChange;
    const api = Object.freeze({ register });
    // Wallets that load after the page announce themselves with this event
    window.addEventListener('wallet-standard:register-wallet', ({ detail: callback }) => {
        try { callback(api); } catch (e) { console.warn('[wallet] register failed', e); }
    });
    // Wallets that loaded before the page answer this event
    try {
        window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api }));
    } catch (e) { console.warn('[wallet] app-ready failed', e); }
}

export function list() {
    return [...handles.values()];
}
