// Liquidity store: the cart. Kept in this browser only, one cart per store id.

export function createCart(storeId, priceOf) {
    const key = `lq-cart-${storeId}`;
    let lines = [];
    try { lines = (JSON.parse(localStorage.getItem(key)) || []).filter((l) => priceOf(l.id) != null && l.q > 0); } catch { lines = []; }
    const listeners = new Set();
    const save = () => {
        try { localStorage.setItem(key, JSON.stringify(lines)); } catch { /* private mode */ }
        listeners.forEach((cb) => cb());
    };
    return {
        get lines() { return lines.map((l) => ({ ...l })); },
        count: () => lines.reduce((n, l) => n + l.q, 0),
        subtotal: () => lines.reduce((n, l) => n + priceOf(l.id) * l.q, 0),
        add(id, q = 1) {
            const l = lines.find((x) => x.id === id);
            if (l) l.q = Math.min(50, l.q + q); else lines.push({ id, q });
            save();
        },
        change(id, d) {
            const l = lines.find((x) => x.id === id);
            if (!l) return;
            l.q = Math.min(50, l.q + d);
            if (l.q < 1) lines = lines.filter((x) => x !== l);
            save();
        },
        clear() { lines = []; save(); },
        onChange: (cb) => listeners.add(cb),
        // Shape the order server expects
        items: () => lines.map((l) => ({ id: l.id, quantity: l.q })),
    };
}
