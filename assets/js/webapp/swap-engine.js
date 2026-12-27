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
// The coins live together in brands/ofidcrypt/media/, which every build carries whole (the website and the Giddy's Shop app's
// copy of it), so a token picked in a sheet always finds its picture (Dec 27, 2026: in the app only eXPB, GIDDY and CADG did).
const OFID_TOKENS = {
    SOL:   { mint: 'So11111111111111111111111111111111111111112', decimals: 9, logo: '/brands/ofidcrypt/media/sol-case.webp', logoShape: 'case' },
    USDC:  { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', decimals: 6, logo: '/brands/ofidcrypt/media/usdc-case.webp', logoShape: 'case' },
    EXPB:  { mint: 'GsKuLQsKCEnfQxuk4icTEQjc11Av8WiqW31CxZqZpump', decimals: 6, logo: '/brands/ofidcrypt/media/token-expb.webp' },
    GIDDY: { mint: '8kQzvMELBQGSiFmrXqLuDSpYVLKkNoXE4bUQCC14wj3Z', decimals: 6, logo: '/brands/ofidcrypt/media/token-giddy.webp' },
    CADG:  { mint: 'CADGKVBTfVqcTaTAFko4P6Vd5ZMMr7tXYs5Sn1GyLoyu', decimals: 6, logo: '/brands/ofidcrypt/media/token-cadg.webp' }, // decimals from cadg.json
    ONE:   { mint: '9Fdne837tZp97nDZTUqxv9t8Gwp2BwRf8EF7PGAAfoNe', decimals: 6, logo: '/brands/ofidcrypt/media/coin-one.webp' },
    KIN:   { mint: 'kinXdEcpDQeHPEuQnqmUgtYykqKGVFq6CeVX5iAHJq6', decimals: 5, logo: '/brands/ofidcrypt/media/coin-kin.webp' },
    DOBBY: { mint: 'CPcf58MNikQw2G23kTVWQevRDeFDpdxMH7KkR7Lhpump', decimals: 6, logo: '/brands/ofidcrypt/media/coin-dobby.webp' },
    MYLO:  { mint: 'G37R1ppRgRiMAhk5a3YMRpcfyLNs5mgJij5j7JJ4Yshn', decimals: 6, logo: '/brands/ofidcrypt/media/coin-mylo.webp' },
    DUNO:  { mint: '7F8oGQ565GYgV4XtaMVG5NP9vevcKQhsRCaHHPNpvg4e', decimals: 5, logo: '/brands/ofidcrypt/media/coin-duno.webp' },
    CPT:   { mint: '2umQqRyexgfHcndkULDKStmJJ8xgDz7oBL3EfDJNmoon', decimals: 6, logo: '/brands/ofidcrypt/media/coin-cpt.webp' },
    SINU:  { mint: 'DXi3Uu7TC2tzJYmnFAgDKnU3p8t6qSafPcLgGaQipump', decimals: 6, logo: '/brands/ofidcrypt/media/coin-sinu.webp' },
    // Kinnected token library (Madden's list, Dec 27, 2026). Mints, decimals and programs checked on Solscan the same day,
    // except ME's decimals, which Solscan didn't show (6 as listed). CASH is a Token-2022 mint: the send sheet reads each
    // mint's program on-chain (send-transfer.js), and swaps go by mint through the server, so it needs nothing extra.
    // The coins are the pictures from the list, loaded from their own hosts and faded in where they show.
    RENDER:  { mint: 'rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof', decimals: 8, logo: 'https://assets.coingecko.com/coins/images/11636/standard/rndr.png?1696511529' },
    W:       { mint: '85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ', decimals: 6, logo: 'https://assets.coingecko.com/coins/images/35087/standard/W_Token_%283%29.png' },
    GRASS:   { mint: 'Grass7B4RdKfBCjTKgSqnXkqjwiGvQyFbuSCUJr3XXjs', decimals: 9, logo: 'https://static.grassfoundation.io/grass-logo.png' },
    JITOSOL: { mint: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn', decimals: 9, logo: 'https://storage.googleapis.com/token-metadata/JitoSOL-256.png' },
    SANC:    { mint: 'CLoUDKc4Ane7HeQcPpE3YHnznRxhMimJ4MyaUqyHFzAu', decimals: 9, logo: 'https://wsrv.nl/?url=https://arweave.net/N7vCgQdgQ-fab28zEB4m8QRLMwI91_KcXI-Gtr151gg&output=png' },
    '2Z':    { mint: 'J6pQQ3FAcJQeWPPGppWRb4nM8jU3wLyYbRrLh7feMfvd', decimals: 8, logo: 'https://assets.coingecko.com/coins/images/68339/standard/Coingecko_-_PFP.png' },
    BP:      { mint: 'BPxxfRCXkUVhig4HS1Lh7kZqV6SPJhzfEk4x6fVBjPCy', decimals: 9, logo: 'https://trek-labs.github.io/heart-metadata/bp/bp.png' },
    ME:      { mint: 'MEFNBXixkEbait3xn9bkm8WsJzXtVsaJEn4c8Sam21u', decimals: 6, logo: 'https://arweave.net/hhifTzaEDnPKnYNi4aAhkZTUkNLoK6d3nMiQPAjByn4' },
    IO:      { mint: 'BZLbGTNCSFfoth2GYDtwr7e4imWzpR5jqcUuGEwr646K', decimals: 8, logo: 'https://gateway.pinata.cloud/ipfs/bafkreicnqsbhpzxiasdm5esr7fqi3vcjvcbfefo4sq4y3ff747rfqf7w7i' },
    ZEC:     { mint: 'A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS', decimals: 8, logo: 'https://wsrv.nl/?url=https://arweave.net/QSYqnmB7NYlB7n1R6rz935Y07dlRK0tIuKe2mof5Sho&output=png' },
    WETH:    { mint: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs', decimals: 8, logo: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs/logo.png' },
    WBTC:    { mint: '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh', decimals: 8, logo: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh/logo.png' },
    CBLTC:   { mint: 'cbLTC4T5NpzSUtQ7ekgEMZGaUPVJY1ko6BUikqa4gGf', decimals: 8, logo: 'https://gateway.pinata.cloud/ipfs/QmSVXVXWv8Z3gGZg5LcF4gdQWjKeBRxiyrsEJyKkcEUanx' },
    TIP:     { mint: '2kP8KmZYUSKgd92L2r7CJNcmDhMbF91qRdbU2vUk7mm3', decimals: 9, logo: 'https://arweave.net/pY9W1rbILYlC9NxSdE2N0hqW-1lah_dhjJjhI81aVp4' },
    CASH:    { mint: 'CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH', decimals: 6, logo: 'https://token-metadata.bridge.xyz/images/cash.png', program: 'token-2022' },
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

    // Demo mode (liquidity/wallet/network.js): the server's test swap on devnet. The wallet sends the payment in itself, on devnet,
    // and the server sends the other test token back (giddy-key-swaps testSwap/)
    if (order.network === 'devnet') return performTestSwap(order);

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

// A test swap on devnet: the wallet sends its payment in (it can say No first), then the server pays the other token back once
async function performTestSwap(order) {
    let signature;
    try {
        signature = await getSigner().signAndSendTransaction(order.transaction, { chain: 'solana:devnet' });
    } catch (error) {
        rethrowIfCancelled(error);
        throw error;
    }
    let result;
    try {
        const execRes = await fetch(swapUrl('/api/swap/execute'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ signature, requestId: order.requestId }),
        });
        result = await readJson(execRes);
    } catch (error) {
        throw new Error('The test swap may have gone through. Please check your wallet before trying again.');
    }
    if (result.status !== 'Success') throw new Error(result.error || 'The test swap did not go through');
    return { success: true, txid: result.signature, router: 'Test swap (devnet)', network: 'devnet' };
}

window.OFID_TOKENS = OFID_TOKENS;
window.performSwap = performSwap;
