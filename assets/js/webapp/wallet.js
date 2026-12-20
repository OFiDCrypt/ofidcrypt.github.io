// ================================================
// assets/js/webapp/wallet.js
// Wallet page and shop wallet UI. All wallet work goes through the wallet module
// (assets/js/wallet/ofid-wallet.js); this file never talks to a wallet app directly.
// ================================================

import { ofidWallet } from '../wallet/ofid-wallet.js';

// Global Variables
let connectedWallet = null;
window.connectedWallet = null;
let connectionMethod = null;
let latestPrices = {};
let currentLockBaseQuantity = 0;

// ====================== UI HELPERS ======================
function setWalletState(isConnected, publicKey = null, method = null) {
    // 1. Update Global State
    connectedWallet = isConnected && publicKey ? publicKey : null;
    window.connectedWallet = connectedWallet;
    connectionMethod = isConnected ? (method || connectionMethod || 'injected') : null;
    window.connectionMethod = connectionMethod;

    // 2. Persist to LocalStorage (single source of truth for cross-page state)
    if (isConnected && connectedWallet) {
        localStorage.setItem('wallet_address', connectedWallet);
        localStorage.setItem('connection_method', connectionMethod);
        window.connectionMethod = connectionMethod;
    } else {
        localStorage.removeItem('wallet_address');
        localStorage.removeItem('connection_method');
        window.connectionMethod = null;
    }

    // 3. UI Elements
    const navText = document.getElementById('walletBtnText');
    const navBtn = document.getElementById('addWalletBtn');
    const chevron = document.getElementById('chevron');
    const statusBar = document.getElementById('connectedStatus');
    const addrEl = document.getElementById('connectedAddress');
    const connectOpt = document.getElementById('connectOption');
    const createContainer = document.getElementById('createSignInContainer');
    const disconnectOpt = document.getElementById('disconnectOption');

    // New Get Started Container
    const getStartedContainer = document.getElementById('getStartedContainer');

    // Shop UI elements
    const shopDot = document.getElementById('status-dot');
    const shopText = document.getElementById('status-text');
    const actionsContainer = document.getElementById('status-actions');
    const connectBtn = document.getElementById('connect-btn');

    if (isConnected && connectedWallet) {
        // Connected UI
        const short = `${connectedWallet.slice(0, 6)}...${connectedWallet.slice(-4)}`;

        if (navText) navText.innerText = "CONNECTED";
        if (navBtn) navBtn.classList.add('!bg-emerald-600', '!hover:bg-emerald-700');
        if (chevron) chevron.style.display = 'none';
        if (statusBar) statusBar.classList.remove('hidden');
        if (addrEl) addrEl.innerText = short;

        if (connectOpt) connectOpt.classList.add('hidden');
        if (createContainer) createContainer.classList.add('hidden');
        if (disconnectOpt) disconnectOpt.classList.remove('hidden');

        // Hide "Get Started" button when connected
        if (getStartedContainer) getStartedContainer.classList.add('hidden');

        // Shop Status
        if (shopDot) shopDot.style.backgroundColor = "#10b981";
        if (shopText) shopText.innerText = "Connected";

        // Shop Button Toggle to Disconnect
        if (connectBtn) {
            connectBtn.innerText = "Disconnect";
            connectBtn.onclick = disconnectWallet;
            connectBtn.style.borderColor = "#ef4444";
            connectBtn.style.color = "#ef4444";
        }

        if (actionsContainer) actionsContainer.innerHTML = '';
        if (typeof updateWalletBalances === 'function') updateWalletBalances();

    } else {
        // Disconnected UI
        if (navText) navText.innerText = "ADD WALLET";
        if (navBtn) navBtn.classList.remove('!bg-emerald-600', '!hover:bg-emerald-700');
        if (chevron) chevron.style.display = 'inline-block';
        if (statusBar) statusBar.classList.add('hidden');
        if (connectOpt) connectOpt.classList.remove('hidden');
        if (createContainer) createContainer.classList.remove('hidden');

        // Show "Get Started" button when disconnected
        if (getStartedContainer) getStartedContainer.classList.remove('hidden');

        if (disconnectOpt) disconnectOpt.classList.add('hidden');

        // Shop Status
        if (shopDot) shopDot.style.backgroundColor = "#71717a";
        if (shopText) shopText.innerText = "Wallet Disconnected";

        // Shop Button Toggle to Connect
        if (connectBtn) {
            connectBtn.innerText = "Connect";
            connectBtn.onclick = connectWallet;
            connectBtn.style.borderColor = "#8b5cf6";
            connectBtn.style.color = "#8b5cf6";
        }

        if (actionsContainer) actionsContainer.innerHTML = '';
        if (typeof clearBalancesOnDisconnect === 'function') clearBalancesOnDisconnect();
    }
}

function dismissClaimBubble() {
    const bubble = document.getElementById('mobileClaimBubble');
    if (bubble) bubble.style.setProperty('display', 'none', 'important');
    localStorage.setItem('claimBubbleDismissed', 'true');
}

function toggleCommunityTokens() {
    const content = document.getElementById('community-content');
    const icon = document.getElementById('expand-icon');
    if (content.style.maxHeight && content.style.maxHeight !== '0px') {
        content.style.maxHeight = '0px';
        icon.style.transform = 'rotate(0deg)';
    } else {
        content.style.maxHeight = (content.scrollHeight + 32) + 'px';
        icon.style.transform = 'rotate(180deg)';
    }
}

function toggleWorldwideCurrencies() {
    const content = document.getElementById('worldwide-content');
    const icon = document.getElementById('worldwide-expand-icon');
    if (content.style.maxHeight && content.style.maxHeight !== '0px') {
        content.style.maxHeight = '0px';
        icon.style.transform = 'rotate(0deg)';
    } else {
        content.style.maxHeight = (content.scrollHeight + 32) + 'px';
        icon.style.transform = 'rotate(180deg)';
    }
}

// ====================== WALLET MODULE WIRING ======================
// Keep the page in step with the wallet module (connect, disconnect, account switch)
ofidWallet.on('change', ({ address, walletName }) => {
    if (address) setWalletState(true, address, walletName);
    else if (connectedWallet) setWalletState(false);
});

// Re-draw the wallet list if the chooser is open when a wallet appears
ofidWallet.on('wallets', () => {
    const modal = document.getElementById('create-signin-modal');
    if (modal && modal.style.display === 'flex') renderWalletChoices();
});

// Clear data left by the old Phantom Connect sign-in (Google/Apple), which no longer works
function clearOldPhantomConnectData() {
    localStorage.removeItem('giddy_embedded_session');
    const oldMethod = localStorage.getItem('connection_method');
    if (oldMethod === 'google' || oldMethod === 'apple') {
        localStorage.removeItem('wallet_address');
        localStorage.removeItem('connection_method');
    }
    Object.keys(localStorage).forEach((key) => {
        if (key.toLowerCase().includes('phantom')) localStorage.removeItem(key);
    });
}

// On load: show the saved address straight away, then reconnect quietly (no popup)
window.addEventListener('load', async () => {
    clearOldPhantomConnectData();

    const saved = ofidWallet.saved;
    const savedAddr = saved?.address || localStorage.getItem('wallet_address');
    if (savedAddr) setWalletState(true, savedAddr, saved?.walletName || 'saved');
    else setWalletState(false);

    const addr = await ofidWallet.restore();
    if (!addr && savedAddr) console.log('[wallet] Saved wallet will reconnect on the next tap');
});

