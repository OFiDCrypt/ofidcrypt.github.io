// ================================================
// assets/js/webapp/wallet/modals.js
// The wallet page's pop-ups and small page actions: open and close a modal, the redeem form and its
// locked address, the on/off ramp, and the swap and redeem success screens. No wallet or price state here.
// ================================================
import { renderReceipt } from '../../../../liquidity/wallet/redeem.js';

// ====================== BASIC PAGE FUNCTIONS ======================
export function goToToken(token) {
    if (token === 'expb') window.location.href = '/bouncyball.html';
    else if (token === 'giddy') window.location.href = '/onegiddy.html';
}

export function goToShop() {
    window.location.href = '/shop.html';
}

export function claimBonus() {
    window.location.href = "/cashlinks.html#giddy";
}

export function buyToken() {
    alert("Buy from Token / Exchange Loop Coming Soon...");
}

export function sellToken() {
    alert("Sell to Token / Exchange Loop Coming Soon...");
}

// ====================== QR / SCAN HELPER ======================
export function scanQRCode() {
    const helper = document.getElementById('scan-helper');

    if (helper) {
        helper.classList.toggle('hidden');

        // Auto-hide after 4 seconds
        setTimeout(() => {
            if (helper) helper.classList.add('hidden');
        }, 4000);
    }

    // Optional: future real QR scan would go here
    console.log("📷 Scan & Send feature — coming soon");
}

// ====================== MODAL & REDEEM FUNCTIONS ======================
export function openModal(modalId) {
    if (modalId === 'redeem') {
        document.getElementById('redeem-modal').style.display = 'flex';
        resetRedeemForm();
        populateRedeemAddress();        // Auto-populate + lock
    }
}

export function closeModal(modalId) {
    if (modalId === 'redeem') {
        document.getElementById('redeem-modal').style.display = 'none';
        resetRedeemForm();
    }
}

export function resetRedeemForm() {
    const input = document.getElementById('redeem-input');
    const msg = document.getElementById('redeem-message');
    const btn = document.getElementById('redeem-submit-btn');

    if (input) {
        input.value = '';
        input.dispatchEvent(new Event('input')); // the card on the sheet empties its plate too
    }
    if (msg) {
        msg.textContent = '';
        msg.style.color = '';
    }
    if (btn) {
        btn.classList.remove('success', 'failure');
        btn.textContent = 'Redeem';
        btn.disabled = false;
    }
}

// ====================== SMART ADDRESS MODE (Locked by default) ======================
export function populateRedeemAddress() {
    const input = document.getElementById('wallet-address');
    if (!input) return;

    const connectedAddr = window.connectedWallet || localStorage.getItem('wallet_address');

    if (connectedAddr) {
        input.value = connectedAddr;
        lockAddressField(input);
        console.log("✅ Auto-populated and LOCKED:", connectedAddr);
    } else {
        unlockAddressField(input);
    }
}

export function lockAddressField(input) {
    input.readOnly = true;
    input.classList.add('locked-address');
    updateAddressModeUI(true);
}

export function unlockAddressField(input) {
    input.readOnly = false;
    input.value = '';                    // Clear for safety
    input.classList.remove('locked-address');
    updateAddressModeUI(false);
}

export function updateAddressModeUI(isLocked) {
    const link = document.getElementById('manual-address-link');
    if (!link) return;

    // The leaning button beside the address: Edit unlocks the field for another address, Mine puts the connected wallet back
    link.textContent = isLocked ? 'Edit' : 'Mine';
    link.setAttribute('aria-label', isLocked ? 'Use a different address' : 'Use my connected wallet');
}

window.toggleAddressMode = function () {
    const input = document.getElementById('wallet-address');
    if (!input) return;

    if (input.classList.contains('locked-address')) {
        // Locked → unlock for manual
        unlockAddressField(input);
    } else {
        // Unlocked → restore connected wallet
        const connectedAddr = window.connectedWallet || localStorage.getItem('wallet_address');
        if (connectedAddr) {
            input.value = connectedAddr;
            lockAddressField(input);
        } else {
            alert("No wallet is currently connected.");
        }
    }
};

