/* ================================================================
   liquidity/seller/seller-nav.js
   The seller pages on the Liquidity UI template (Jan 2, 2027: "the liquidity UI template can really come into effect here
   with the top bar, lower bar, left and right drawers"): the site's header stays on top; this adds
     - the lower nav (liquidity/tabs.css, the labelled kind): Menu, Products, Add, Store, Settings
     - the left side panel (Menu: your stores, selling and OFiDCrypt links) and the right one (Settings: account and help),
       both from liquidity/side-panel/side-panel.js, filled with the panel's shared lists (.gp-label, .gp-links)
   It draws only the frame; the page module (products.js) says what Add does and which store is open.

   mountSellerNav({ onAdd }) -> { setStores(stores, current) }
     onAdd      called when Add is tapped (the editor opens a new product)
     setStores  the account's stores (from /v1/commerce/me/stores) and the open one; fills the Menu and the Store tab
   ================================================================ */

import { createSidePanel } from '../side-panel/side-panel.js';
import { h } from '../dom.js';

const ICONS = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  products: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/>'
    + '<rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  add: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
  store: '<path d="M4 9l1.5-4.5h13L20 9M4 9h16v2a3 3 0 0 1-5.3 1.9A3 3 0 0 1 12 14a3 3 0 0 1-2.7-1.1A3 3 0 0 1 4 11V9zM5.5 13.5V20h13v-6.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8'
    + 'M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
};
const PAGE = '/pages/products';
const ACCOUNT = '/pages/signup';

/** An icon for a tab; the paths above are fixed strings of this file, never page data */
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name];
  return svg;
}
const tab = (tag, name, words, attrs) => h(tag, attrs, [icon(name), h('span', { text: words })]);
const label = (text) => h('p', { class: 'gp-label', text });
const links = (list) => h('nav', { class: 'gp-links' }, list.map(({ text, href, current }) =>
  h('a', { href, 'aria-current': current ? 'page' : null, text })));
const storeUrl = (s) => (s && s.slug && s.liveVersion ? `/pages/store?s=${encodeURIComponent(s.slug)}` : '');

export function mountSellerNav({ onAdd = () => {} } = {}) {
  let stores = [], current = null;

  const left = createSidePanel({ side: 'left', id: 'lq-side-left', title: 'Menu', lock: 'side-left', onToggle: (o) => o && paintLeft() });
  const right = createSidePanel({ side: 'right', id: 'lq-side-right', title: 'Settings', lock: 'side-right', onToggle: (o) => o && paintRight() });
  const stamp = (panel) => { panel.foot.textContent = `OFiDCrypt Commerce \u00b7 \u00a9 ${new Date().getFullYear()} OFiDCrypt`; };

  // ---------- the lower nav ----------
  const storeTab = tab('a', 'store', 'Store', { href: PAGE, 'aria-disabled': 'true', title: 'Your store, once it is published' });
  const nav = h('nav', { class: 'tabs tabs-labelled', 'aria-label': 'Selling' }, [
    tab('button', 'menu', 'Menu', { type: 'button', 'aria-controls': 'lq-side-left', 'aria-haspopup': 'dialog',
      on: { click: (e) => left.open(e.currentTarget) } }),
    tab('a', 'products', 'Products', { href: PAGE, 'aria-current': 'page' }),
    tab('button', 'add', 'Add', { type: 'button', 'aria-label': 'Add a product', on: { click: () => onAdd() } }),
    storeTab,
    tab('button', 'settings', 'Settings', { type: 'button', 'aria-controls': 'lq-side-right', 'aria-haspopup': 'dialog',
      on: { click: (e) => right.open(e.currentTarget) } }),
  ]);
  document.body.append(nav);
  // A published store opens from the Store tab; before that the tab stays put and says why
  storeTab.addEventListener('click', (e) => { if (!storeUrl(current)) e.preventDefault(); });

  // ---------- the panels (painted each time they open, so they show the store that is open now) ----------
  function paintLeft() {
    const own = stores.map((s) => ({ text: s.name || 'Your store', href: `${PAGE}?store=${encodeURIComponent(s.id)}`, current: s === current }));
    const selling = [{ text: 'Your products', href: PAGE, current: true }];
    if (storeUrl(current)) selling.push({ text: 'See your store', href: storeUrl(current) });
    selling.push({ text: 'Seller Terms', href: '/pages/seller-terms' });
    left.body.replaceChildren(
      label(stores.length > 1 ? 'Your stores' : 'Your store'), links(own.length ? own : [{ text: 'Set up a store', href: `${ACCOUNT}#store` }]),
      label('Selling'), links(selling),
      label('OFiDCrypt'), links([{ text: 'Commerce', href: '/pages/commerce' }, { text: 'Home', href: 'https://www.ofidcrypt.com/' }]),
    );
    stamp(left);
  }
  function paintRight() {
    right.body.replaceChildren(
      label('Account'), links([{ text: 'Your OFiD account and store settings', href: ACCOUNT }]),
      label('Help'), links([{ text: 'Contact us', href: '/pages/contact' }, { text: 'Docs', href: 'https://docs.ofidcrypt.com/' },
        { text: 'Privacy policy', href: 'https://www.ofidcrypt.com/docs/privacy-policy' }]),
    );
    stamp(right);
  }
  // A link inside a panel closes it on the way
  [left, right].forEach((p) => p.el.addEventListener('click', (e) => { if (e.target.closest('a[href]')) setTimeout(() => p.close(), 0); }));

  return {
    setStores(list, open) {
      stores = list || [];
      current = open || null;
      const url = storeUrl(current);
      storeTab.href = url || PAGE;
      storeTab.setAttribute('aria-disabled', url ? 'false' : 'true');
      storeTab.title = url ? 'See your store' : 'Your store, once it is published';
    },
  };
}

/* ================================================================
   End of liquidity/seller/seller-nav.js
   ================================================================ */