// ====================== CURRENCY SYSTEM (CAD + USD + MXN + NGN) ======================
let lastTotalValue = 0;
let currentCurrency = 'CAD';

let usdToCadRate = 1.35;
let usdToMxnRate = 18.50;
let usdToNgnRate = 1600;

async function fetchExchangeRates() {
    try {
        const res = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
        const data = await res.json();

        usdToCadRate = data.rates.CAD || 1.35;
        usdToMxnRate = data.rates.MXN || 18.50;
        usdToNgnRate = data.rates.NGN || 1600;

        console.log(`✅ Exchange rates loaded → CAD:${usdToCadRate} | MXN:${usdToMxnRate} | NGN:${usdToNgnRate}`);
    } catch (e) {
        console.warn("Exchange rate API failed, using fallback rates");
    }
}

function getConversionRate(currency) {
    switch (currency) {
        case 'CAD': return usdToCadRate;
        case 'MXN': return usdToMxnRate;
        case 'NGN': return usdToNgnRate;
        default: return 1;
    }
}

function getCurrencySymbol(currency) {
    switch (currency) {
        case 'USD':
        case 'CAD':
        case 'MXN': return '$';
        case 'NGN': return '₦';
        default: return '$';
    }
}

function changeCurrency(newCurrency) {
    currentCurrency = newCurrency;

    updateAllPriceDisplays();
    updateCommunityCurrencyLabels();
    updateCardValuePlaceholders();

    const currencySpan = document.getElementById('totalCurrency');
    if (currencySpan) currencySpan.textContent = newCurrency;

    if (connectedWallet) {
        updateWalletBalances();
    }
}

function updateCardValuePlaceholders() {
    const symbolChar = getCurrencySymbol(currentCurrency);

    ['EXPB', 'GIDDY'].forEach(sym => {
        const el = document.getElementById(`value-${sym}`);
        if (el) el.innerHTML = `${symbolChar}0.00`;
    });

    const communitySymbols = ['SOL', 'USDC', 'ONE', 'KIN', 'DOBBY', 'MYLO', 'DUNO', 'CPT', 'SINU'];
    communitySymbols.forEach(sym => {
        const el = document.getElementById(`value-${sym}`);
        if (el) {
            el.innerHTML = `${symbolChar}0.00 <span class="text-base">${currentCurrency}</span>`;
        }
    });
}

function updateCommunityCurrencyLabels() {
    const symbols = ['ONE', 'KIN', 'DOBBY', 'MYLO', 'DUNO', 'CPT', 'SINU'];
    symbols.forEach(sym => {
        const el = document.getElementById(`price-currency-${sym}`);
        if (el) el.textContent = currentCurrency;
    });
}

// ====================== UPDATE PRICE DISPLAYS ======================
function updateAllPriceDisplays() {
    const symbols = ['SOL', 'USDC', 'EXPB', 'GIDDY', 'ONE', 'KIN', 'DOBBY', 'MYLO', 'DUNO', 'CPT', 'SINU'];

    symbols.forEach(symbol => {
        const priceEl = document.getElementById(`price-${symbol}`);
        if (!priceEl) return;

        const usdPrice = latestPrices[symbol];
        if (!usdPrice) {
            priceEl.innerText = "No Pool";
            return;
        }

        const rate = getConversionRate(currentCurrency);
        const displayPrice = usdPrice * rate;
        const symbolChar = getCurrencySymbol(currentCurrency);

        let priceStr = (symbol === 'ONE' || symbol === 'GIDDY' || symbol === 'SOL')
            ? displayPrice.toFixed(2)
            : displayPrice.toFixed(6);

        if (symbol === 'EXPB' || symbol === 'GIDDY') {
            priceEl.innerHTML = `
                <span class="block">${symbolChar}${priceStr}</span>
                <span class="text-sm text-zinc-500 font-medium tracking-widest">${currentCurrency}</span>
            `;
        } else {
            priceEl.innerText = `${symbolChar}${priceStr}`;
        }
    });
}

// ====================== BASIC PAGE FUNCTIONS ======================
function goToToken(token) {
    if (token === 'expb') window.location.href = '/bouncyball.html';
    else if (token === 'giddy') window.location.href = '/onegiddy.html';
}

function goToShop() {
    window.location.href = '/shop.html';
}

function claimBonus() {
    window.location.href = "/cashlinks.html#giddy";
}

function buyToken() {
    alert("Buy from Token / Exchange Loop Coming Soon...");
}

function sellToken() {
    alert("Sell to Token / Exchange Loop Coming Soon...");
}

