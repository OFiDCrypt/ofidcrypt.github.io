/* ================================================================
   liquidity/store/product-model.js
   One product, the same way for every store (OFiDCrypt Commerce, Jan 2, 2027). The seller product editor uses it now; the
   per-store checkout (selling step 3, Giddy's Shop as an ordinary store) and the storefront can use it next, so a product means
   the same thing on every page. The server (Commerce, commerce/catalog.js) checks everything again.

     STATUS                 what each product status means to a seller, its badge (core.css), whether a shopper sees or buys it
     parsePrice(text)       "12.50", "$12.50", "1,200" -> 12.5, 12.5, 1200; anything else -> null ("12,50" is refused)
     priceText(n)           12.5 -> "$12.50 CAD"
     picsOf(product)        a product's photos as [{ src, alt, thumb }], whether they came as rows or store-file tuples
     thumbOf(pic)           the small preview if there is one, else the photo itself
     isBuyable(product)     shown in the store and not out of stock
     toBody(product)        a product in the shape Commerce saves (everything the editor doesn't change goes back as it was)
   ================================================================ */

import { money } from './format.js';

export const STATUS = Object.freeze({
  active: { label: 'In store', badge: 'badge badge-live badge-ring', shown: true, buyable: true },
  draft: { label: 'Hidden', badge: 'badge', shown: false, buyable: false },
  sold_pending: { label: 'Being bought', badge: 'badge badge-soon badge-ring', shown: true, buyable: true },
  sold: { label: 'Sold', badge: 'badge', shown: true, buyable: false },
  archived: { label: 'Removed', badge: 'badge', shown: false, buyable: false },
});

export const MAX_PRICE = 100000;   // the server's own limit (catalog.js cleanProduct)

export function parsePrice(text) {
  const t = String(text ?? '').trim().replace(/^\$\s*/, '').replace(/\s*CAD$/i, '');
  // Whole dollars with optional thousands commas, then at most two decimals after a dot
  if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t.replace(/,/g, ''));
  return n <= MAX_PRICE ? n : null;
}

export const priceText = (n) => money(n);

export function picsOf(product) {
  return (product?.pics || []).map((p) => (Array.isArray(p)
    ? { src: p[0], alt: p[1] || '', thumb: p[2] || null }
    : { src: p.src, alt: p.alt || '', thumb: p.thumb || null }));
}

export const thumbOf = (pic) => pic.thumb || pic.src;

export function isBuyable(product) {
  const s = STATUS[product?.status || 'active'];
  return !!(s && s.buyable && (product.stock == null || product.stock > 0));
}

export function toBody(p) {
  const pics = picsOf(p).map((x) => (x.thumb ? { src: x.src, alt: x.alt, thumb: x.thumb } : { src: x.src, alt: x.alt }));
  return {
    title: p.title, kind: p.kind ?? null, desc: p.desc ?? null, price: p.price, pics, stock: p.stock ?? null,
    status: p.status || 'draft', collection: p.collection ?? null, taxClass: p.taxClass ?? null, gift: p.gift ?? null,
    distributorUrl: p.distributorUrl ?? null, testOnly: p.testOnly === true, weightGrams: p.weightGrams ?? null, box: p.box ?? null,
  };
}

/* ================================================================
   End of liquidity/store/product-model.js
   ================================================================ */
