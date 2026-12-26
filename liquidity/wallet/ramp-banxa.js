/* Liquidity wallet: Banxa behind the on/off ramp sheet (Buy SOL with CAD, Sell USDC for CAD).
   A plug-in. The wallet page hands it to its ramp sheet with setRampProvider(); remove that line and this
   file, and the sheet goes back to its placeholder. No packages.

   Non-custodial both ways:
     Buy    the giddy-key-swaps server asks Banxa for a checkout with the person's own wallet address,
            and Banxa sends the SOL there once their payment clears.
     Sell   Banxa sends the person back with the order id. The server reads the order from Banxa and answers
            with Banxa's deposit address and the exact USDC amount. The wallet's own transfer builder (Send's,
            send-transfer.js prepareTransfer, handed in as buildSale) checks the address, builds and simulates
            the transfer here, and the person's own wallet signs it.
   The Banxa partner key lives on the server. This file never sees it, and every address it sends money to
   comes from Banxa's own order record through the server, never from the return link.

   Exports: createBanxaRamp */

import '../../assets/js/site/servers.js';   // the site's server addresses (GIDDYS_SERVERS)

const TIMEOUT_MS = 20000;
const isOrderId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(v);
const isCheckout = (v) => {
    try {
        const u = new URL(v);
        return u.protocol === 'https:' && ['banxa.com', 'banxa-sandbox.com'].some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`));
    } catch { return false; }
};

/**
 * createBanxaRamp({ getWallet, signAndSend, buildSale, server, fetchImpl, location, history })
 *   getWallet()            the connected address, or null
 *   signAndSend(tx)        the wallet module's signAndSendTransaction -> signature
 *   buildSale({ from, to, raw })  Send's prepareTransfer for USDC -> { ok, tx } or { ok: false, error }
 * Returns { name, units, isOpen(), start(side, amount), readReturn(), prepareSale(orderId), sendSale(prepared) }.
 */
export function createBanxaRamp({
    getWallet,
    signAndSend,
    buildSale,
    server = globalThis.GIDDYS_SERVERS.swap,
    fetchImpl = (...a) => fetch(...a),
    location = window.location,
    history = window.history,
}) {
    let open = null;   // the server's answer to /api/ramp/config, read once

    const post = async (path, body) => {
        let r;
        try {
            r = await fetchImpl(`${server}${path}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(TIMEOUT_MS),
            });
        } catch {
            return { success: false, message: 'Banxa could not be reached. Please try again in a moment.' };
        }
        const data = await r.json().catch(() => null);
        return data && typeof data === 'object' ? data : { success: false, message: 'Something went wrong. Please try again.' };
    };

    return {
        name: 'Banxa',
        units: { buy: 'CAD', sell: 'USDC' },   // what the amount box is in for each side

        /** True once the server has its Banxa keys. Read once per page. */
        async isOpen() {
            if (open !== null) return open;
            try {
                const r = await fetchImpl(`${server}/api/ramp/config`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
                open = (await r.json())?.banxa === true;
            } catch { open = false; }
            return open;
        },

        /** Start a buy or sell: the server makes the Banxa order, then this page goes to Banxa's checkout. */
        async start(side, amount) {
            const walletAddress = getWallet();
            if (!walletAddress) return { ok: false, message: 'Connect your wallet first.' };
            const r = await post('/api/ramp/banxa/order', { side, walletAddress, amount: String(amount || '').trim() });
            if (!r.success || !isCheckout(r.checkoutUrl)) return { ok: false, message: r.message || 'Banxa could not start the checkout.' };
            location.assign(r.checkoutUrl);
            return { ok: true };
        },

        /** On the way back from Banxa: { side, orderId } from the address bar, then the address bar is tidied. */
        readReturn() {
            const q = new URLSearchParams(location.search);
            if (q.get('ramp') !== 'banxa') return null;
            const side = q.get('side') === 'sell' ? 'sell' : 'buy';
            const orderId = q.get('orderId');
            ['ramp', 'side', 'orderId', 'providerWalletAddress', 'providerWalletAddressTag', 'blockchain', 'coinType', 'coinAmount', 'customerWalletAddress']
                .forEach((k) => q.delete(k));
            const rest = q.toString();
            history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
            return { side, orderId: isOrderId(orderId) ? orderId : null };
        },

        /** A sell's transfer: Banxa's deposit address and amount from the server, built here -> { ok, amount, to, tx } or { ok: false, message, retry }. */
        async prepareSale(orderId) {
            const walletAddress = getWallet();
            if (!walletAddress) return { ok: false, message: 'Connect your wallet to finish the sale.' };
            const r = await post('/api/ramp/banxa/sale', { orderId, walletAddress });
            if (!r.success || typeof r.to !== 'string' || !/^\d+$/.test(String(r.raw))) {
                return { ok: false, message: r.message || 'The sale could not be prepared.', retry: r.code === 'not_ready' };
            }
            try {
                const built = await buildSale({ from: walletAddress, to: r.to, raw: BigInt(r.raw) });
                if (!built.ok) return { ok: false, message: built.error };
                return { ok: true, amount: String(r.amount), to: r.to, tx: built.tx };
            } catch {
                return { ok: false, message: 'Solana could not be reached. Please try again.', retry: true };
            }
        },

        /** The person's wallet signs and sends the prepared transfer -> { ok, signature } or { ok: false, message }. */
        async sendSale(prepared) {
            try {
                const signature = await signAndSend(prepared.tx);
                return { ok: true, signature: String(signature || '') };
            } catch (err) {
                return { ok: false, message: /reject|cancel|denied/i.test(String(err?.message)) ? 'The transfer was cancelled. Nothing was sent.' : 'The wallet could not send the transfer. Nothing was sent.' };
            }
        },
    };
}