// ====================== QR / SCAN HELPER ======================
function scanQRCode() {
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
function openModal(modalId) {
    if (modalId === 'redeem') {
        document.getElementById('redeem-modal').style.display = 'flex';
        resetRedeemForm();
        populateRedeemAddress();        // Auto-populate + lock
    }
}

function closeModal(modalId) {
    if (modalId === 'redeem') {
        document.getElementById('redeem-modal').style.display = 'none';
        resetRedeemForm();
    }
}

function resetRedeemForm() {
    const input = document.getElementById('redeem-input');
    const msg = document.getElementById('redeem-message');
    const btn = document.getElementById('redeem-submit-btn');

    if (input) input.value = '';
    if (msg) {
        msg.textContent = '';
        msg.style.color = '';
    }
    if (btn) {
        btn.classList.remove('success', 'failure');
        btn.textContent = 'REDEEM';
        btn.disabled = false;
    }
}

// ====================== SMART ADDRESS MODE (Locked by default) ======================
function populateRedeemAddress() {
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

function lockAddressField(input) {
    input.readOnly = true;
    input.classList.add('locked-address');
    updateAddressModeUI(true);
}

function unlockAddressField(input) {
    input.readOnly = false;
    input.value = '';                    // Clear for safety
    input.classList.remove('locked-address');
    updateAddressModeUI(false);
}

function updateAddressModeUI(isLocked) {
    const link = document.getElementById('manual-address-link');
    if (!link) return;

    if (isLocked) {
        link.innerHTML = `✏️ <span>Use different address</span>`;
    } else {
        link.innerHTML = `➕ <span>Use connected wallet</span>`;
    }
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

// ====================== CENTRALIZED WALLET STATE + CLEAR LOGIC ======================
function clearBalancesOnDisconnect() {
    const allTokens = ['SOL', 'USDC', 'EXPB', 'GIDDY', 'ONE', 'KIN', 'DOBBY', 'MYLO', 'DUNO', 'CPT', 'SINU'];
    const symbolChar = getCurrencySymbol(currentCurrency);

    allTokens.forEach(sym => {
        const qtyEl = document.getElementById(`qty-${sym}`);
        const valueEl = document.getElementById(`value-${sym}`);

        if (qtyEl) qtyEl.textContent = '—';
        if (valueEl) valueEl.innerHTML = `${symbolChar}0.00`;
    });

    // Clear the message and variance
    const totalValueEl = document.getElementById('totalValue');
    const varianceEl = document.getElementById('variance'); // Assuming your variance element has this ID

    if (totalValueEl) totalValueEl.innerHTML = "";
    if (varianceEl) varianceEl.textContent = "";

    // Optional: Hide the total value container to remove extra whitespace
    const totalContainer = document.getElementById('totalValueContainer');
    if (totalContainer) totalContainer.classList.add('hidden');
}

function showAddWalletPrompt() {
    // This function is now effectively a placeholder or can be used 
    // to handle any additional "Connect" call-to-actions if needed.
    const totalContainer = document.getElementById('totalValueContainer');
    if (totalContainer) totalContainer.classList.add('hidden');
}

// ====================== HELPER: Device Detection ======================
function isMobileDevice() {
    return /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

// ====================== UNIVERSAL WALLET TOGGLE ======================
window.toggleWalletDropdown = function () {
    const dropdown = document.getElementById('walletDropdown');
    const chevron = document.getElementById('chevron');

    // 1. Toggle visibility
    if (dropdown) {
        dropdown.classList.toggle('hidden');
    }

    // 2. Rotate chevron (only exists on upper button)
    if (chevron) {
        chevron.classList.toggle('rotate-180');
    }

    // 3. Close other UI components
    if (typeof closeValueLockModal === 'function') closeValueLockModal();
    if (typeof closeGiddySwapModal === 'function') closeGiddySwapModal();
};

// ====================== BIND BOTH BUTTONS ======================
document.addEventListener('DOMContentLoaded', () => {
    const addBtn = document.getElementById('addWalletBtn');
    const getStartedBtn = document.getElementById('getStartedBtn');

    if (addBtn) {
        addBtn.onclick = null;
        addBtn.removeEventListener('click', window.toggleWalletDropdown);
        addBtn.addEventListener('click', window.toggleWalletDropdown);
    }

    if (getStartedBtn) {
        getStartedBtn.onclick = null;
        getStartedBtn.removeEventListener('click', window.toggleWalletDropdown);
        getStartedBtn.addEventListener('click', window.toggleWalletDropdown);

        // Ensure state is checked immediately
        if (window.connectedWallet) {
            getStartedBtn.parentElement.classList.add('hidden');
        }
    }

    console.log("Wallet buttons bound and visibility synced.");
});

// ====================== CONNECT / GET A WALLET MODAL ======================
// Uses the modal that used to hold Google/Apple sign-in. Lists wallets found in this
// browser, links to get a wallet, and on a phone offers to open this page in a wallet app.

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const choiceBtnClass = 'w-full flex items-center justify-center gap-3 px-6 py-4 mb-3 text-white font-semibold rounded-2xl transition-all text-lg';

function renderWalletChoices() {
    const list = document.getElementById('wallet-choice-list');
    const getList = document.getElementById('get-wallet-list');
    const wallets = ofidWallet.listWallets();

    if (list) {
        list.innerHTML = '';
        wallets.forEach((w) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `${choiceBtnClass} bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700`;
            const icon = w.icon && w.icon.startsWith('data:image/') ? `<img src="${w.icon}" alt="" class="w-7 h-7 rounded-lg">` : '<i class="fas fa-wallet text-xl"></i>';
            btn.innerHTML = `${icon}<span>${escapeHtml(w.name)}</span>`;
            btn.onclick = () => connectWallet(w.name);
            list.appendChild(btn);
        });
        if (!wallets.length) {
            list.innerHTML = '<p class="text-zinc-400 text-sm mb-4">No wallet app found in this browser.</p>';
            if (isMobileDevice()) {
                ofidWallet.openInAppLinks().forEach((a) => {
                    const link = document.createElement('a');
                    link.href = a.url;
                    link.className = `${choiceBtnClass} bg-gradient-to-r from-purple-600 to-pink-600`;
                    link.textContent = `Open this page in ${a.name}`;
                    list.appendChild(link);
                });
            }
        }
    }

    if (getList) {
        getList.innerHTML = '';
        ofidWallet.getAWalletLinks().forEach((w) => {
            const link = document.createElement('a');
            link.href = w.url;
            link.target = '_blank';
            link.rel = 'noopener';
            link.className = `${choiceBtnClass} bg-gradient-to-r from-zinc-700 to-zinc-800 hover:from-zinc-800 hover:to-zinc-900`;
            link.innerHTML = `<span>${escapeHtml(w.name)}</span><span class="text-xs text-zinc-300">${escapeHtml(w.note)}</span>`;
            getList.appendChild(link);
        });
    }
}

function openCreateSignInModal() {
    const dropdown = document.getElementById('walletDropdown');
    if (dropdown) dropdown.classList.add('hidden');

    const modal = document.getElementById('create-signin-modal');
    if (!modal) return false;
    renderWalletChoices();
    modal.style.display = 'flex';
    return true;
}

function closeCreateSignInModal() {
    const modal = document.getElementById('create-signin-modal');
    if (modal) modal.style.display = 'none';
}

// ====================== CLICK OUTSIDE HANDLER ======================

document.addEventListener('click', (e) => {
    const addBtn = document.getElementById('addWalletBtn');
    const getStartedBtn = document.getElementById('getStartedBtn');
    const walletDropdown = document.getElementById('walletDropdown');

    // Logic: Close only if the click is NOT on the AddBtn, NOT on the GetStartedBtn, AND NOT inside the dropdown
    const clickedOnAddBtn = addBtn && addBtn.contains(e.target);
    const clickedOnGetStartedBtn = getStartedBtn && getStartedBtn.contains(e.target);
    const clickedInsideDropdown = walletDropdown && walletDropdown.contains(e.target);

    if (walletDropdown && !walletDropdown.classList.contains('hidden')) {
        if (!clickedOnAddBtn && !clickedOnGetStartedBtn && !clickedInsideDropdown) {
            walletDropdown.classList.add('hidden');
            const mainChevron = document.getElementById('chevron');
            if (mainChevron) mainChevron.classList.remove('rotate-180');
        }
    }
});

// ====================== SHARE WALLET ADDRESS ======================
function initShareWalletButton() {
    const shareBtn = document.getElementById('shareWalletBtn');
    if (!shareBtn) return;

    shareBtn.addEventListener('click', async () => {
        const address = localStorage.getItem('wallet_address') || window.connectedWallet;
        if (!address) {
            alert("No wallet address found.");
            return;
        }

        const shareText = `My Giddy Key Wallet Address:\n${address}`;

        // Try native share first
        if (navigator.share) {
            try {
                await navigator.share({
                    title: 'My Giddy Key Wallet',
                    text: shareText
                });
                return;
            } catch (err) {
                console.log("Native share cancelled → clipboard fallback");
            }
        }

        // Silent clipboard fallback (checkmark only)
        try {
            await navigator.clipboard.writeText(address);

            const originalHTML = shareBtn.innerHTML;
            shareBtn.innerHTML = `<i class="fas fa-check text-sm text-emerald-400"></i>`;

            setTimeout(() => {
                shareBtn.innerHTML = originalHTML;
            }, 1600);

            console.log("✅ Address copied to clipboard");
        } catch (err) {
            console.error("Clipboard failed:", err);
            // No alert, completely silent
        }
    });
}

// ====================== STATE PROTECTION ======================
let lastFetchWallet = null;

// ====================== CONNECT BUTTON ======================
// With a name: connect that wallet. Without: connect the only wallet found, or open the chooser.
async function connectWallet(walletName) {
    const dropdown = document.getElementById('walletDropdown');
    if (dropdown) dropdown.classList.add('hidden');

    // The same button disconnects when a wallet is live
    if (!walletName && ofidWallet.address) return disconnectWallet();

    if (window.__isConnecting) return;

    const wallets = ofidWallet.listWallets();
    if (!walletName) {
        if (wallets.length === 1) walletName = wallets[0].name;
        else if (openCreateSignInModal()) return;
        else if (wallets.length) walletName = wallets[0].name; // pages without the chooser (shop)
        else { window.location.href = '/wallet.html'; return; }
    }

    window.__isConnecting = true;
    try {
        closeCreateSignInModal();
        await ofidWallet.connect(walletName);
    } catch (err) {
        console.error('Connect failed:', err);
        const msg = (err?.message || '').toLowerCase();
        if (!msg.includes('reject') && !msg.includes('cancel')) alert(`Could not connect ${walletName}. Please open your wallet app and try again.`);
        showAddWalletPrompt();
    } finally {
        setTimeout(() => { window.__isConnecting = false; }, 500);
    }
}

// ====================== DISCONNECT WALLET ======================
function disconnectWallet() {
    const dropdown = document.getElementById('walletDropdown');
    if (dropdown) dropdown.classList.add('hidden');

    clearBalancesOnDisconnect();
    lastFetchWallet = null;

    const addrEl = document.getElementById('connectedAddress');
    if (addrEl) addrEl.innerText = '';

    ofidWallet.disconnect();
    setWalletState(false);
}

// ====================== GLOBAL STATE LOCKS ======================
let isUpdating = false;

function updateStatus(text, colorClass = "text-purple-400") {
    const el = document.getElementById('totalValue');
    if (!el) return;
    // Only update if we aren't already showing a balance (starts with currency symbol)
    const isShowingBalance = /[\$\€\£]/.test(el.textContent);
    if (!isShowingBalance) {
        el.innerHTML = `<span class="${colorClass}">${text}</span>`;
    }
}

// ====================== PRICE FETCH ======================
const TARGET_SYMBOLS = ['SOL', 'USDC', 'EXPB', 'GIDDY', 'ONE', 'KIN', 'DOBBY', 'MYLO', 'DUNO', 'CPT', 'SINU'];

async function fetchTokenPrices() {
    console.log("📊 [PriceFetch] Starting fetch...");
    try {
        const response = await fetch(getApiUrl('/api/prices'));
        if (!response.ok) throw new Error("Price server error");
        const dataMatrix = await response.json();

        console.log("✅ [PriceFetch] Data received, updating cache...");

        TARGET_SYMBOLS.forEach(symbol => {
            if (dataMatrix[symbol]?.price != null) {
                latestPrices[symbol] = dataMatrix[symbol].price;
            }
        });

        updateAllPriceDisplays();
        updateCommunityCurrencyLabels();

        // Ensure price updates are applied to the UI before we calculate wallet balances
        if (connectedWallet) {
            console.log("💰 [PriceFetch] Prices updated, triggering silent balance refresh...");
            await updateWalletBalances(true);
        } else {
            console.log("ℹ️ [PriceFetch] No wallet connected, skipping balance refresh.");
        }
    } catch (error) {
        console.error("❌ [PriceFetch] Failed:", error);
    }
}

// ====================== BALANCES ======================
async function updateWalletBalances(isSilent = false) {
    // FIX: If isSilent is true, we allow it to bypass the 'isUpdating' lock 
    // to ensure the price-refresh data is applied.
    if (!connectedWallet) return;
    if (isUpdating && !isSilent) {
        console.warn("⚠️ [Balances] Update skipped: already in progress.");
        return;
    }

    const totalValueEl = document.getElementById('totalValue');
    if (!totalValueEl) return;

    // Show "Calculating" only if no balance is currently displayed and it's not a silent poll
    if (!isSilent && !/[\$\€\£]/.test(totalValueEl.textContent)) {
        totalValueEl.innerHTML = `<span class="text-purple-400">Calculating...</span>`;
    }

    isUpdating = true;
    const fetchId = connectedWallet;
    lastFetchWallet = fetchId;

    try {
        console.log(`🔄 [Balances] Fetching balances for: ${connectedWallet}`);
        const response = await fetch(getApiUrl(`/api/balances/${connectedWallet}`));
        const balances = await response.json();

        if (lastFetchWallet !== fetchId) {
            console.warn("⚠️ [Balances] Wallet switched during fetch, discarding result.");
            return;
        }

        let totalValueUSD = 0;
        TARGET_SYMBOLS.forEach(sym => {
            const qtyEl = document.getElementById(`qty-${sym}`);
            const valueEl = document.getElementById(`value-${sym}`);
            const rawQty = parseFloat(String(balances[sym] || 0).replace(/,/g, ''));
            const usdValue = rawQty * (latestPrices[sym] || 0);

            if (qtyEl) {
                const communityTokens = ['ONE', 'KIN', 'DOBBY', 'MYLO', 'DUNO', 'CPT', 'SINU'];
                qtyEl.textContent = (communityTokens.includes(sym) && rawQty >= 1000) ? formatLargeNumber(rawQty) : (rawQty > 0 ? rawQty.toLocaleString() : "0");
            }
            if (valueEl) valueEl.innerHTML = `${getCurrencySymbol(currentCurrency)}${(usdValue * getConversionRate(currentCurrency)).toFixed(2)}`;
            totalValueUSD += usdValue;
        });

        if (totalValueEl) {
            totalValueEl.textContent = `${getCurrencySymbol(currentCurrency)}${(totalValueUSD * getConversionRate(currentCurrency)).toFixed(2)}`;
        }
        console.log("✅ [Balances] Update successful.");
    } catch (e) {
        console.error("❌ [Balances] Failed:", e);
        if (!isSilent) updateStatus("Failed to load balances", "text-amber-400");
    } finally {
        isUpdating = false;
    }
}

// ====================== VALUE LOCK MODAL FUNCTIONS ======================
let currentLockBaseQty = 0;
let currentLockBaseValueUSD = 0;
let currentLockToken = '';

function openValueLockModal(mode = 'expb') {
    const modal = document.getElementById('value-lock-modal');
    if (!modal) return;
    modal.style.display = 'flex';

    const lockSection = document.getElementById('lock-section');
    const switchSection = document.getElementById('switch-section');
    const rightLabel = document.getElementById('right-panel-label');
    const topHeading = document.getElementById('modal-top-heading');
    const rightImage = document.getElementById('right-panel-image');

    document.querySelectorAll('.lock-percent-btn, .switch-percent-btn').forEach(btn => btn.classList.remove('active'));
    lockSection.classList.remove('dimmed');
    switchSection.classList.remove('dimmed');

    if (mode === 'expb' || mode === 'dynamic') {
        currentLockToken = 'expb';
        lockSection.classList.remove('dimmed');
        switchSection.classList.add('dimmed');

        document.getElementById('lock-heading').textContent = "Lock Value";
        rightLabel.innerHTML = "LOCK QUANTITY";

        if (topHeading) topHeading.innerHTML = `Swap Bouncy Ball <span class="text-purple-400">⟶</span> GIDDY`;

        // Dynamic image for Bouncy Ball (lock)
        if (rightImage) rightImage.src = "assets/images/webp/duality-lock.webp";

        currentLockBaseQty = parseFloat(document.getElementById('qty-EXPB')?.textContent?.replace(/[^0-9.]/g, '') || '0');
        currentLockBaseValueUSD = parseFloat(document.getElementById('value-EXPB')?.textContent?.replace(/[^0-9.]/g, '') || '0')
            / getConversionRate(currentCurrency);

    } else if (mode === 'giddy') {
        currentLockToken = 'giddy';
        lockSection.classList.add('dimmed');
        switchSection.classList.remove('dimmed');

        document.getElementById('switch-heading').textContent = "Unlock Value";
        rightLabel.innerHTML = "UNLOCK QUANTITY";

        if (topHeading) topHeading.innerHTML = `Swap Giddy <span class="text-purple-400">⟶</span> BOUNCY BALL`;

        // Dynamic image for GIDDY (unlock)
        if (rightImage) rightImage.src = "assets/images/webp/duality-unlock.webp";

        currentLockBaseQty = parseFloat(document.getElementById('qty-GIDDY')?.textContent?.replace(/[^0-9.]/g, '') || '0');
        currentLockBaseValueUSD = parseFloat(document.getElementById('value-GIDDY')?.textContent?.replace(/[^0-9.]/g, '') || '0')
            / getConversionRate(currentCurrency);
    }

    const percentBtns = mode === 'giddy' ? '.switch-percent-btn' : '.lock-percent-btn';
    const fiftyBtn = Array.from(document.querySelectorAll(percentBtns))[1];
    if (fiftyBtn) {
        document.querySelectorAll('.lock-percent-btn, .switch-percent-btn').forEach(b => b.classList.remove('active'));
        fiftyBtn.classList.add('active');
    }

    updateSelectedQuantity(50);
}

function updateSelectedQuantity(percent) {
    const qtyDisplay = document.getElementById('dynamic-quantity-display');
    const valueDisplay = document.getElementById('current-value-display');

    const calculatedQty = currentLockBaseQty * (percent / 100);
    const calculatedValueUSD = currentLockBaseValueUSD * (percent / 100);

    if (qtyDisplay) {
        if (currentLockToken === 'giddy') {
            qtyDisplay.textContent = calculatedQty.toFixed(2);
        } else {
            qtyDisplay.textContent = formatLargeNumber(calculatedQty);
        }
    }

    if (valueDisplay) {
        const displayValue = calculatedValueUSD * getConversionRate(currentCurrency);
        const symbol = getCurrencySymbol(currentCurrency);
        valueDisplay.textContent = symbol + displayValue.toFixed(2) + ' ' + currentCurrency;
    }
}

function formatLargeNumber(num) {
    if (num >= 1_000_000) {
        return (num / 1_000_000).toFixed(2) + "M";
    } else if (num >= 1_000) {
        return (num / 1_000).toFixed(1) + "K";
    } else {
        return num.toFixed(0);
    }
}

function closeValueLockModal() {
    const modal = document.getElementById('value-lock-modal');
    if (modal) modal.style.display = 'none';
}

function selectPercent(btn, group) {
    const siblings = btn.parentElement.querySelectorAll('button');
    siblings.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    const percent = parseInt(btn.textContent);
    updateSelectedQuantity(percent);
}

// ====================== GIDDY SWAP MODAL ======================
let currentSwapMode = 'buy';
let currentSwapBaseQty = 0;
// Community mode: swap a wallet-table token (ONE Kin tokens and others) with SOL.
// Upper section buys the token with SOL, lower section sells it for SOL.
let currentSwapToken = null;
let currentSwapDirection = 'sell';

const balanceOf = (symbol) => parseFloat(document.getElementById(`qty-${symbol}`)?.textContent?.replace(/[^0-9.]/g, '') || 0);

function setCommunitySwapDirection(direction) {
    currentSwapDirection = direction;
    const buy = direction === 'buy';
    currentSwapBaseQty = balanceOf(buy ? 'SOL' : currentSwapToken);
    document.getElementById('buy-section')?.classList.toggle('dimmed', !buy);
    document.getElementById('sell-section')?.classList.toggle('dimmed', buy);
}

function openGiddySwapModal(mode = 'buy', token = null) {
    currentSwapMode = mode;
    currentSwapToken = token;
    const modal = document.getElementById('giddy-swap-modal');
    if (!modal) return;

    modal.classList.remove('hidden');
    modal.style.display = 'flex';

    const buySection = document.getElementById('buy-section');
    const sellSection = document.getElementById('sell-section');

    document.querySelectorAll('.buy-percent-btn, .sell-percent-btn').forEach(b => b.classList.remove('active'));

    const buyHeading = document.getElementById('buy-heading');
    const sellHeading = document.getElementById('sell-heading');
    if (buyHeading) buyHeading.textContent = mode === 'community' ? `Buy ${token}` : 'Swap Solana';
    if (sellHeading) sellHeading.textContent = mode === 'community' ? `Sell ${token}` : 'Swap Giddy';

    if (mode === 'community') {
        document.getElementById('swap-modal-title').innerHTML =
            `Swap <span class="text-teal-400">${token}</span> and <span class="text-purple-400">SOLANA</span>`;
        setCommunitySwapDirection('sell');
        const fiftyBtn = document.querySelector('.sell-percent-btn:nth-child(2)');
        if (fiftyBtn) fiftyBtn.classList.add('active');

    } else if (mode === 'buy' || mode === 'expb-buy' || mode === 'sell-sol') {
        currentSwapBaseQty = parseFloat(document.getElementById('qty-SOL')?.textContent?.replace(/[^0-9.]/g, '') || 0);
        buySection.classList.remove('dimmed');
        sellSection.classList.add('dimmed');

        if (mode === 'expb-buy') {
            document.getElementById('swap-modal-title').innerHTML = `Buy <span class="text-teal-400">BOUNCY BALL</span> with <span class="text-purple-400">SOLANA</span>`;
        } else if (mode === 'sell-sol') {
            document.getElementById('swap-modal-title').innerHTML = `Sell <span class="text-purple-400">SOLANA</span> for <span class="text-teal-400">BOUNCY BALL</span>`;
        } else {
            document.getElementById('swap-modal-title').innerHTML = `Buy <span class="text-teal-400">BOUNCY BALL</span> with <span class="text-purple-400">SOLANA</span>`;
        }

        const fiftyBtn = document.querySelector('.buy-percent-btn:nth-child(2)');
        if (fiftyBtn) fiftyBtn.classList.add('active');

    } else if (mode === 'usdc-buy') {
        currentSwapBaseQty = parseFloat(document.getElementById('qty-GIDDY')?.textContent?.replace(/[^0-9.]/g, '') || 0);
        buySection.classList.add('dimmed');
        sellSection.classList.remove('dimmed');

        document.getElementById('swap-modal-title').innerHTML =
            `Buy <span class="text-blue-400">USDC</span> with <span class="text-pink-400">GIDDY</span>`;

        const fiftyBtn = document.querySelector('.sell-percent-btn:nth-child(2)');
        if (fiftyBtn) fiftyBtn.classList.add('active');
    }

    updateSelectedSwapQuantity(50);
}

function updateSelectedSwapQuantity(percent) {
    const qtyDisplay = document.getElementById('swap-quantity-display');
    const valueDisplay = document.getElementById('swap-value-display');

    const calculatedQty = currentSwapBaseQty * (percent / 100);

    if (qtyDisplay) {
        if (currentSwapMode === 'usdc-buy' || (currentSwapMode === 'community' && currentSwapDirection === 'sell')) {
            qtyDisplay.textContent = calculatedQty.toFixed(2);
        } else {
            qtyDisplay.textContent = calculatedQty.toFixed(4);
        }
    }

    let calculatedValue = calculatedQty;
    let tokenSymbol = (currentSwapMode === 'usdc-buy') ? 'GIDDY' : 'SOL';
    if (currentSwapMode === 'community' && currentSwapDirection === 'sell') tokenSymbol = currentSwapToken;

    if (latestPrices[tokenSymbol]) {
        calculatedValue = calculatedQty * latestPrices[tokenSymbol];
    }

    if (valueDisplay) {
        const displayValue = calculatedValue * getConversionRate(currentCurrency);
        const symbol = getCurrencySymbol(currentCurrency);
        valueDisplay.textContent = symbol + displayValue.toFixed(2) + ' ' + currentCurrency;
    }
}

function closeGiddySwapModal() {
    const modal = document.getElementById('giddy-swap-modal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.add('hidden');
    }
}

function selectSwapPercent(btn, group) {
    if (currentSwapMode === 'community') setCommunitySwapDirection(group);
    document.querySelectorAll('.buy-percent-btn, .sell-percent-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    const percent = parseInt(btn.textContent);
    updateSelectedSwapQuantity(percent);
}

// ====================== ON-OFF RAMP MODAL (Dynamic Content + Logo) ======================
function openOnOffRampModal(mode = 'default') {
    console.log("✅ openOnOffRampModal called with mode:", mode);
    const modal = document.getElementById('on-off-ramp-modal');
    if (!modal) {
        console.error("❌ On-Off Ramp Modal element not found");
        return;
    }

    const titleEl = modal.querySelector('h2');
    const descEl = modal.querySelector('p');
    const mainBtn = modal.querySelector('button[onclick="buyFromExchange()"]');
    const secondaryBtn = modal.querySelector('button[onclick="buyWithUSDC()"]');
    const logoEl = modal.querySelector('img');   // Targets the main logo image

    // Default (Buy SOL)
    let title = "GET SOLANA";
    let description = "Solana pays transaction fees on the Solana Network. It is the entry point to our perfect loop.";
    let mainBtnText = "BUY FROM EXCHANGE";
    let secondaryBtnText = "BUY WITH USDC";
    let logoSrc = "/assets/images/webp/solana-rnd-300.webp";

    if (mode === 'usdc-sell' || mode === 'sell-usdc') {
        title = "SELL USDC";
        description = "USDC is the worlds most renowned stablecoin by Circle. It is a payment method for purchases or store of value.";
        mainBtnText = "SELL FOR CASH";
        secondaryBtnText = "SELL FOR SOLANA";
        logoSrc = "/assets/images/webp/usdc-rnd-300.webp";
    }

    if (titleEl) titleEl.textContent = title;
    if (descEl) descEl.textContent = description;
    if (mainBtn) mainBtn.textContent = mainBtnText;
    if (secondaryBtn) secondaryBtn.textContent = secondaryBtnText;
    if (logoEl) logoEl.src = logoSrc;

    modal.style.display = 'flex';
    modal.classList.remove('hidden');
    console.log("✅ On-Off Ramp Modal opened with mode:", mode);
}

function closeOnOffRampModal() {
    const modal = document.getElementById('on-off-ramp-modal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.add('hidden');
    }
}

function buyFromExchange() {
    alert("Redirecting to exchange partner...");
    closeOnOffRampModal();
}

function buyWithUSDC() {
    alert("Opening USDC swap flow...");
    closeOnOffRampModal();
}

function showExchangeInfo() {
    alert("An exchange is a platform where you can buy Solana with fiat or other tokens.");
}

// ====================== TX SUCCESS MODAL ======================
function showTxSuccess(result) {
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

function closeTxSuccessModal() {
    const modal = document.getElementById('tx-success-modal');
    if (modal) modal.style.display = 'none';
}

// ====================== SUCCESS MODAL FUNCTIONS ======================
function showRedeemSuccessModal(data) {
    const txHash = data.transaction_hash || "";
    const shortHash = txHash ? txHash.slice(0, 8) + "..." + txHash.slice(-6) : "";
    const solscanLink = txHash ? `https://solscan.io/tx/${txHash}` : "#";

    document.getElementById('redeem-result-details').innerHTML = `
        <div class="flex justify-between" style="color: var(--text-color);">
            <span style="color: var(--text-muted, #a1a1aa);">Amount</span>
            <span class="font-bold" style="color: var(--text-color);">${data.amount || "—"} ${data.token_name || ""}</span>
        </div>
        <div class="flex justify-between" style="color: var(--text-color);">
            <span style="color: var(--text-muted, #a1a1aa);">Model</span>
            <span class="font-medium" style="color: var(--text-color);">${data.model || "escrow"}</span>
        </div>
        <div class="flex justify-between items-center" style="color: var(--text-color);">
            <span style="color: var(--text-muted, #a1a1aa);">Transaction</span>
            <a href="${solscanLink}" target="_blank" class="font-mono text-emerald-400 hover:text-emerald-300 text-xs break-all" style="color: var(--accent-color, #4ade80);">
                ${shortHash || "—"}
            </a>
        </div>
    `;

    document.getElementById('redeem-solscan-link').href = solscanLink;

    const modal = document.getElementById('redeem-success-modal');
    modal.style.display = 'flex';
    modal.classList.add('show');
}

function closeRedeemSuccessModal() {
    const modal = document.getElementById('redeem-success-modal');
    if (modal) modal.style.display = 'none';
}

// ====================== REAL SWAP FUNCTIONS ======================
async function confirmValueLock() {
    const activeLock = document.querySelector('.lock-percent-btn.active');
    const activeSwitch = document.querySelector('.switch-percent-btn.active');

    let percent = 50;
    if (activeLock) percent = parseInt(activeLock.textContent);
    else if (activeSwitch) percent = parseInt(activeSwitch.textContent);

    const baseQty = currentLockBaseQty || parseFloat(document.getElementById(`qty-${currentLockToken.toUpperCase()}`)?.textContent?.replace(/[^0-9.]/g, '') || 0);
    const rawAmount = Math.floor(baseQty * (percent / 100) * 1_000_000);

    closeValueLockModal();

    if (!connectedWallet) {
        alert("Please connect your wallet first");
        return;
    }

    if (typeof performUltraSwap !== 'function') {
        alert("Swap engine not ready. Please refresh the page.");
        return;
    }

    try {
        const inputMint = currentLockToken === 'giddy'
            ? "8kQzvMELBQGSiFmrXqLuDSpYVLKkNoXE4bUQCC14wj3Z"
            : "GsKuLQsKCEnfQxuk4icTEQjc11Av8WiqW31CxZqZpump";
        const outputMint = currentLockToken === 'giddy'
            ? "GsKuLQsKCEnfQxuk4icTEQjc11Av8WiqW31CxZqZpump"
            : "8kQzvMELBQGSiFmrXqLuDSpYVLKkNoXE4bUQCC14wj3Z";

        const result = await performUltraSwap(inputMint, outputMint, rawAmount);
        showTxSuccess(result);

        setTimeout(() => { if (connectedWallet) updateWalletBalances(); }, 1500);
    } catch (e) {
        console.log(`[Swap Status] ${e.message === "USER_REJECTED" ? "Swap cancelled" : "Swap failed"}`);

        if (e.message !== "USER_REJECTED") {
            console.error(e);
            alert(`❌ Swap failed: ${e.message}`);
        }
    }
}

async function confirmGiddySwap() {
    if (!connectedWallet) {
        alert("Please connect your wallet first");
        return;
    }

    if (typeof performUltraSwap !== 'function') {
        alert("Swap engine not ready. Please refresh the page.");
        return;
    }

    const activeBtn = document.querySelector('.buy-percent-btn.active, .sell-percent-btn.active');
    const percent = activeBtn ? parseInt(activeBtn.textContent) : 50;

    if (currentSwapMode === 'community') return confirmCommunitySwap(percent);

    let baseQty = currentSwapBaseQty || parseFloat(document.getElementById('qty-SOL')?.textContent?.replace(/[^0-9.]/g, '') || 0);
    let swapAmount = baseQty * (percent / 100);

    if (percent === 100) {
        if (currentSwapMode !== 'usdc-buy') {
            swapAmount = Math.max(0, swapAmount - 0.0085);
        } else {
            const safetyBuffer = 1.0;
            swapAmount = Math.max(0, swapAmount - safetyBuffer);
        }
    }

    const multiplier = (currentSwapMode === 'usdc-buy') ? 1_000_000 : 1_000_000_000;
    let rawAmount = Math.floor(swapAmount * multiplier);

    if (rawAmount < 1) {
        alert("The resulting swap amount is too small. Please try a larger percentage.");
        return;
    }

    console.log(`[Swap Debug] Mode:${currentSwapMode} | Percent:${percent}% | Base:${baseQty.toFixed(6)} | Final:${swapAmount.toFixed(6)} | Raw:${rawAmount}`);

    closeGiddySwapModal();

    try {
        let inputMint = "So11111111111111111111111111111111111111112";
        let outputMint = "GsKuLQsKCEnfQxuk4icTEQjc11Av8WiqW31CxZqZpump";

        if (currentSwapMode === 'usdc-buy') {
            inputMint = "8kQzvMELBQGSiFmrXqLuDSpYVLKkNoXE4bUQCC14wj3Z";
            outputMint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
        }

        const result = await performUltraSwap(inputMint, outputMint, rawAmount);
        showTxSuccess(result);

        setTimeout(() => { if (connectedWallet) updateWalletBalances(); }, 2500);

    } catch (e) {
        console.log(`[Swap Status] ${e.message === "USER_REJECTED" ? "Swap cancelled" : "Swap failed"}`);

        if (e.message.includes("Market not found") || e.message.includes("No route") || e.message.includes("Quote Error")) {
            alert("This swap direction currently has no good route on Jupiter. Try a different pair or smaller amount.");
        } else if (e.message !== "USER_REJECTED") {
            console.error(e);
            alert(`❌ Swap failed: ${e.message}`);
        }
    }
}

async function confirmCommunitySwap(percent) {
    const buy = currentSwapDirection === 'buy';
    const from = buy ? 'SOL' : currentSwapToken;
    const to = buy ? currentSwapToken : 'SOL';
    let amount = balanceOf(from) * (percent / 100);
    if (from === 'SOL' && percent === 100) amount = Math.max(0, amount - 0.0085); // leave SOL for fees

    closeGiddySwapModal();
    if (amount <= 0) { alert('There is nothing to swap at that percentage.'); return; }

    try {
        const result = await swapTokens(from, to, amount);
        showTxSuccess(result);
        setTimeout(() => { if (connectedWallet) updateWalletBalances(); }, 2500);
    } catch (e) {
        if (e.message === 'USER_REJECTED') return;
        if (/Market not found|No route|Quote Error|too small/i.test(e.message)) {
            alert(`No good route for ${from} to ${to} right now. Try a larger amount or another percentage.`);
        } else {
            console.error(e);
            alert(`❌ Swap failed: ${e.message}`);
        }
    }
}

// ====================== PULL TO REFRESH & INITIALIZE ======================
let touchStartY = 0;
let isPulling = false;

function initPullToRefresh() {
    const pullToRefresh = document.getElementById('pullToRefresh');
    if (!pullToRefresh) return;

    const mainContent = document.getElementById('main');

    mainContent.addEventListener('touchstart', (e) => {
        if (window.scrollY <= 10) {
            touchStartY = e.touches[0].clientY;
            isPulling = true;
        }
    }, { passive: true });

    mainContent.addEventListener('touchmove', (e) => {
        if (!isPulling) return;
        const distance = e.touches[0].clientY - touchStartY;
        if (distance > 70) pullToRefresh.classList.add('active');
    }, { passive: true });

    mainContent.addEventListener('touchend', () => {
        if (!isPulling) return;
        isPulling = false;
        const pullEl = document.getElementById('pullToRefresh');
        if (pullEl?.classList.contains('active')) {
            fetchTokenPrices();
            if (connectedWallet) updateWalletBalances();
        }
        pullEl?.classList.remove('active');
    });
}

document.addEventListener('DOMContentLoaded', () => {
    const isWalletPage = window.location.pathname.includes('wallet') || document.body.dataset.page === 'wallet'; // wallet.giddys.ca serves it at /

    // ====================== SHARE WALLET BUTTON ======================
    initShareWalletButton();

    // ====================== REDEEM FORM ======================
    const redeemForm = document.getElementById('redeem-form');

    if (redeemForm) {
        redeemForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const linkId = document.getElementById('redeem-input').value.trim();
            const destinationWallet = document.getElementById('wallet-address').value.trim();
            const messageDiv = document.getElementById('redeem-message');
            const mainBtn = document.getElementById('redeem-submit-btn');

            messageDiv.textContent = '';
            messageDiv.style.color = '#2ecc71';

            if (mainBtn) mainBtn.classList.remove('success', 'failure');

            if (!linkId) {
                messageDiv.textContent = 'Please enter a code.';
                messageDiv.style.color = '#e74c3c';
                if (mainBtn) mainBtn.classList.add('failure');
                return;
            }

            if (!/^\d{13}$/.test(linkId)) {
                messageDiv.textContent = 'Invalid code: Must be exactly 13 digits.';
                messageDiv.style.color = '#e74c3c';
                if (mainBtn) mainBtn.classList.add('failure');
                if (mainBtn) mainBtn.textContent = 'TRY AGAIN';
                return;
            }

            if (!destinationWallet) {
                messageDiv.textContent = 'Please enter or add a wallet address.';
                messageDiv.style.color = '#e74c3c';
                return;
            }

            if (!isValidSolanaAddress(destinationWallet)) {
                messageDiv.textContent = '❌ Invalid Solana address. Please check the format and try again.';
                messageDiv.style.color = '#e74c3c';
                if (mainBtn) mainBtn.classList.add('failure');
                return;
            }

            const originalText = mainBtn ? mainBtn.textContent : 'REDEEM';
            if (mainBtn) {
                mainBtn.textContent = 'Checking...';
                mainBtn.disabled = true;
            }

            const possibleUrls = [
                "https://giddy-key-swaps-production.up.railway.app/api/secure-redeem",
                "http://127.0.0.1:5000/api/secure-redeem",
                "http://localhost:5000/api/secure-redeem"
            ];

            let data = null;
            let lastError = null;

            for (const url of possibleUrls) {
                try {
                    console.log("🔄 Trying backend:", url);
                    const response = await fetch(url, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ linkId, destinationWallet })
                    });

                    data = await response.json();
                    console.log("✅ Success with:", url);
                    break;
                } catch (e) {
                    lastError = e;
                    console.log("❌ Failed:", url);
                }
            }

            if (!data) {
                messageDiv.style.color = '#e74c3c';
                messageDiv.textContent = "Network error: " + (lastError?.message || "All backends failed");
                if (mainBtn) {
                    mainBtn.textContent = originalText;
                    mainBtn.disabled = false;
                }
                return;
            }

            if (data.success) {
                showRedeemSuccessModal(data);
                if (mainBtn) {
                    mainBtn.textContent = originalText;
                    mainBtn.disabled = false;
                }
            } else {
                messageDiv.style.color = '#e74c3c';
                messageDiv.textContent = data.message || "Invalid, expired or used code. Check or try another.";
                if (mainBtn) {
                    mainBtn.textContent = originalText;
                    mainBtn.disabled = false;
                }
            }
        });
    }

    function isValidSolanaAddress(address) {
        if (!address || typeof address !== 'string') return false;
        if (address.length < 32 || address.length > 44) return false;

        const base58Regex = /^[1-9A-HJ-NP-Za-km-z]+$/;
        if (!base58Regex.test(address)) return false;

        try {
            if (typeof solanaWeb3 !== 'undefined' && solanaWeb3.PublicKey) {
                new solanaWeb3.PublicKey(address);
                return true;
            }
            return true;
        } catch (e) {
            return false;
        }
    }

    // ====================== REDEEM IN KINNECTED BUTTON ======================
    const kinnectedBtn = document.querySelector('button[onclick="redeemInKinnected()"]');

    if (kinnectedBtn) {
        kinnectedBtn.addEventListener('click', (e) => {
            e.preventDefault();

            const input = document.getElementById('redeem-input').value.trim();
            const messageDiv = document.getElementById('redeem-message');
            const button = kinnectedBtn;

            messageDiv.textContent = '';
            messageDiv.style.color = '#2ecc71';
            button.classList.remove('success', 'failure');

            if (!input) {
                messageDiv.textContent = 'Please enter a code.';
                messageDiv.style.color = '#e74c3c';
                button.classList.add('failure');
                return;
            }

            if (!/^\d{13}$/.test(input)) {
                messageDiv.textContent = 'Invalid code: Must be exactly 13 digits.';
                messageDiv.style.color = '#e74c3c';
                button.classList.add('failure');
                button.textContent = 'TRY AGAIN';
                return;
            }

            messageDiv.textContent = 'Validating code — redirecting to Kinnected!';
            messageDiv.style.color = '#2ecc71';
            button.textContent = 'Checking...';
            button.disabled = true;

            setTimeout(() => {
                window.location.href = `https://kinnected-links.com/k7m9x2qw8e4r5t6y/pay.html?id=${input}`;
            }, 800);
        });
    }

    // ====================== REFRESH REDEEM MODAL ======================
    window.refreshRedeemModal = function () {
        console.log("🔄 Full Refresh - Resetting all buttons...");

        const modal = document.getElementById('redeem-modal');
        if (modal) closeModal('redeem');

        setTimeout(() => {
            const mainBtn = document.getElementById('redeem-submit-btn');
            if (mainBtn) {
                mainBtn.textContent = 'REDEEM';
                mainBtn.disabled = false;
                mainBtn.classList.remove('success', 'failure');
            }

            const kinnectedBtn = document.querySelector('button[onclick="redeemInKinnected()"]');
            if (kinnectedBtn) {
                kinnectedBtn.textContent = 'Redeem in Kinnected';
                kinnectedBtn.disabled = false;
                kinnectedBtn.classList.remove('success', 'failure');
            }

            const messageDiv = document.getElementById('redeem-message');
            if (messageDiv) {
                messageDiv.textContent = '';
                messageDiv.style.color = '';
            }

            openModal('redeem');
            console.log("✅ Both buttons and modal fully reset");
        }, 250);
    };

    window.redeemInKinnected = function () {
        const btn = document.querySelector('button[onclick="redeemInKinnected()"]');
        if (btn) btn.click();
    };

    // ====================== ADD WALLET BUTTON LISTENER ======================
    const addBtn = document.getElementById('addWalletBtn');
    if (addBtn) {
        addBtn.addEventListener('click', toggleWalletDropdown);
    }

    // ====================== GET STARTED BUTTON (New) ======================
    const getStartedBtn = document.getElementById('getStartedBtn');
    if (getStartedBtn) {
        getStartedBtn.addEventListener('click', toggleWalletDropdown);
    }

    if (isWalletPage) {
        fetchExchangeRates();
        fetchTokenPrices();
        setInterval(fetchTokenPrices, 15000);
        setInterval(() => { if (connectedWallet) updateWalletBalances(); }, 25000);
        initPullToRefresh();

        setTimeout(() => {
            if (!connectedWallet) {
                showAddWalletPrompt();
            }
        }, 900);
    }

    const fallbackObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) entry.target.classList.add('visible');
        });
    }, { threshold: 0.1 });

    document.querySelectorAll('.fade-in').forEach(el => fallbackObserver.observe(el));

    if (isWalletPage) {
        const currentHash = window.location.hash;
        if (currentHash && currentHash.startsWith('#card-')) {
            history.replaceState(null, null, ' ');

            const content = document.getElementById('community-content');
            const icon = document.getElementById('expand-icon');
            const targetCard = document.querySelector(currentHash);

            if (targetCard) {
                const cleanHash = currentHash.substring(1);
                const isCommunityToken = !['card-EXPB', 'card-GIDDY'].includes(cleanHash);

                if (isCommunityToken && content && icon) {
                    content.style.transition = 'none';
                    content.style.maxHeight = (content.scrollHeight + 100) + 'px';
                    icon.style.transform = 'rotate(180deg)';
                }

                const performScroll = () => {
                    targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    targetCard.style.transition = "all 0.9s ease-in-out";
                    targetCard.style.backgroundColor = "rgba(168, 85, 247, 0.22)";
                    targetCard.style.boxShadow = "inset 0 0 25px rgba(168, 85, 247, 0.4), 0 0 15px rgba(168, 85, 247, 0.25)";

                    setTimeout(() => {
                        targetCard.style.backgroundColor = "";
                        targetCard.style.boxShadow = "none";
                    }, 2400);
                };

                requestAnimationFrame(() => {
                    if (isCommunityToken && content) {
                        setTimeout(performScroll, 100);
                    } else {
                        performScroll();
                    }
                });
            }
        }
    }

    console.log('✅ Wallet.js FULLY LOADED (Hybrid + Google Resume Fixed)');
});

