// Liquidity store: small shared helpers (money, numbers, safe text). No store data here.

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function money(value, currency = 'CAD', locale = 'en-CA') {
    return '$' + Number(value || 0).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + currency;
}

// Token amounts: enough digits to be useful, never a wall of decimals
export function amount(value, locale = 'en-CA') {
    const n = Number(value);
    if (!Number.isFinite(n)) return '';
    const digits = n >= 1000 ? 0 : n >= 1 ? 2 : 6;
    return n.toLocaleString(locale, { maximumFractionDigits: digits });
}

export const round2 = (n) => Math.round(n * 100) / 100;

// Raw token units (string) to a number, for display only
export const fromRaw = (raw, decimals) => Number(raw) / 10 ** decimals;

export const shortId = (id) => String(id || '').slice(0, 8).toUpperCase();

// Browser storage can be missing or blocked (private mode, sandboxed frames): never let that break the page
export function keep(kind, key, value) {
    try {
        const st = kind === 'session' ? sessionStorage : localStorage;
        if (value === undefined) return st.getItem(key);
        if (value === null) st.removeItem(key); else st.setItem(key, value);
    } catch { return null; }
    return null;
}