// ====================== ON-OFF RAMP MODAL (Dynamic Content + Logo) ======================
// One sheet for Get Solana (Buy SOL) and Sell USDC. A ramp provider (a plug-in such as liquidity/wallet/ramp-banxa.js,
// handed over with setRampProvider) makes the main button work; without one it keeps its placeholder.
// Modes: 'default' (buy SOL), 'usdc-sell', the two the provider opens on the way back ('sell-send', 'buy-done'),
// and 'sell-done' once a sale's USDC is sent.
let rampProvider = null;
let rampMode = 'default';
let rampSale = null;   // a sale waiting to be sent: { orderId, prepared }

export function setRampProvider(provider) {
    rampProvider = provider || null;
}

const rampSide = (mode) => (mode === 'usdc-sell' || mode === 'sell-usdc' ? 'sell' : 'buy');

function rampMessage(text) {
    const msg = document.getElementById('rampMsg');
    if (msg) msg.textContent = text || '';
}

export function openOnOffRampModal(mode = 'default') {
    const modal = document.getElementById('on-off-ramp-modal');
    if (!modal) {
        console.error("❌ On-Off Ramp Modal element not found");
        return;
    }
    const previousMode = rampMode;
    rampMode = mode;

    const titleEl = modal.querySelector('h2');
    const descEl = modal.querySelector('p');
    const mainBtn = modal.querySelector('button[onclick="buyFromExchange()"]');
    const secondaryBtn = modal.querySelector('button[onclick="buyWithUSDC()"]');
    const logoEl = modal.querySelector('img');   // Targets the main logo image
    const amountWrap = document.getElementById('rampAmountWrap');
    const amountUnit = document.getElementById('rampAmountUnit');
    const amountInput = document.getElementById('rampAmount');

    // Default (Buy SOL)
    let title = "GET SOLANA";
    let description = "Solana pays transaction fees on the Solana Network. It is the entry point to our perfect loop.";
    let mainBtnText = "BUY FROM EXCHANGE";
    let secondaryBtnText = "BUY WITH USDC";
    let logoSrc = "/assets/images/webp/solana-rnd-300.webp";
    let showSecondary = true;
    let showAmount = Boolean(rampProvider);

    if (mode === 'usdc-sell' || mode === 'sell-usdc') {
        title = "SELL USDC";
        description = "USDC is the worlds most renowned stablecoin by Circle. It is a payment method for purchases or store of value.";
        mainBtnText = "SELL FOR CASH";
        secondaryBtnText = "SELL FOR SOLANA";
        logoSrc = "/assets/images/webp/usdc-rnd-300.webp";
    } else if (mode === 'sell-send') {
        title = "FINISH YOUR SALE";
        description = `${rampProvider?.name || 'The exchange'} is waiting for your USDC. Send it from this wallet to finish the sale, and the CAD goes to your bank.`;
        mainBtnText = "SEND USDC";
        logoSrc = "/assets/images/webp/usdc-rnd-300.webp";
        showSecondary = false;
        showAmount = false;
    } else if (mode === 'buy-done') {
        title = "SOL ON ITS WAY";
        description = `${rampProvider?.name || 'The exchange'} sends your SOL to this wallet once your payment clears. It shows in your balance when it lands.`;
        mainBtnText = "DONE";
        showSecondary = false;
        showAmount = false;
    }

    if (titleEl) titleEl.textContent = title;
    if (descEl) descEl.textContent = description;
    if (mainBtn) { mainBtn.textContent = mainBtnText; mainBtn.disabled = false; }
    if (secondaryBtn) { secondaryBtn.textContent = secondaryBtnText; secondaryBtn.style.display = showSecondary ? '' : 'none'; }
    if (logoEl) logoEl.src = logoSrc;
    if (amountWrap) amountWrap.style.display = showAmount ? '' : 'none';
    if (amountUnit && rampProvider) amountUnit.textContent = `in ${rampProvider.units[rampSide(mode)]}`;
    if (amountInput && mode !== previousMode) amountInput.value = '';
    rampMessage('');

    modal.style.display = 'flex';
    modal.classList.remove('hidden');
}

export function closeOnOffRampModal() {
    const modal = document.getElementById('on-off-ramp-modal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.add('hidden');
    }
}

