// ================================================
// assets/js/webapp/wallet/modals.js
// The wallet page's pop-ups and small page actions: open and close a modal, the redeem form and its
// locked address, the on/off ramp, and the swap and redeem success screens. No wallet or price state here.
// ================================================
import { renderReceipt } from '../../../../liquidity/wallet/redeem.js';
import { fillReceipt } from '../../../../liquidity/wallet/receipt.js';   // the done sheet's rows, as text
import { PARTNERS, createPartnerOffer, openPartnerSheet, withdrawFor } from '../../../../liquidity/wallet/partners.js'; // Wealthsimple, and Sell for cash
import { currentCurrency } from './currency.js';
import { NETWORKS } from '../../../../liquidity/wallet/network.js';   // each network's explorer

// ====================== BASIC PAGE FUNCTIONS ======================
export function goToToken(token) {
    if (token === 'expb') window.location.href = '/bouncyball.html';
    else if (token === 'giddy') window.location.href = '/onegiddy.html';
}

export function goToShop() {
    window.location.href = '/shop.html';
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
export function openOnOffRampModal(mode = 'default') {
    console.log("✅ openOnOffRampModal called with mode:", mode);
    const modal = document.getElementById('on-off-ramp-modal');
    if (!modal) {
        console.error("❌ On-Off Ramp Modal element not found");
        return;
    }

    const titleEl = modal.querySelector('h2');
    const descEl = modal.querySelector('p');
    const mainBtn = document.getElementById('rampMain');
    const secondaryBtn = document.getElementById('rampSwap');
    const logoEl = modal.querySelector('img');   // Targets the main logo image

    // Default (Buy SOL)
    let title = "GET SOLANA";
    let description = "Solana pays transaction fees on the Solana Network. It is the entry point to our perfect loop.";
    let mainBtnText = "BUY FROM EXCHANGE";
    let secondaryBtnText = "BUY WITH USDC";
    let logoSrc = "/brands/ofidcrypt/media/solana-rnd-300.webp";

    if (mode === 'usdc-sell' || mode === 'sell-usdc') {
        title = "SELL USDC";
        description = "USDC is the worlds most renowned stablecoin by Circle. It is a payment method for purchases or store of value.";
        mainBtnText = "SELL FOR CASH";
        secondaryBtnText = "SELL FOR SOLANA";
        logoSrc = "/brands/ofidcrypt/media/usdc-rnd-300.webp";
    }

    if (titleEl) titleEl.textContent = title;
    if (descEl) descEl.textContent = description;
    if (mainBtn) setRampMain(mainBtn, mainBtnText, mode !== 'default');
    if (secondaryBtn) secondaryBtn.textContent = secondaryBtnText;
    if (logoEl) logoEl.src = logoSrc;
    // Get Solana: By bank holds Wealthsimple's offer in a fold that starts shut; Sell USDC has no By bank
    const partners = document.getElementById('rampPartners');
    if (partners) partners.replaceChildren(...(mode === 'default' ? [createPartnerOffer('wealthsimple')] : []));
    const bankRow = document.getElementById('rampBankRow');
    if (bankRow) {
        bankRow.hidden = mode !== 'default';
        document.getElementById('rampBank').style.maxHeight = '0px';
        document.getElementById('rampBankIcon').style.transform = 'rotate(0deg)';
        document.getElementById('rampBankBtn').setAttribute('aria-expanded', 'false');
    }

    modal.style.display = 'flex';
    modal.classList.remove('hidden');
    console.log("✅ On-Off Ramp Modal opened with mode:", mode);
}

// The ramp sheet's main button. Get Solana: Buy from exchange. Sell USDC: Sell for cash goes to the chosen currency's
// withdraw partner (the same one as the balance card's Withdraw), sliding this sheet shut first; a currency with none
// shows "<currency> not supported" and can't be pressed.
const RAMP_SLIDE_MS = 360; // wallet.css .panel slide
function setRampMain(btn, text, sell) {
    const key = sell ? withdrawFor(currentCurrency) : null;
    btn.disabled = sell && !key;
    if (!sell) {
        btn.textContent = text;
        btn.onclick = () => buyFromExchange();
    } else if (key) {
        btn.textContent = text;
        btn.onclick = () => { closeOnOffRampModal(); setTimeout(() => openPartnerSheet(key), RAMP_SLIDE_MS); };
    } else {
        btn.textContent = `${currentCurrency} NOT SUPPORTED`;
        btn.onclick = null;
    }
}

export function closeOnOffRampModal() {
    const modal = document.getElementById('on-off-ramp-modal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.add('hidden');
    }
}

// Buy from exchange: NDAX (partners.js), its referral link once Madden sends it, its own site until then
export function buyFromExchange() {
    const ndax = PARTNERS.ndax;
    window.open(ndax.url || ndax.site, '_blank', 'noopener');
    closeOnOffRampModal();
}

// ====================== TX SUCCESS MODAL ======================
// Giddy's own done sheet, shown once the server has confirmed the swap (Tokin, Dec 27: in place of a wallet's "Transaction
// signed"). result: swap-engine.js performSwap's answer. receipt: swap-sheet.js's facts, as text; a test swap's values read
// No money value.
export function showTxSuccess(result, receipt = {}) {
    const modal = document.getElementById('tx-success-modal');
    if (!modal) return;
    const devnet = result.network === 'devnet';
    document.getElementById('txH').textContent = devnet ? 'Practice swap done' : 'Swap done';
    const withValue = (amount, value) => (amount && value ? `${amount} (${value})` : amount);
    fillReceipt(document.getElementById('tx-details'), [
        { label: 'You sent', value: withValue(receipt.sent, receipt.sentValue) },
        { label: 'You got', value: withValue(receipt.got, receipt.gotValue) },
        { label: 'Rate', value: receipt.rate },
        { label: 'Network', value: devnet ? 'Solana test network (devnet)' : 'Solana' },
        { label: 'Route', value: result.router },
    ].filter((row) => row.value));

    const solscanLink = document.getElementById('tx-solscan-link');
    solscanLink.href = NETWORKS[devnet ? 'devnet' : 'main'].explorer(result.txid);   // a test swap is on devnet
    solscanLink.textContent = `View on Solscan: ${result.txid.slice(0, 8)}…${result.txid.slice(-6)}`;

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
