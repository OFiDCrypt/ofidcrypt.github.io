// ================================================
// assets/js/webapp/wallet.js
// Wallet page and shop wallet UI. All wallet work goes through the wallet module
// (assets/js/wallet/ofid-wallet.js); this file never talks to a wallet app directly.
//
// The page's parts: wallet/state.js (the tokens and the shared state), wallet/currency.js (rates, the chosen
// currency, the price rows), wallet/modals.js (pop-ups and the redeem form). This file joins them: the
// connect button and chooser, balances, prices, start-up and the swap sheet.
// ================================================

import { ofidWallet } from '../wallet/ofid-wallet.js';
import { createSwapSheet } from '../../../liquidity/wallet/swap-sheet.js'; // the one swap sheet (amount box + snapping slider)
import { createSendSheet } from '../../../liquidity/wallet/send-sheet.js'; // Send: the visitor's own wallet signs every transfer
import { redeemToWallet, kinnectedRedeemUrl, isGiftCode, mountRedeemCheck } from '../../../liquidity/wallet/redeem.js'; // one redeem module for the wallet and giddys.ca/redeem
import { createRedeemCard } from '../../../liquidity/wallet/redeem-card.js'; // the Redeem sheet's card, which shows the code as it is typed
import { createOpenInRow } from '../../../liquidity/wallet/open-in-row.js'; // the Connect sheet's Wallet apps row on a phone
import { SPLIT_TOKENS, setTotalCurrency, showSplit, showTotal, totalState } from '../../../liquidity/wallet/balance-total.js'; // the balance card's total
import { closePartnerSheet, showCurrencyPartner } from '../../../liquidity/wallet/partners.js'; // partner offers (Get KOHO)
import { showWalletAddress, showGetStarted } from '../../../liquidity/wallet/address-pill.js'; // Get started <-> the wallet address, in one spot
import { state, LIST_TOKENS, TOKEN_GROUPS, WALLET_TOKENS, tokenLabel } from './wallet/state.js';
import { tick } from '../../../liquidity/ticker.js'; // a token card's I hold scrolls sideways when too long for its column
import { createActivityList } from '../../../liquidity/wallet/activity.js'; // the wallet's history drawer: on-chain records only
import { loadBalances } from '../../../liquidity/wallet/network.js'; // the wallet's network: the main network, or devnet in Demo mode
import { currentCurrency, fetchExchangeRates, formatLargeNumber, getConversionRate, holdAmount, money, setCurrency, updateAllPriceDisplays, updateCardValuePlaceholders, updateCommunityCurrencyLabels } from './wallet/currency.js';
import { buyFromExchange, buyToken, closeModal, closeOnOffRampModal, closeRedeemSuccessModal, closeTxSuccessModal, goToShop, goToToken, openModal, openOnOffRampModal, scanQRCode, sellToken, showExchangeInfo, showRedeemSuccessModal, showTxSuccess } from './wallet/modals.js';
window.connectedWallet = null;   // read by other page scripts

