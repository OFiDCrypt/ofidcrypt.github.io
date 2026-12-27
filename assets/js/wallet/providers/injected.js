// assets/js/wallet/providers/injected.js
// Fallback for older wallet apps that only put an object on window.
// Same contract as wallet-standard.js.

export const id = 'injected';

const FOUND = [
    ['Solflare', () => (window.solflare?.isSolflare ? window.solflare : null)],
    ['Phantom', () => (window.phantom?.solana?.isPhantom ? window.phantom.solana : null)],
    ['Backpack', () => window.backpack?.solana || null],
    ['Solana wallet', () => window.solana || null],
];

const handles = new Map();

function makeHandle(name, p) {
    let address = null;
    const read = (r) => (r?.publicKey || p.publicKey)?.toString() || null;
    return {
        name,
        icon: '',
        source: id,
        async connect({ silent = false } = {}) {
            if (silent) {
                if (p.isConnected && p.publicKey) return (address = read());
                if (!p.isPhantom) return null; // only Phantom supports a silent check
                return (address = read(await p.connect({ onlyIfTrusted: true })));
            }
            return (address = read(await p.connect()));
        },
        async disconnect() {
            address = null;
            try { await p.disconnect?.(); } catch (e) { /* already gone */ }
        },
        get canSignOnly() { return typeof p.signTransaction === 'function'; },   // can sign without sending (ofid-wallet.js then sends it)
        async signAndSend(bytes) {
            if (!window.solanaWeb3) throw new Error('Solana library did not load');
            const tx = window.solanaWeb3.VersionedTransaction.deserialize(bytes);
            const r = await p.signAndSendTransaction(tx);
            return typeof r === 'string' ? r : r.signature;
        },
        async signTransaction(bytes) {
            const tx = window.solanaWeb3.VersionedTransaction.deserialize(bytes);
            return (await p.signTransaction(tx)).serialize();
        },
        async signMessage(bytes) {
            const r = await p.signMessage(bytes, 'utf8');
            return r.signature || r;
        },
        onAccountChange(cb) {
            const fn = (pk) => cb(pk ? pk.toString() : null);
            p.on?.('accountChanged', fn);
            return () => p.off?.('accountChanged', fn);
        },
    };
}

export function start(onListChange) {
    // Injected wallets can appear a moment after load
    const scan = () => {
        const seen = new Set([...handles.values()].map((h) => h._p));
        let changed = false;
        for (const [name, get] of FOUND) {
            const p = get();
            if (!p || seen.has(p) || handles.has(name)) continue;
            const h = makeHandle(name, p);
            Object.defineProperty(h, '_p', { value: p });
            handles.set(name, h);
            seen.add(p);
            changed = true;
        }
        if (changed) onListChange();
    };
    scan();
    window.addEventListener('load', scan);
    setTimeout(scan, 1000);
}

export function list() {
    return [...handles.values()];
}
