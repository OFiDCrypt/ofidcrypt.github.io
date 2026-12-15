// assets/js/webapp/swap-engine.js (replaces swapUtils.js)
// Swap engine shared by the wallet page and the wallet test page.
// Quotes come from Jupiter; every signature goes through the site's wallet module (window.ofidWallet).

// ==================== TOKENS IN THE WALLET TABLE ====================
// One list for every page. Mints and decimals as used on the site; check a new token's
// decimals before adding it, because a wrong value swaps the wrong amount.
const OFID_TOKENS = {
    SOL:   { mint: 'So11111111111111111111111111111111111111112', decimals: 9 },
    USDC:  { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', decimals: 6 },
    EXPB:  { mint: 'GsKuLQsKCEnfQxuk4icTEQjc11Av8WiqW31CxZqZpump', decimals: 6 },
    GIDDY: { mint: '8kQzvMELBQGSiFmrXqLuDSpYVLKkNoXE4bUQCC14wj3Z', decimals: 6 },
    ONE:   { mint: '9Fdne837tZp97nDZTUqxv9t8Gwp2BwRf8EF7PGAAfoNe', decimals: 6 },
    KIN:   { mint: 'kinXdEcpDQeHPEuQnqmUgtYykqKGVFq6CeVX5iAHJq6', decimals: 5 },
    DOBBY: { mint: 'CPcf58MNikQw2G23kTVWQevRDeFDpdxMH7KkR7Lhpump', decimals: 6 },
    MYLO:  { mint: 'G37R1ppRgRiMAhk5a3YMRpcfyLNs5mgJij5j7JJ4Yshn', decimals: 6 },
    DUNO:  { mint: '7F8oGQ565GYgV4XtaMVG5NP9vevcKQhsRCaHHPNpvg4e', decimals: 5 },
    CPT:   { mint: '2umQqRyexgfHcndkULDKStmJJ8xgDz7oBL3EfDJNmoon', decimals: 6 },
    SINU:  { mint: 'DXi3Uu7TC2tzJYmnFAgDKnU3p8t6qSafPcLgGaQipump', decimals: 6 },
};

// Jupiter's keyless endpoint. It is being phased out; when the Railway backend holds an
// API key, point this at the backend instead and nothing else here has to change.
const JUPITER_ORDER_URL = 'https://lite-api.jup.ag/ultra/v1/order';
const SWAP_PROXY_URL = 'https://giddy-key-swaps-production.up.railway.app/api/swap/v1';
const MIN_RAW_AMOUNT = 100000;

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

function toRaw(symbol, uiAmount) {
    const t = OFID_TOKENS[symbol];
    if (!t) throw new Error(`Unknown token ${symbol}`);
    return Math.floor(uiAmount * 10 ** t.decimals);
}

// ==================== MAIN ENTRY: swap by symbol ====================
async function swapTokens(fromSymbol, toSymbol, uiAmount) {
    const from = OFID_TOKENS[fromSymbol];
    const to = OFID_TOKENS[toSymbol];
    if (!from || !to) throw new Error(`Unknown pair ${fromSymbol} to ${toSymbol}`);
    if (fromSymbol === toSymbol) throw new Error('Pick two different tokens');
    return performUltraSwap(from.mint, to.mint, toRaw(fromSymbol, uiAmount));
}

// Ask Jupiter for a quote without signing anything (used by the test page)
async function getSwapQuote(inputMint, outputMint, rawAmount, taker = walletAddress()) {
    const params = new URLSearchParams({ inputMint, outputMint, amount: String(rawAmount) });
    if (taker) params.set('taker', taker);
    const res = await fetch(`${JUPITER_ORDER_URL}?${params}`);
    if (!res.ok) throw new Error(`Quote failed ${res.status}: ${await res.text().catch(() => '')}`);
    const quote = await res.json();
    if (quote.error) throw new Error(`Quote Error: ${JSON.stringify(quote.error)}`);
    return quote;
}

// ==================== ULTRA SWAP (Primary) ====================
// Extra arguments from older callers (provider, wallet) are ignored.
async function performUltraSwap(inputMint, outputMint, rawAmount) {
    if (rawAmount < MIN_RAW_AMOUNT) throw new Error('Amount too small, try a larger swap');
    const taker = walletAddress();
    if (!taker) throw new Error('Please connect your wallet first');

    const quote = await getSwapQuote(inputMint, outputMint, rawAmount, taker);
    if (!quote.transaction) throw new Error('No transaction in Ultra response');

    try {
        const signature = await getSigner().signAndSendTransaction(quote.transaction);
        console.log(`✅ Ultra swap sent: ${signature}`);
        return { success: true, txid: signature, router: 'Ultra' };
    } catch (error) {
        rethrowIfCancelled(error);
        console.warn('[Ultra] Send failed, trying the backend route', error.message);
        return performV1Swap(inputMint, outputMint, rawAmount);
    }
}

// ==================== V1 PROXY FALLBACK (Railway backend) ====================
async function performV1Swap(inputMint, outputMint, rawAmount) {
    const res = await fetch(SWAP_PROXY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inputMint, outputMint, rawAmount, connectedWallet: walletAddress() }),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Proxy failed');
    const tx = typeof data.swapTransaction === 'string' ? data.swapTransaction : data.swapTransaction.data;
    try {
        const signature = await getSigner().signAndSendTransaction(tx);
        return { success: true, txid: signature, version: 'v1' };
    } catch (error) {
        rethrowIfCancelled(error);
        throw error;
    }
}

window.OFID_TOKENS = OFID_TOKENS;
window.swapTokens = swapTokens;
window.getSwapQuote = getSwapQuote;
window.performUltraSwap = performUltraSwap;
window.performV1Swap = performV1Swap;