// ====================== UI HELPERS ======================
function setWalletState(isConnected, publicKey = null, method = null) {
    // 1. Update Global State
    state.connectedWallet = isConnected && publicKey ? publicKey : null;
    window.connectedWallet = state.connectedWallet;
    state.connectionMethod = isConnected ? (method || state.connectionMethod || 'injected') : null;
    window.connectionMethod = state.connectionMethod;

    // 2. Persist to LocalStorage (single source of truth for cross-page state)
    if (isConnected && state.connectedWallet) {
        localStorage.setItem('wallet_address', state.connectedWallet);
        localStorage.setItem('connection_method', state.connectionMethod);
        window.connectionMethod = state.connectionMethod;
    } else {
        localStorage.removeItem('wallet_address');
        localStorage.removeItem('connection_method');
        window.connectionMethod = null;
    }

    // 3. UI Elements
    const navText = document.getElementById('walletBtnText');
    const navBtn = document.getElementById('addWalletBtn');
    const chevron = document.getElementById('chevron');
    const disconnectOpt = document.getElementById('disconnectOption');

    // Shop UI elements
    const shopDot = document.getElementById('status-dot');
    const shopText = document.getElementById('status-text');
    const actionsContainer = document.getElementById('status-actions');
    const connectBtn = document.getElementById('connect-btn');

    if (isConnected && state.connectedWallet) {
        // Connected UI
        const short = `${state.connectedWallet.slice(0, 6)}...${state.connectedWallet.slice(-4)}`;

        if (navText) navText.innerText = "CONNECTED";
        if (navBtn) navBtn.classList.add('!bg-emerald-600', '!hover:bg-emerald-700');
        if (chevron) chevron.style.display = 'none';
        showWalletAddress(short);   // Get started turns into the address (address-pill.js)

        if (disconnectOpt) disconnectOpt.classList.remove('hidden');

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
        showGetStarted();   // the address switches off and Get started comes back (address-pill.js)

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

// One fold for every token list (ONE KIN, Kinnected, Worldwide): opens to its content's height, the chevron turns.
// A fold inside an open fold (Kinnected inside ONE KIN) grows or shrinks the outer one by the same amount, so both move together.
function toggleFold(contentId, iconId) {
    const content = document.getElementById(contentId);
    const icon = document.getElementById(iconId);
    const was = content.offsetHeight;
    const opening = !(content.style.maxHeight && content.style.maxHeight !== '0px');
    const target = opening ? content.scrollHeight + 32 : 0;
    content.style.maxHeight = target + 'px';
    icon.style.transform = opening ? 'rotate(180deg)' : 'rotate(0deg)';
    const outer = content.parentElement?.closest('.fold');
    if (outer && outer.style.maxHeight && outer.style.maxHeight !== '0px') {
        outer.style.maxHeight = Math.max(0, parseFloat(outer.style.maxHeight) + (opening ? content.scrollHeight - was : -was)) + 'px';
    }
}
function toggleCommunityTokens() { toggleFold('community-content', 'expand-icon'); }
function toggleKinnectedTokens() { toggleFold('kinnected-content', 'kinnected-expand-icon'); }

function toggleWorldwideCurrencies() {
    toggleFold('worldwide-content', 'worldwide-expand-icon');
}

// ====================== WALLET MODULE WIRING ======================
// Keep the page in step with the wallet module (connect, disconnect, account switch)
ofidWallet.on('change', ({ address, walletName }) => {
    if (address) setWalletState(true, address, walletName);
    else if (state.connectedWallet) setWalletState(false);
    // Export my key: only for a wallet made by signing in (Google, Apple, email)
    document.getElementById('exportKeyOption')?.classList.toggle('hidden', !ofidWallet.canExportKey);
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
    showCurrencyPartner(currentCurrency); // the balance card's partner button for the starting currency
    drawSplit(); // the split under the total, at nothing until a wallet's balances come in

    const saved = ofidWallet.saved;
    const savedAddr = saved?.address || localStorage.getItem('wallet_address');
    if (savedAddr) setWalletState(true, savedAddr, saved?.walletName || 'saved');
    else setWalletState(false);

    const addr = await ofidWallet.restore();
    if (!addr && savedAddr) console.log('[wallet] Saved wallet will reconnect on the next tap');
});

// ====================== CENTRALIZED WALLET STATE + CLEAR LOGIC ======================
function clearBalancesOnDisconnect() {
    state.latestBalances = {};
    state.network = 'main';
    state.netTokens = null;
    state.netPool = null;
    state.netCadPrices = null;

    WALLET_TOKENS.forEach(sym => {
        const qtyEl = document.getElementById(`qty-${sym}`);
        const valueEl = document.getElementById(`value-${sym}`);

        if (qtyEl) qtyEl.textContent = '—';
        if (valueEl) valueEl.innerHTML = money(0);
    });

    // Back to the empty total (the currency's flag and code), an empty split and no variance
    showTotal('empty');
    drawSplit();
    const varianceEl = document.getElementById('variance');
    if (varianceEl) varianceEl.textContent = "";

    hideTotalValue();
}

// Hides the total value row (no wallet, or nothing to show yet)
function hideTotalValue() {
    document.getElementById('totalValueContainer')?.classList.add('hidden');
}

// ====================== HELPER: Device Detection ======================
function isMobileDevice() {
    return /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

// ====================== WALLET BUTTON ======================
// Add wallet (header), Get started and Receive with no wallet: slide out the Connect drawer.
// With a wallet connected, the header button opens its small menu instead (Export my key, Disconnect).
// Bound once, in the page set-up at the bottom of this file.
window.openWalletMenu = function () {
    state.swapSheet?.close();
    if (!state.connectedWallet) { openCreateSignInModal(); return; }
    document.getElementById('walletDropdown')?.classList.toggle('hidden');
    document.getElementById('chevron')?.classList.toggle('rotate-180');
};

// ====================== CONNECT / GET A WALLET MODAL ======================
// Uses the modal that used to hold Google/Apple sign-in. Lists wallets found in this
// browser, links to get a wallet, and on a phone offers to open this page in a wallet app.

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const choiceBtnClass = 'w-full flex items-center justify-center gap-3 px-6 py-4 mb-3 text-white font-semibold rounded-2xl transition-all text-lg';

// Sign-in button marks: Google's own "G" (Google's sign-in branding) and a plain envelope for email
const SIGN_IN_ICONS = {
    google: '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
    email: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/></svg>',
};

// Shown for a wallet that gives no icon of its own
const WALLET_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M16 13h2M3 10h18"/></svg>';

function renderWalletChoices() {
    const list = document.getElementById('wallet-choice-list');
    const getList = document.getElementById('get-wallet-list');
    const wallets = ofidWallet.listWallets();

    if (list) {
        list.innerHTML = '';
        wallets.forEach((w) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'lean wallet-pick';
            // The wallet's own icon (Wallet Standard gives one as a data: picture); a plain wallet shape otherwise
            const icon = w.icon && w.icon.startsWith('data:image/') ? `<img src="${w.icon}" alt="" width="32" height="32">` : `<span class="wp-icon">${WALLET_ICON}</span>`;
            btn.innerHTML = `${icon}<span>${escapeHtml(w.name)}</span><small>Installed</small>`;
            btn.onclick = () => connectWallet(w.name);
            list.appendChild(btn);
        });
        if (!wallets.length) {
            // With sign-in on offer, the empty list needs no words of its own
            if (!ofidWallet.signInMethods.length) list.innerHTML = '<p>No wallet app found in this browser.</p>';
            // On a phone: one Wallet apps button that opens into a strip of apps to reopen this page in
            if (isMobileDevice()) {
                const row = createOpenInRow({ links: ofidWallet.openInAppLinks() });
                if (row) list.appendChild(row);
            }
        }
    }

    // The first part shows only with a wallet (or the phone's Wallet apps row) to offer; without it the
    // sign-in heading is the sheet's first line, so it loses its "or"
    const hasWalletPart = Boolean(list?.children.length);
    document.getElementById('wallet-part')?.classList.toggle('hidden', !hasWalletPart);
    const signInH = document.getElementById('signInH');
    if (signInH) signInH.textContent = hasWalletPart ? "or sign in and we'll make you one" : "Sign in and we'll make you one";

    // No wallet app: sign in with Google or email (SIGN_IN in assets/js/wallet/config.js)
    const signInList = document.getElementById('sign-in-list');
    if (signInList) {
        signInList.innerHTML = '';
        ofidWallet.signInMethods.forEach((m) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'signin-btn';
            btn.innerHTML = `${SIGN_IN_ICONS[m.id] || ''}<span>${escapeHtml(m.label)}</span>`;
            btn.onclick = () => signInWallet(m.id);
            signInList.appendChild(btn);
        });
        document.getElementById('sign-in-part')?.classList.toggle('hidden', !ofidWallet.signInMethods.length);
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

// ====================== CONNECT BUTTON ======================
// With a name: connect that wallet. Without: connect the only wallet found, or open the chooser.
async function connectWallet(walletName) {
    const dropdown = document.getElementById('walletDropdown');
    if (dropdown) dropdown.classList.add('hidden');

    // The same button disconnects when a wallet is live
    if (!walletName && ofidWallet.address) return disconnectWallet();

    const wallets = ofidWallet.listWallets();
    if (!walletName) {
        if (wallets.length === 1) walletName = wallets[0].name;
        else if (openCreateSignInModal()) return;
        else if (wallets.length) walletName = wallets[0].name; // pages without the chooser (shop)
        else { window.location.href = '/wallet.html'; return; }
    }

    return runConnect(walletName, () => ofidWallet.connect(walletName));
}

// ====================== SIGN IN (no wallet app) ======================
// Google, Apple or email; the sign-in provider makes the person a wallet of their own
function signInWallet(methodId) {
    return runConnect('your wallet', () => ofidWallet.signIn(methodId));
}

async function exportWalletKey() {
    const dropdown = document.getElementById('walletDropdown');
    if (dropdown) dropdown.classList.add('hidden');
    try {
        await ofidWallet.exportKey();
    } catch (err) {
        console.error('Export failed:', err);
        alert('Could not open the key export. Please sign in again and try once more.');
    }
}

// One connect at a time, with the same message when it fails
async function runConnect(label, start) {
    if (window.__isConnecting) return;
    window.__isConnecting = true;
    try {
        closeCreateSignInModal();
        await start();
    } catch (err) {
        console.error('Connect failed:', err);
        const msg = (err?.message || '').toLowerCase();
        if (!msg.includes('reject') && !msg.includes('cancel')) alert(`Could not connect ${label}. Please try again.`);
        hideTotalValue();
    } finally {
        setTimeout(() => { window.__isConnecting = false; }, 500);
    }
}

// ====================== DISCONNECT WALLET ======================
function disconnectWallet() {
    const dropdown = document.getElementById('walletDropdown');
    if (dropdown) dropdown.classList.add('hidden');

    clearBalancesOnDisconnect();
    state.lastFetchWallet = null;
    state.activity?.hide();

    ofidWallet.disconnect();
    setWalletState(false);
}

// ====================== BALANCE CARD SPLIT ======================
// Each split line's value in the chosen currency (balance-total.js showSplit); nothing yet shows as zero
function drawSplit(usdBySymbol = {}) {
    showSplit(Object.fromEntries(SPLIT_TOKENS.map((sym) => [sym, money(usdBySymbol[sym] || 0)])));
}

// ====================== STATUS LINE ======================

// A short line in place of the total, unless a balance is already showing
function updateStatus(text) {
    if (totalState() !== 'value') showTotal('note', text);
}

// ====================== CURRENCY PICKER ======================
// The currency picker: redraws the prices and, when a wallet is connected, its values
function changeCurrency(newCurrency) {
    setCurrency(newCurrency);

    updateAllPriceDisplays();
    updateCommunityCurrencyLabels();
    updateCardValuePlaceholders();

    setTotalCurrency(newCurrency);
    showCurrencyPartner(newCurrency);

    if (state.connectedWallet) updateWalletBalances();
    else drawSplit();
}

// ====================== PRICE FETCH ======================
async function fetchTokenPrices() {
    console.log("📊 [PriceFetch] Starting fetch...");
    try {
        const response = await fetch(getApiUrl('/api/prices'));
        if (!response.ok) throw new Error("Price server error");
        const dataMatrix = await response.json();

        console.log("✅ [PriceFetch] Data received, updating cache...");

        WALLET_TOKENS.forEach(symbol => {
            const entry = dataMatrix[symbol];
            if (!entry) return;
            if (entry.price != null) state.latestPrices[symbol] = entry.price;
            state.latestChanges[symbol] = Number.isFinite(entry.change24h) ? entry.change24h : null;
        });

        updateAllPriceDisplays();
        updateCommunityCurrencyLabels();

        // Ensure price updates are applied to the UI before we calculate wallet balances
        if (state.connectedWallet) {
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
/** Reads the wallet's balances and draws them. One reading at a time: a call that comes while one runs (the price refresh,
    pull to refresh, after a send) asks for one more reading when it ends, so readings never stack up on the node. */
async function updateWalletBalances(isSilent = false) {
    if (!state.connectedWallet) return;
    if (state.isUpdating) { state.balancesAgain = true; return; }

    // The spinner, only when no balance shows yet and this isn't a quiet refresh
    if (!isSilent && totalState() !== 'value') showTotal('loading');

    state.isUpdating = true;
    const fetchId = state.connectedWallet;
    state.lastFetchWallet = fetchId;

    try {
        console.log(`🔄 [Balances] Fetching balances for: ${state.connectedWallet}`);
        const { balances, cadPrices, network, pool } = await loadBalances(state.connectedWallet, getApiUrl(`/api/balances/${state.connectedWallet}?exact=1`));

        if (state.lastFetchWallet !== fetchId) {
            console.warn("⚠️ [Balances] Wallet switched during fetch, discarding result.");
            return;
        }

        let totalValueUSD = 0;
        const usdBySymbol = {};
        WALLET_TOKENS.forEach(sym => {
            const qtyEl = document.getElementById(`qty-${sym}`);
            const valueEl = document.getElementById(`value-${sym}`);
            const exact = String(balances[sym] ?? '0').replace(/,/g, '');
            const rawQty = parseFloat(exact) || 0;
            const usdPrice = cadPrices && cadPrices[sym] != null ? cadPrices[sym] / (getConversionRate('CAD') || 1) : state.latestPrices[sym];   // test GIDDY: 1 CAD
            const usdValue = rawQty * (usdPrice || 0);
            state.latestBalances[sym] = exact;

            if (qtyEl) {
                const shown = (LIST_TOKENS.includes(sym) && rawQty >= 1000) ? formatLargeNumber(rawQty) : (rawQty > 0 ? holdAmount(exact) : "0");
                if (qtyEl.closest('.stats')) { qtyEl.replaceChildren(Object.assign(document.createElement('span'), { textContent: shown })); tick(qtyEl); }   // a token card: scrolls if still too long
                else qtyEl.textContent = shown;
            }
            if (valueEl) valueEl.innerHTML = `${money(usdValue)}`;
            usdBySymbol[sym] = usdValue;
            totalValueUSD += usdValue;
        });

        state.network = network.name;
        state.netTokens = network.tokens;
        state.netPool = pool;
        state.netCadPrices = cadPrices;
        showTotal('value', money(totalValueUSD));
        drawSplit(usdBySymbol);
        state.swapSheet?.refresh();
        state.sendSheet?.prices();   // an open Send sheet's "Worth about" counts again with the new prices
        state.activity?.show(state.connectedWallet);   // shows the history button (the drawer reads each time it opens)
        console.log("✅ [Balances] Update successful.");
    } catch (e) {
        console.error("❌ [Balances] Failed:", e);
        if (!isSilent) updateStatus("Failed to load balances");
    } finally {
        state.isUpdating = false;
        if (state.balancesAgain) { state.balancesAgain = false; updateWalletBalances(true); }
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
            if (state.connectedWallet) updateWalletBalances();
            state.activity?.refresh();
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
    const redeemCard = document.getElementById('redeemCard');
    if (redeemCard) createRedeemCard({ card: redeemCard, plate: document.getElementById('redeemCardCode'), input: document.getElementById('redeem-input') });

    if (redeemForm) {
        // The reCAPTCHA box in the redeem sheet, shown only when the server asks for it (redeem.js mountRedeemCheck)
        const redeemCheck = mountRedeemCheck(document.getElementById('redeem-check'));
        redeemForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const messageDiv = document.getElementById('redeem-message');
            const mainBtn = document.getElementById('redeem-submit-btn');
            const originalText = mainBtn.textContent;

            messageDiv.textContent = '';
            mainBtn.classList.remove('success', 'failure');
            mainBtn.textContent = 'Checking...';
            mainBtn.disabled = true;

            const box = await redeemCheck;
            if (box.required && !box.token()) {
                mainBtn.textContent = originalText;
                mainBtn.disabled = false;
                messageDiv.style.color = '#e74c3c';
                messageDiv.textContent = 'Please tick the reCAPTCHA box first.';
                return;
            }
            const result = await redeemToWallet({
                code: document.getElementById('redeem-input').value,
                wallet: document.getElementById('wallet-address').value,
                captchaToken: box.token(),
            });
            box.reset();   // each answer works once

            mainBtn.textContent = originalText;
            mainBtn.disabled = false;

            if (result.ok) {
                showRedeemSuccessModal(result);
            } else {
                messageDiv.style.color = '#e74c3c';
                messageDiv.textContent = result.message;
                mainBtn.classList.add('failure');
            }
        });
    }

    // ====================== REDEEM IN KINNECTED BUTTON ======================
    // The second way to redeem: open the code in the Kinnected app (Kinnected checks it there).
    const kinnectedBtn = document.getElementById('redeem-kinnected-btn');

    if (kinnectedBtn) {
        kinnectedBtn.addEventListener('click', () => {
            const messageDiv = document.getElementById('redeem-message');
            const code = document.getElementById('redeem-input').value;

            kinnectedBtn.classList.remove('success', 'failure');
            messageDiv.textContent = '';

            if (!isGiftCode(code)) {
                messageDiv.textContent = code.trim() ? 'The code must be exactly 13 digits.' : 'Please enter a code.';
                messageDiv.style.color = '#e74c3c';
                kinnectedBtn.classList.add('failure');
                return;
            }

            messageDiv.textContent = 'Opening Kinnected...';
            messageDiv.style.color = '#2ecc71';
            kinnectedBtn.disabled = true;
            window.location.href = kinnectedRedeemUrl(code);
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
                mainBtn.textContent = 'Redeem';
                mainBtn.disabled = false;
                mainBtn.classList.remove('success', 'failure');
            }

            const kinnectedBtn = document.getElementById('redeem-kinnected-btn');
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

    // ====================== ADD WALLET AND GET STARTED ======================
    document.getElementById('addWalletBtn')?.addEventListener('click', window.openWalletMenu);
    document.getElementById('getStartedBtn')?.addEventListener('click', window.openWalletMenu);

    if (isWalletPage) {
        fetchExchangeRates();
        fetchTokenPrices();
        setInterval(fetchTokenPrices, 15000);   // each price refresh reads the balances too, so they need no timer of their own
        initPullToRefresh();

        setTimeout(() => {
            if (!state.connectedWallet) {
                hideTotalValue();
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

// ====================== SWAP SHEET ======================
// liquidity/wallet/swap-sheet.js; swap-engine.js (loaded before this file) does the swap itself
// A token's USD price on the wallet's network: the real token's market price, or in Demo mode what the network settles itself
// (test GIDDY: 1 CAD), so the swap and send sheets count test tokens the way the balance card does (Madden, Dec 28)
const netPriceUsd = (sym) => (state.netCadPrices && state.netCadPrices[sym] != null ? state.netCadPrices[sym] / (getConversionRate('CAD') || 1) : state.latestPrices[sym] || 0);

state.swapSheet = createSwapSheet({
    root: document.getElementById('swap-sheet'),
    tokens: window.OFID_TOKENS,
    symbols: WALLET_TOKENS,
    groups: TOKEN_GROUPS,
    label: tokenLabel,
    balanceText: (sym) => (state.connectedWallet && sym in state.latestBalances ? state.latestBalances[sym] : null),
    only: () => (state.netTokens ? Object.keys(state.netTokens) : null),   // Demo mode: the devnet test tokens only (liquidity/wallet/network.js)
    pool: () => state.netPool,                                               // Demo mode: what the test swap wallet can pay out
    priceUsd: (sym) => netPriceUsd(sym),
    money: (usd) => `${money(usd)} ${currentCurrency}`,
    connected: () => Boolean(state.connectedWallet),
    connect: () => connectWallet(),
    swap: (inputMint, outputMint, raw) => window.performSwap(inputMint, outputMint, raw),
    onSwapped: (result, receipt) => {
        showTxSuccess(result, receipt);
        setTimeout(() => { if (state.connectedWallet) updateWalletBalances(); }, 2500);
        state.activity?.expect(result?.txid);   // the wallet's history reads again until this swap's row is there (activity.js)
    },
});

// ====================== SEND SHEET ======================
// liquidity/wallet/send-sheet.js; the connected wallet signs and sends, the page only builds and checks
state.sendSheet = createSendSheet({
    root: document.getElementById('send-sheet'),
    web3: window.solanaWeb3,
    tokens: window.OFID_TOKENS,
    symbols: WALLET_TOKENS,
    label: tokenLabel,
    priceUsd: (sym) => netPriceUsd(sym),
    money: (usd) => `${money(usd)} ${currentCurrency}`,
    address: () => state.connectedWallet,
    network: () => ({ name: state.network, tokens: state.netTokens }),   // Demo mode: test tokens on devnet
    connect: () => connectWallet(),
    signAndSend: (tx, opts) => ofidWallet.signAndSendTransaction(tx, opts),
    onSent: (signature) => {
        setTimeout(() => { if (state.connectedWallet) updateWalletBalances(); }, 2500);
        state.activity?.expect(signature);   // the wallet's history reads again until this send's row is there (activity.js)
    },
});

// ====================== WALLET HISTORY ======================
// liquidity/wallet/activity.js: the wallet's on-chain history (the swap server, Helius first) in a drawer, opened by the clock
// button in the address pill. The button shows once a wallet is connected; disconnecting hides it and forgets the rows.
state.activity = createActivityList({ button: document.getElementById('historyBtn'), apiUrl: getApiUrl, tokenLabel });

// ====================== EXPOSE ALL FUNCTIONS TO WINDOW ======================
window.connectWallet = connectWallet;
window.exportWalletKey = exportWalletKey;
window.disconnectWallet = disconnectWallet;

window.openModal = openModal;
window.closeModal = closeModal;
window.goToToken = goToToken;
window.goToShop = goToShop;
window.buyToken = buyToken;
window.sellToken = sellToken;
window.dismissClaimBubble = dismissClaimBubble;
window.toggleCommunityTokens = toggleCommunityTokens;
window.toggleKinnectedTokens = toggleKinnectedTokens;
window.toggleWorldwideCurrencies = toggleWorldwideCurrencies;

window.openCreateSignInModal = openCreateSignInModal;
window.closeCreateSignInModal = closeCreateSignInModal;

window.openSwap = (from, to, opts) => state.swapSheet.open(from, to, opts);   // opts.all: the main Swap button (Show all on); opts.sell: a Sell button
window.closeSwapSheet = () => state.swapSheet.close();
window.openSend = (sym) => state.sendSheet.open(sym);
window.closeSendSheet = () => state.sendSheet.close();
window.openOnOffRampModal = openOnOffRampModal;
window.closeOnOffRampModal = closeOnOffRampModal;
window.closePartnerSheet = closePartnerSheet;
window.changeCurrency = changeCurrency;
window.showTxSuccess = showTxSuccess;
window.closeTxSuccessModal = closeTxSuccessModal;
window.closeRedeemSuccessModal = closeRedeemSuccessModal;
window.scanQRCode = scanQRCode;

window.isMobileDevice = isMobileDevice;

// On-Off Ramp
window.buyFromExchange = buyFromExchange;
// The ramp sheet's second button (Buy with USDC on Get Solana, Sell for Solana on Sell USDC): USDC into SOL on the swap sheet,
// with only USDC on the left while Show all is off
window.rampSwap = () => { closeOnOffRampModal(); state.swapSheet.open('USDC', 'SOL', { sell: true }); };
window.showExchangeInfo = showExchangeInfo;
