/* Shared pieces for history rows (liquidity/history/history-drawer.js callers): building elements, times, amounts, the row
   icons and the Solscan link. One copy, so the wallet's rows and the points rows read the same way. Look: history.css. */

export const SOLSCAN = "https://solscan.io/tx/";

export const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
export const shortAddr = (a) => (a && a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");

/** '+1234.5' -> '+1,234.5' (exact digits kept up to 6 decimals; never rounded up to a bigger number) */
export function amountText(text) {
  const m = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(String(text || ""));
  if (!m) return String(text || "");
  const whole = Number(m[2]).toLocaleString("en-CA");
  const frac = (m[3] || "").slice(0, 6).replace(/0+$/, "");
  return `${m[1] === "-" ? "−" : "+"}${whole}${frac ? `.${frac}` : ""}`;
}

/** An ISO time as "Dec 30, 1:45 a.m." (the year only when it isn't this year); no time yet reads "Pending" */
export function whenText(iso) {
  if (!iso) return "Pending";
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleString("en-CA", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }), hour: "numeric", minute: "2-digit" });
}

const ICONS = {
  in: '<path d="M12 4v12m0 0-5-5m5 5 5-5M5 20h14"/>',
  out: '<path d="M12 20V8m0 0-5 5m5-5 5 5M5 4h14"/>',
  swap: '<path d="M7 7h12l-4-4M17 17H5l4 4"/>',
  points: '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
  card: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6"/>',
  other: '<circle cx="12" cy="12" r="8"/>',
};
export const icon = (kind) => { const s = el("span", `hist-ic hist-ic-${kind}`); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[kind] || ICONS.other}</svg>`; return s; };

/** A "View on Solscan" link for a transaction (a plain link to solscan.io, no key); devnet rows open Solscan's devnet view */
export function solscanLink(signature, network) {
  const a = el("a", "hist-link", "View on Solscan");
  a.href = `${SOLSCAN}${encodeURIComponent(signature)}${network === "devnet" ? "?cluster=devnet" : ""}`;
  a.target = "_blank"; a.rel = "noopener";
  return a;
}

/** One row: icon, title, amounts on the right, and the time line under both (history.css lays it out, 320 px included) */
export function rowShell(kind, title, subParts, amounts) {
  const row = el("div", "hist-row");
  row.append(icon(kind));
  row.append(el("h4", null, title));
  const sub = el("div", "hist-sub");
  subParts.forEach((p, i) => { if (i) sub.append(document.createTextNode(" · ")); sub.append(typeof p === "string" ? document.createTextNode(p) : p); });
  row.append(sub);
  const val = el("div", "hist-val");
  amounts.forEach((a) => val.append(a));
  row.append(val);
  return row;
}