// ====================== EXPOSE ALL FUNCTIONS TO WINDOW ======================
window.connectWallet = connectWallet;
window.handlePhantomConnect = connectWallet; // old name, kept so any missed button still works
window.disconnectWallet = disconnectWallet;

window.openModal = openModal;
window.closeModal = closeModal;
window.claimBonus = claimBonus;
window.goToToken = goToToken;
window.goToShop = goToShop;
window.buyToken = buyToken;
window.sellToken = sellToken;
window.dismissClaimBubble = dismissClaimBubble;
window.toggleCommunityTokens = toggleCommunityTokens;
window.toggleWorldwideCurrencies = toggleWorldwideCurrencies;

window.openCreateSignInModal = openCreateSignInModal;
window.closeCreateSignInModal = closeCreateSignInModal;

window.openValueLockModal = openValueLockModal;
window.closeValueLockModal = closeValueLockModal;
window.openGiddySwapModal = openGiddySwapModal;
window.closeGiddySwapModal = closeGiddySwapModal;
window.openOnOffRampModal = openOnOffRampModal;
window.closeOnOffRampModal = closeOnOffRampModal;
window.confirmValueLock = confirmValueLock;
window.confirmGiddySwap = confirmGiddySwap;
window.selectPercent = selectPercent;
window.selectSwapPercent = selectSwapPercent;
window.changeCurrency = changeCurrency;
window.showTxSuccess = showTxSuccess;
window.closeTxSuccessModal = closeTxSuccessModal;
window.closeRedeemSuccessModal = closeRedeemSuccessModal;
window.scanQRCode = scanQRCode;

window.isMobileDevice = isMobileDevice;

// On-Off Ramp
window.buyFromExchange = buyFromExchange;
window.buyWithUSDC = buyWithUSDC;
window.showExchangeInfo = showExchangeInfo;