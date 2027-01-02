// ================================================
// assets/js/webapp/wallet/currency.js
// The wallet page's money: exchange rates, the chosen currency (CAD, USD, MXN, NGN), how a price or a
// value is written, and the price rows. Only this file changes the currency (setCurrency).
// ================================================
import { state, CARD_TOKENS, LIST_TOKENS, WALLET_TOKENS } from './state.js';

let lastTotalValue = 0;
export let currentCurrency = 'CAD';

let usdToCadRate = 1.35;
let usdToMxnRate = 18.50;
let usdToNgnRate = 1600;

export async function fetchExchangeRates() {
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

export function getConversionRate(currency) {
    switch (currency) {
        case 'CAD': return usdToCadRate;
        case 'MXN': return usdToMxnRate;
        case 'NGN': return usdToNgnRate;
        default: return 1;
    }
}

export function getCurrencySymbol(currency) {
    switch (currency) {
        case 'USD':
        case 'CAD':
        case 'MXN': return '$';
        case 'NGN': return '₦';
        default: return '$';
    }
}

export function updateCardValuePlaceholders() {
    const symbolChar = getCurrencySymbol(currentCurrency);

    CARD_TOKENS.forEach(sym => {
        const el = document.getElementById(`value-${sym}`);
        if (el) el.innerHTML = `${symbolChar}0.00`;
    });

    ['SOL', 'USDC', ...LIST_TOKENS].forEach(sym => {
        const el = document.getElementById(`value-${sym}`);
        if (el) {
            el.innerHTML = `${symbolChar}0.00 <span class="text-base">${currentCurrency}</span>`;
        }
    });
}

export function updateCommunityCurrencyLabels() {
    LIST_TOKENS.forEach(sym => {
        const el = document.getElementById(`price-currency-${sym}`);
        if (el) el.textContent = currentCurrency;
    });
}


// ====================== UPDATE PRICE DISPLAYS ======================
export function updateAllPriceDisplays() {
    const rate = getConversionRate(currentCurrency);
    const symbolChar = getCurrencySymbol(currentCurrency);

    WALLET_TOKENS.forEach(symbol => {
        renderChange(symbol);
        const priceEl = document.getElementById(`price-${symbol}`);
        if (!priceEl) return;

        const usdPrice = state.latestPrices[symbol];
        if (!usdPrice) {
            priceEl.innerText = "No Pool";
            return;
        }

        const priceStr = formatPrice(usdPrice * rate);
        if (CARD_TOKENS.includes(symbol)) {
            priceEl.innerHTML = `
                <span class="block">${symbolChar}${priceStr}</span>
                <span class="text-sm text-zinc-500 font-medium tracking-widest">${currentCurrency}</span>
            `;
        } else {
            priceEl.innerText = `${symbolChar}${priceStr}`;
        }
    });
    state.swapSheet?.refresh();
}

// Whole cents from a cent up; smaller prices with 3 significant digits written out in full
// (DUNO's 0.0000000741 rather than 0.000000)
export function formatPrice(value) {
    if (value >= 1) return value.toFixed(2);
    if (value >= 0.01) return value.toFixed(4);
    return value.toFixed(Math.min(20, 2 - Math.floor(Math.log10(value))));
}

// The 24 h change beside each price: green when up, red when down, a dash when no source has one
export function renderChange(symbol) {
    const el = document.getElementById(`change-${symbol}`);
    if (!el) return;
    const change = state.latestChanges[symbol];
    el.classList.remove('up', 'down');
    if (typeof change !== 'number') {
        el.textContent = '–';
        el.title = 'No 24 h change from the price sources yet';
        return;
    }
    const shown = Number(change.toFixed(2)) || 0; // so a tiny drop reads 0.00%, not -0.00%
    el.textContent = `${shown > 0 ? '+' : ''}${shown.toFixed(2)}%`;
    el.title = 'Change in the last 24 hours';
    if (shown > 0) el.classList.add('up');
    else if (shown < 0) el.classList.add('down');
}

// ====================== NUMBER FORMAT ======================
/** A held amount for a token card's I hold: grouped, and cut (never rounded up) to fewer decimals as it grows, so a long one
    fits beside Value (Madden, Jan 2): 3 decimals under 1,000, 2 under 1,000,000, none from there. exact: the balance as text. */
export function holdAmount(exact) {
    const m = /^(\d+)(?:\.(\d+))?$/.exec(String(exact ?? '').replace(/,/g, '').trim());
    if (!m) return '0';
    const whole = m[1].replace(/^0+(?=\d)/, '');
    const keep = whole.length > 6 ? 0 : whole.length > 3 ? 2 : 3;
    const frac = (m[2] || '').slice(0, keep).replace(/0+$/, '');
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return frac ? `${grouped}.${frac}` : grouped;
}

export function formatLargeNumber(num) {
    if (num >= 1_000_000) {
        return (num / 1_000_000).toFixed(2) + "M";
    } else if (num >= 1_000) {
        return (num / 1_000).toFixed(1) + "K";
    } else {
        return num.toFixed(0);
    }
}

/** Sets the chosen currency (the page redraws itself through changeCurrency in wallet.js). */
export function setCurrency(currency) { currentCurrency = currency; }

/** A US dollar amount in the chosen currency, to the cent, with its sign: "$12.34". */
export function money(usd) {
    return `${getCurrencySymbol(currentCurrency)}${(usd * getConversionRate(currentCurrency)).toFixed(2)}`;
}