// The sheet's main button: start a buy or sell, send a waiting sale, or close after a buy
export async function buyFromExchange() {
    if (!rampProvider) {
        alert("Redirecting to exchange partner...");
        closeOnOffRampModal();
        return;
    }
    if (rampMode === 'buy-done' || rampMode === 'sell-done') return closeOnOffRampModal();
    const mainBtn = document.querySelector('#on-off-ramp-modal button[onclick="buyFromExchange()"]');
    if (mainBtn) mainBtn.disabled = true;
    try {
        if (rampMode === 'sell-send') return await sendWaitingSale(mainBtn);
        if (!(await rampProvider.isOpen())) return rampMessage(`Buying and selling with ${rampProvider.name} opens soon.`);
        rampMessage(`Opening ${rampProvider.name}…`);
        const amount = document.getElementById('rampAmount')?.value;
        const r = await rampProvider.start(rampSide(rampMode), amount);
        if (!r.ok) rampMessage(r.message);
    } finally {
        if (mainBtn) mainBtn.disabled = false;
    }
}

// Sell: the exchange's own order (through the server) gives the address and amount, the wallet's transfer builder builds it, the wallet signs it
async function sendWaitingSale(mainBtn) {
    if (!rampSale) return closeOnOffRampModal();
    if (!rampSale.prepared) {
        rampMessage('Getting your sale from the exchange…');
        const p = await rampProvider.prepareSale(rampSale.orderId);
        if (!p.ok) return rampMessage(p.message);
        rampSale.prepared = p;
        if (mainBtn) mainBtn.textContent = `SEND ${p.amount} USDC`;
        return rampMessage(`Check the amount, then tap Send. Your wallet asks you to approve ${p.amount} USDC to ${rampProvider.name}'s address ${p.to.slice(0, 4)}…${p.to.slice(-4)}.`);
    }
    rampMessage('Waiting for your wallet…');
    const sent = await rampProvider.sendSale(rampSale.prepared);
    if (!sent.ok) {
        rampSale.prepared = null;   // build a fresh one next tap (a new network fee window)
        if (mainBtn) mainBtn.textContent = 'SEND USDC';
        return rampMessage(sent.message);
    }
    rampSale = null;
    rampMode = 'sell-done';
    if (mainBtn) mainBtn.textContent = 'DONE';
    rampMessage(`Sent. ${rampProvider.name} pays the CAD to your bank once it sees the USDC arrive.`);
}

// On page load: when the exchange sent the person back, open the right step of the sheet
export function resumeRamp() {
    const back = rampProvider?.readReturn();
    if (!back) return;
    if (back.side === 'sell' && back.orderId) {
        rampSale = { orderId: back.orderId, prepared: null };
        openOnOffRampModal('sell-send');
    } else if (back.side === 'buy') {
        openOnOffRampModal('buy-done');
    }
}

export function buyWithUSDC() {
    alert("Opening USDC swap flow...");
    closeOnOffRampModal();
}

export function showExchangeInfo() {
    alert("An exchange is a platform where you can buy Solana with fiat or other tokens.");
}

// ====================== TX SUCCESS MODAL ======================
export function showTxSuccess(result) {
    const modal = document.getElementById('tx-success-modal');
    if (!modal) return;

    document.getElementById('tx-router').innerHTML = `
        Router: <strong>${result.router || 'OKX/DFlow'}</strong>
    `;

    const solscanLink = document.getElementById('tx-solscan-link');
    solscanLink.href = `https://solscan.io/tx/${result.txid}`;
    solscanLink.textContent = `View TX: ${result.txid.slice(0, 8)}...${result.txid.slice(-6)}`;

    modal.style.display = 'flex';
}

export function closeTxSuccessModal() {
    const modal = document.getElementById('tx-success-modal');
    if (modal) modal.style.display = 'none';
}

// ====================== SUCCESS MODAL FUNCTIONS ======================
// result: a successful redeemToWallet() result (liquidity/wallet/redeem.js)
export function showRedeemSuccessModal(result) {
    renderReceipt(document.getElementById('redeem-result-details'), result);

    const solscan = document.getElementById('redeem-solscan-link');
    solscan.href = result.solscanUrl || '#';
    solscan.hidden = !result.solscanUrl;

    const modal = document.getElementById('redeem-success-modal');
    modal.style.display = 'flex';
    modal.classList.add('show');
}

export function closeRedeemSuccessModal() {
    const modal = document.getElementById('redeem-success-modal');
    if (modal) modal.style.display = 'none';
}
