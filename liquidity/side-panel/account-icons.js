/* ============================================================================================================================
   The account card's icons (Madden, Jan 2): the same drawings as Trip Sheet's (app-source/points.js RIB for the level ribbon,
   app-source/cards.js PEN), so the apps look alike. Plain SVG strings in currentColor; the card colours them.
     ribbon(level)   the level ribbon, the number only (no LVL)
     PEN             the pencil beside the name
     ARROW           the open and close arrow (the Pulse box's shape)
   ============================================================================================================================ */

const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function ribbon(level) {
  const n = String(level == null ? 1 : level), size = n.length > 2 ? 6.6 : 8.6;
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M15.6 15.6 17 22.6l-5-2.8-5 2.8 1.4-7"/><circle cx="12" cy="9" r="7.6"/>'
    + `<text x="12" y="${n.length > 2 ? 11.3 : 11.9}" text-anchor="middle" font-size="${size}" font-weight="800" fill="currentColor" stroke="none">${esc(n)}</text></svg>`;
}
export const PEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
export const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
