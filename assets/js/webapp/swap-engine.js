// assets/js/webapp/swap-engine.js
// Swap engine for the wallet page (its swap sheet: liquidity/wallet/swap-sheet.js). One signature per swap, sent once:
//   1. the site's server builds the swap (Jupiter first, OKX as its backup; the keys stay on the server)
//   2. the visitor's wallet signs it (window.ofidWallet), nothing is sent yet
//   3. the server sends that signed swap and says how it went
// If a step fails the swap stops there, so it can't go out twice. The visitor can start again.

// ==================== TOKENS IN THE WALLET TABLE ====================
// One list for every page. Mints and decimals as used on the site; check a new token's
// decimals before adding it, because a wrong value swaps the wrong amount. logo is the coin picture the swap sheet shows;
// logoShape 'case' marks a picture that isn't a round coin (the sheet fades it in place of a coin spin).
const OFID_TOKENS = {
    SOL:   { mint: 'So11111111111111111111111111111111111111112', decimals: 9, logo: '/assets/images/webp/sol-case.webp', logoShape: 'case' },
    USDC:  { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', decimals: 6, logo: '/assets/images/webp/usdc-case.webp', logoShape: 'case' },
    EXPB:  { mint: 'GsKuLQsKCEnfQxuk4icTEQjc11Av8WiqW31CxZqZpump', decimals: 6, logo: '/brands/ofidcrypt/media/token-expb.webp' },
    GIDDY: { mint: '8kQzvMELBQGSiFmrXqLuDSpYVLKkNoXE4bUQCC14wj3Z', decimals: 6, logo: '/brands/ofidcrypt/media/token-giddy.webp' },
    CADG:  { mint: 'CADGKVBTfVqcTaTAFko4P6Vd5ZMMr7tXYs5Sn1GyLoyu', decimals: 6, logo: '/brands/ofidcrypt/media/token-cadg.webp' }, // decimals from cadg.json
    ONE:   { mint: '9Fdne837tZp97nDZTUqxv9t8Gwp2BwRf8EF7PGAAfoNe', decimals: 6, logo: '/assets/images/webp/coin-one.webp' },
    KIN:   { mint: 'kinXdEcpDQeHPEuQnqmUgtYykqKGVFq6CeVX5iAHJq6', decimals: 5, logo: '/assets/images/webp/coin-kin.webp' },
    DOBBY: { mint: 'CPcf58MNikQw2G23kTVWQevRDeFDpdxMH7KkR7Lhpump', decimals: 6, logo: '/assets/images/webp/coin-dobby.webp' },
    MYLO:  { mint: 'G37R1ppRgRiMAhk5a3YMRpcfyLNs5mgJij5j7JJ4Yshn', decimals: 6, logo: '/assets/images/webp/coin-mylo.webp' },
    DUNO:  { mint: '7F8oGQ565GYgV4XtaMVG5NP9vevcKQhsRCaHHPNpvg4e', decimals: 5, logo: '/assets/images/webp/coin-duno.webp' },
    CPT:   { mint: '2umQqRyexgfHcndkULDKStmJJ8xgDz7oBL3EfDJNmoon', decimals: 6, logo: '/assets/images/webp/coin-cpt.webp' },
    SINU:  { mint: 'DXi3Uu7TC2tzJYmnFAgDKnU3p8t6qSafPcLgGaQipump', decimals: 6, logo: '/assets/images/webp/coin-sinu.webp' },
};

const SWAP_SERVER = window.GIDDYS_SERVERS.swap;   // assets/js/site/servers.js, loaded before this file
const MIN_RAW_AMOUNT = 100000n;

// The page's own server address helper (wallet.html) when there is one, so local testing works too
const swapUrl = (path) => (typeof window.getApiUrl === 'function' ? window.getApiUrl(path) : SWAP_SERVER + path);

function getSigner() {
    if (!window.ofidWallet) throw new Error('Wallet module did not load. Please refresh the page.');
    return window.ofidWallet;
}

function walletAddress() {
    const w = window.ofidWallet;
    return w?.address || w?.saved?.address || window.connectedWallet || null;
}

// Turn a wallet's "user said no" into one error the pages can recognise
function rethrowIfCancelled(err) {
    const msg = (err?.message || '').toLowerCase();
    if (msg.includes('reject') || msg.includes('cancel') || msg.includes('declined') || err?.code === 4001) {
        throw new Error('USER_REJECTED');
    }
}

function bytesToBase64(bytes) {
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
}

const readJson = (res) => res.json().catch(() => ({}));

// ==================== ONE SWAP ====================
// rawAmount: whole number of the input token's smallest unit, as a string
async function performSwap(inputMint, outputMint, rawAmount) {
    const amount = String(rawAmount);
    if (!/^\d+$/.test(amount) || BigInt(amount) < MIN_RAW_AMOUNT) throw new Error('Amount too small, try a larger swap');
    const taker = walletAddress();
    if (!taker) throw new Error('Please connect your wallet first');

    // 1. The server builds the swap
    const params = new URLSearchParams({ inputMint, outputMint, amount, taker });
    const orderRes = await fetch(swapUrl(`/api/swap/order?${params}`));
    const order = await readJson(orderRes);
    if (!orderRes.ok || !order.transaction) throw new Error(order.error || 'No route for this swap right now');

    // 2. The wallet signs it. Nothing has been sent, so saying No here costs nothing.
    let signed;
    try {
        signed = await getSigner().signTransaction(order.transaction);
    } catch (error) {
        rethrowIfCancelled(error);
        throw error;
    }

    // 3. The server sends it, once
    let result;
    try {
        const execRes = await fetch(swapUrl('/api/swap/execute'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ signedTransaction: bytesToBase64(signed), requestId: order.requestId }),
        });
        result = await readJson(execRes);
    } catch (error) {
        throw new Error('The swap may have gone through. Please check your wallet before trying again.');
    }
    // status is Jupiter's own word, which the server passes on for every router
    if (result.status !== 'Success') throw new Error(result.error || 'The swap did not go through');
    return { success: true, txid: result.signature, router: order.router === 'okx' ? 'OKX' : 'Jupiter' };
}

window.OFID_TOKENS = OFID_TOKENS;
window.performSwap = performSwap;
