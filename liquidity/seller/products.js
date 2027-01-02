/* ================================================================
   liquidity/seller/products.js
   The seller product editor (pages/products.html; OFiDCrypt Commerce selling step 2, Jan 2, 2027). A seller signed in with
   their OFiD account adds, edits, hides, reorders and removes the products of their own store(s): photos, title, a short
   line, description, price in CAD, stock and whether it shows in the store. Changes are saved as a draft; the store owner
   publishes them when ready (a Demo store never goes live).
   The server is OFiDCrypt Commerce (GIDDYS_SERVERS.commerce): it checks who may change a store and every value again.
   Products mean the same thing here as in the store and at checkout (liquidity/store/product-model.js).
   Looks: only the store's shared pieces (Jan 2 design check): the section head (.ghead), the cart's product rows (.lines,
   .line) as product tickets (.ticket, a card each: words on the left, photo over the order box on the right), the gold order box
   (.qty .qty-plate: arrows on computers, a drag grip on phones), the site's badges, the quiet underlined buttons (.linkbtn),
   and the Concierge request page's fields, photo tiles and choices (.cq-field, .cq-photos, .cq-choice).
   Frame: the Liquidity UI template (seller-nav.js): the header on top, the lower nav, and the Menu and Settings side panels.
   Words: each part starts with a short bold line saying what to do, then plain words (as in Trip Sheet's notes).
   Sign-in: the shared account (liquidity/account/session.js); signed out, the page points to the account page.
   ================================================================ */

import { h, fadeIn } from '../dom.js';
import { STATUS, parsePrice, priceText, picsOf, thumbOf, toBody } from '../store/product-model.js';
import { makeSizes } from './photos.js';
import { mountSellerNav } from './seller-nav.js';

const mount = document.getElementById('products');
const A = window.LiquidityAccountSession;
const MAX_PICS = 8;
const ORDER_WAIT_MS = 700;   // a few taps on Move up or down (or drags) save as one new order
const EDGE_PX = 110;          // a drag near the top or the lower nav scrolls the page

const state = { view: 'loading', stores: [], demoStores: [], store: null, draft: null, edit: null, say: null, busy: false, removeArmed: false };
let revealed = false;   // the page fades up once, when the first real view arrives, not on every redraw
let orderTimer = null;
let nav = null;        // the lower nav and side panels (seller-nav.js)

// ====================== THE SERVER ======================
const call = (method, path, body) => A.commerce(method, path, body);
const storePath = (rest = '') => `/v1/commerce/stores/${encodeURIComponent(state.store.id)}${rest}`;
function say(text, tone) { state.say = text ? { text, tone: tone || '' } : null; }
function fail(e) {
  if (e && e.status === 401) { state.view = 'signedout'; say(null); }
  else say((e && e.message) || 'Something went wrong. Try again.', 'bad');
  state.busy = false;
  draw();
}

// ====================== STEPS ======================
async function start() {
  const on = await A.ready;
  if (!on) { state.view = 'signedout'; return draw(); }
  try {
    state.stores = (await call('GET', '/v1/commerce/me/stores')).stores || [];
    // A Demo business's stores never publish (commerce/merchants.js): the page says so instead of offering Publish
    const merchant = (await call('GET', '/v1/commerce/me/merchant')).merchant;
    state.demoStores = merchant && merchant.isTest ? (merchant.stores || []).map((s) => s.id) : [];
    if (!state.stores.length) { state.view = 'nostore'; return draw(); }
    const wanted = new URLSearchParams(location.search).get('store');
    await openStore(state.stores.find((s) => s.id === wanted) || state.stores[0]);
  } catch (e) { fail(e); }
}

async function openStore(store) {
  state.store = store;
  nav?.setStores(state.stores, store);
  state.busy = true;
  draw();
  try {
    state.draft = await call('GET', storePath('/draft'));
    state.view = 'list';
    state.busy = false;
    draw();
  } catch (e) { fail(e); }
}

function products() { return (state.draft?.products || []).filter((p) => !p.testOnly); }
const shown = () => products().filter((p) => p.status !== 'archived');
const removed = () => products().filter((p) => p.status === 'archived');

function editProduct(p) {
  state.edit = p ? { ...p, pics: picsOf(p) } : { title: '', kind: '', desc: '', price: null, stock: null, status: 'draft', pics: [] };
  state.view = 'edit';
  state.removeArmed = false;
  say(null);
  draw();
  scrollTo({ top: mount.getBoundingClientRect().top + scrollY - 90, behavior: 'smooth' });
}

/** Reads the form into the product being edited; a wrong value names itself instead */
function fromForm(form) {
  const p = state.edit;
  const price = parsePrice(form.elements.price.value);
  if (price === null) throw { message: 'Add a price in dollars, like 12 or 12.50. Use a dot for cents.' };
  const stockText = form.elements.stock.value.trim();
  if (stockText && !/^\d{1,6}$/.test(stockText)) throw { message: 'Stock is a whole number, or leave it empty if you don\u2019t count it.' };
  const collection = form.elements.collection ? form.elements.collection.value || null : p.collection ?? null;
  // The switch sets Hidden or In your store; Put back brings a removed product back hidden; Sold stays as it is
  const archivedNow = p.status === 'archived' ? 'draft' : p.status;
  const shownNow = form.elements.shown ? form.elements.shown.value : archivedNow;   // the two choices: In my store or Hidden for now
  const title = form.elements.title.value.trim();
  const pics = p.pics.map((x) => ({ ...x, alt: x.alt || title }));
  return { ...p, pics, title, kind: form.elements.kind.value.trim() || null,
    desc: form.elements.desc.value.trim() || null, price, stock: stockText ? Number(stockText) : null, collection, status: shownNow };
}

async function save(form) {
  let next;
  try { next = fromForm(form); } catch (e) { say(e.message, 'bad'); return draw(); }
  state.busy = true;
  draw();
  try {
    const isNew = !next.id;
    await call(isNew ? 'POST' : 'PUT', storePath(isNew ? '/products' : `/products/${next.id}`), toBody(next));
    state.draft = await call('GET', storePath('/draft'));
    state.view = 'list';
    state.busy = false;
    say(next.status === 'active' ? 'Saved. It shows in your store after you publish.' : 'Saved as hidden.');
    draw();
  } catch (e) { fail(e); }
}

async function remove() {
  if (!state.removeArmed) { state.removeArmed = true; return draw(); }
  state.busy = true;
  draw();
  try {
    await call('DELETE', storePath(`/products/${state.edit.id}`));
    state.draft = await call('GET', storePath('/draft'));
    state.view = 'list';
    state.busy = false;
    say('Removed. Past orders keep it, and you can put it back from Removed.');
    draw();
  } catch (e) { fail(e); }
}

// ---------- photos: two sizes made here, sent one photo at a time ----------
async function addPhotos(files) {
  const room = MAX_PICS - state.edit.pics.length;
  const list = [...files].slice(0, Math.max(0, room));
  if (!list.length) { say(`A product can have ${MAX_PICS} photos.`, 'bad'); return draw(); }
  state.busy = true;
  try {
    for (const [i, file] of list.entries()) {
      say(`Adding photo ${i + 1} of ${list.length}\u2026`);
      draw();
      const made = await call('POST', storePath('/media'), await makeSizes(file));
      state.edit.pics.push({ src: made.src, thumb: made.thumb, alt: state.edit.title || '' });
    }
    say(list.length === 1 ? 'Photo added. Save to keep it.' : `${list.length} photos added. Save to keep them.`);
    state.busy = false;
    draw();
  } catch (e) { fail(e); }
}
function movePic(i, to) {
  const pics = state.edit.pics;
  pics.splice(to, 0, pics.splice(i, 1)[0]);
  draw();
}

// ---------- the order products show in ----------
/** Moves a product one place up (-1) or down (1): the arrows */
function move(id, by) {
  const at = shown().findIndex((p) => p.id === id);
  if (moveTo(id, at + by)) mount.querySelector(`[data-move="${id}:${by}"]`)?.focus();
}
/** Puts a product at a place in the store order and saves the new order a moment later; false when nothing moved */
function moveTo(id, to) {
  const list = state.draft.products;
  const live = shown();
  const at = live.findIndex((p) => p.id === id);
  if (at < 0 || to < 0 || to >= live.length || to === at) return false;
  live.splice(to, 0, live.splice(at, 1)[0]);
  state.draft.products = [...live, ...list.filter((p) => !live.includes(p))];
  draw();
  clearTimeout(orderTimer);
  orderTimer = setTimeout(() => {
    call('PUT', storePath('/products/order'), { ids: live.map((p) => p.id) })
      .then(() => { say('New order saved.'); draw(); }, fail);
  }, ORDER_WAIT_MS);
  return true;
}

// ---------- dragging a product by its grip (phones; Trip Sheet's grips) ----------
// The ticket follows the finger; the others slide to make room. Let go and it takes that place (moveTo saves it).
function startDrag(e, id) {
  if (state.busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const grip = e.currentTarget, row = grip.closest('.ticket'), box = row.parentElement;
  const rows = [...box.children], from = rows.indexOf(row);
  const gap = parseFloat(getComputedStyle(box).rowGap) || 0;
  const mids = rows.map((r) => r.offsetTop + r.offsetHeight / 2);   // each ticket's middle, before anything moves
  const step = row.offsetHeight + gap;                              // how far the others slide to make room
  const y0 = e.clientY, sc0 = scrollY;
  let cy = e.clientY, to = from, raf = 0;
  e.preventDefault();
  try { grip.setPointerCapture(e.pointerId); } catch (x) { /* an old browser drags without capture */ }
  row.classList.add('is-dragging');
  box.classList.add('is-sorting');

  function place() {
    const dy = cy - y0 + (scrollY - sc0);
    row.style.transform = `translateY(${dy}px)`;
    const mid = mids[from] + dy;
    to = from;
    mids.forEach((m, i) => { if (i < from && mid < m) to = Math.min(to, i); if (i > from && mid > m) to = Math.max(to, i); });
    rows.forEach((r, i) => {
      if (r === row) return;
      const shift = from < to && i > from && i <= to ? -step : to < from && i >= to && i < from ? step : 0;
      r.style.transform = shift ? `translateY(${shift}px)` : '';
    });
  }
  function edgeScroll() {   // near the top of the screen or the lower nav, the page scrolls along
    const v = cy < EDGE_PX ? -Math.ceil((EDGE_PX - cy) / 8) : cy > innerHeight - EDGE_PX ? Math.ceil((cy - innerHeight + EDGE_PX) / 8) : 0;
    if (v) { scrollBy(0, v); place(); }
    raf = requestAnimationFrame(edgeScroll);
  }
  const onMove = (ev) => { cy = ev.clientY; place(); };
  const onEnd = (ev) => {
    cancelAnimationFrame(raf);
    grip.removeEventListener('pointermove', onMove);
    grip.removeEventListener('pointerup', onEnd);
    grip.removeEventListener('pointercancel', onEnd);
    rows.forEach((r) => { r.style.transform = ''; });
    row.classList.remove('is-dragging');
    box.classList.remove('is-sorting');
    if (ev.type === 'pointerup') moveTo(id, to);
  };
  grip.addEventListener('pointermove', onMove);
  grip.addEventListener('pointerup', onEnd);
  grip.addEventListener('pointercancel', onEnd);
  raf = requestAnimationFrame(edgeScroll);
}

async function publish() {
  state.busy = true;
  draw();
  try {
    const r = await call('POST', storePath('/publish'), { note: 'Products' });
    state.draft.liveVersion = r.version;
    state.busy = false;
    say('Published. Your store shows these products now.');
    draw();
  } catch (e) { fail(e); }
}

// ====================== DRAWING ======================
const sayBox = () => (state.say ? h('p', { class: 'cq-say', 'data-tone': state.say.tone, role: 'status', text: state.say.text }) : null);
const field = (label, input, hint) => h('label', { class: 'cq-field' }, [h('span', { text: label }), input, hint ? h('small', { text: hint }) : null]);
function statusTag(status) {
  const s = STATUS[status] || STATUS.draft;
  return h('span', { class: s.badge, text: s.label });
}
function picture(pic, cls) {
  return fadeIn(h('img', { class: cls, src: thumbOf(pic), alt: '', loading: 'lazy', decoding: 'async', width: '96', height: '96' }));
}

function viewLoading() {
  return h('div', { class: 'card lq-loader lq-loader--holo-pass', 'aria-label': 'Loading your products' }, [
    h('span', { class: 'lq-ph', style: 'height: 28px; width: 45%' }),
    ...[1, 2, 3].map(() => h('span', { class: 'lq-ph', style: 'height: 64px' })),
  ]);
}
function viewSignedOut() {
  return h('div', { class: 'card' }, [
    h('h2', { text: 'Sign in to add products' }),
    h('p', { class: 'muted', text: 'Use your OFiD account, the same one as Giddy\u2019s and Concierge. We email you a code, no password.' }),
    h('div', { class: 'row' }, [h('a', { class: 'btn btn-primary', href: '/pages/signup', text: 'Sign in' })]),
  ]);
}
function viewNoStore() {
  return h('div', { class: 'card' }, [
    h('h2', { text: 'Set up your store first' }),
    h('p', { class: 'muted', text: 'Products belong to a store. Setting one up takes a few minutes and starts free.' }),
    h('div', { class: 'row' }, [h('a', { class: 'btn btn-primary', href: '/pages/signup#store', text: 'Set up a store' })]),
  ]);
}

// The store's name and where it stands; with several stores, Menu (seller-nav.js) switches between them
function storeHead() {
  const s = state.store;
  return h('div', { class: 'ghead' }, [h('div', {}, [h('h2', { text: s.name || 'Your store' }), h('p', { text: headLine() })])]);
}
/** A short bold line saying what to do, then plain words (Trip Sheet's style for notes over two lines) */
const guide = (bold, rest) => h('p', { class: 'muted' }, [h('strong', { text: bold }), rest ? ` ${rest}` : null]);
function headLine() {
  const n = shown().length;
  const live = state.draft.liveVersion ? 'Publish to show your changes.' : 'Not published yet.';
  return `${n} product${n === 1 ? '' : 's'}. ${state.draft.role === 'owner' ? live : 'The store owner publishes changes.'}`;
}

// A product is a ticket (store.css .ticket on the cart's .line): title, price and, at the bottom, status on the left; the
// photo on the right with, in store order, the gold order box under it: Move up, the place number, Move down, and the grip
// that phones show in place of the arrows (the arrows stay for keyboards and screen readers)
const NO_PHOTO = '/brands/ofidcrypt/media/ofidcrypt-logo.webp';
const GRIP_DOTS = [4, 9, 14].flatMap((y) => [4, 9, 14].map((x) => [x, y]));   // Trip Sheet's 3 x 3 dots
function gripIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ width: '18', height: '18', viewBox: '0 0 18 18', fill: 'currentColor', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  for (const [cx, cy] of GRIP_DOTS) {
    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.setAttribute('r', '1.7');
    svg.appendChild(dot);
  }
  return svg;
}
function productRow(p, i, list) {
  const pics = picsOf(p);
  const stock = p.stock == null ? '' : ` \u00b7 ${p.stock} in stock`;
  const photo = pics.length ? picture(pics[0], '') : fadeIn(h('img', { src: NO_PHOTO, alt: 'No photo yet', width: '88', height: '88' }));
  return h('div', { class: 'line ticket ticket-in', role: 'listitem' }, [
    photo,
    h('div', {}, [
      h('h4', { text: p.title }),
      h('div', { class: 'sub', text: priceText(p.price) + stock }),
      h('div', { class: 'row' }, [statusTag(p.status),
        h('button', { class: 'linkbtn', type: 'button', 'aria-label': `Edit ${p.title}`, text: 'Edit', on: { click: () => editProduct(p) } })]),
    ]),
    list ? h('div', { class: 'ticket-stub' }, [h('div', { class: 'qty qty-plate' }, [
      h('button', { class: 'qty-arrow', type: 'button', 'data-move': `${p.id}:-1`, 'aria-label': `Move ${p.title} up`,
        disabled: i === 0 || state.busy, text: '\u2191', on: { click: () => move(p.id, -1) } }),
      h('b', { text: String(i + 1), 'aria-label': `Place ${i + 1}` }),
      h('button', { class: 'qty-arrow', type: 'button', 'data-move': `${p.id}:1`, 'aria-label': `Move ${p.title} down`,
        disabled: i === list.length - 1 || state.busy, text: '\u2193', on: { click: () => move(p.id, 1) } }),
      list.length > 1 ? h('button', { class: 'qty-grip', type: 'button', tabindex: '-1', 'aria-hidden': 'true', title: 'Hold and drag to move',
        on: { pointerdown: (e) => startDrag(e, p.id) } }, [gripIcon()]) : null,
    ])]) : null,
  ]);
}

function viewList() {
  const live = shown(), gone = removed(), owner = state.draft.role === 'owner';
  const demo = state.demoStores.includes(state.store.id);
  const canPublish = owner && !demo;
  const add = h('button', { class: canPublish ? 'btn' : 'btn btn-primary', type: 'button', disabled: state.busy, text: 'Add product',
    on: { click: () => editProduct(null) } });
  // Publish is the main step, so it is the filled button, on the right (Jan 2: "publish changes should go on the right")
  const buttons = canPublish
    ? h('div', { class: 'btn-row' }, [add, h('button', { class: 'btn btn-primary', type: 'button', disabled: state.busy, text: 'Publish changes',
      on: { click: publish } })])
    : h('div', { class: 'row' }, [add]);
  return h('div', { class: 'card' }, [
    storeHead(),
    buttons,
    demo ? guide('This is a Demo store.', 'Try everything here; it never goes live.') : null,
    live.length
      ? guide('Shoppers see your products in this order.', 'Move one with its arrows, or drag its dots on a phone. Tap Edit to change it.')
      : guide('Add your first product.', 'A photo, a title and a price are all it needs.'),
    live.length
      ? h('div', { class: 'lines tickets', role: 'list', 'aria-label': 'Your products, in store order' }, live.map((p, i) => productRow(p, i, live)))
      : null,
    gone.length ? h('details', {}, [
      h('summary', { text: `Removed (${gone.length})` }),
      h('div', { class: 'lines tickets', role: 'list' }, gone.map((p, i) => productRow(p, i, null))),
    ]) : null,
  ]);
}

function photoGrid(p) {
  const tiles = p.pics.map((pic, i) => h('div', { class: 'cq-photo' }, [
    picture(pic, ''),
    i === 0 ? h('span', { class: 'sp-cover', text: 'Cover' }) : null,
    h('button', { type: 'button', text: 'Remove', 'aria-label': `Remove photo ${i + 1}`,
      on: { click: () => { p.pics.splice(i, 1); draw(); } } }),
    i > 0 ? h('button', { type: 'button', class: 'sp-first', text: 'Make cover', 'aria-label': `Make photo ${i + 1} the cover`,
      on: { click: () => movePic(i, 0) } }) : null,
  ]));
  if (p.pics.length < MAX_PICS)
    tiles.push(h('label', { class: 'cq-add' }, ['Add photos',
      h('input', { type: 'file', accept: 'image/*', multiple: true, disabled: state.busy, on: { change: (e) => addPhotos(e.target.files) } })]));
  return h('div', { class: 'cq-photos' }, tiles);
}

function viewEdit() {
  const p = state.edit, cols = state.draft.collections || [];
  const canSwitch = ['draft', 'active'].includes(p.status);
  const priceBox = h('input', { type: 'text', name: 'price', inputmode: 'decimal', autocomplete: 'off', required: true,
    value: p.price == null ? '' : String(p.price), placeholder: '12.50' });
  return h('form', { class: 'card', novalidate: true, on: { submit: (e) => { e.preventDefault(); save(e.target); } } }, [
    h('div', { class: 'ghead' }, [h('h2', { text: p.id ? 'Edit product' : 'New product' }), statusTag(p.status)]),
    guide('Add photos first.', 'The first one is the cover. Up to 8, taken in good light.'),
    photoGrid(p),
    guide('Then the words and the price.', 'The title and the price are all a product needs; the rest helps shoppers choose.'),
    field('Title', h('input', { type: 'text', name: 'title', maxlength: '120', required: true, value: p.title || '', placeholder: 'Hand-poured soy candle' })),
    field('Short line', h('input', { type: 'text', name: 'kind', maxlength: '60', value: p.kind || '', placeholder: 'Lavender, 8 oz' }),
      'Optional. Shows under the title.'),
    field('Description', h('textarea', { name: 'desc', maxlength: '4000', text: p.desc || '', placeholder: 'Size, materials, care' })),
    h('div', { class: 'cq-two' }, [
      field('Price (CAD)', priceBox, 'Taxes and postage are added at checkout.'),
      field('Stock', h('input', { type: 'number', name: 'stock', min: '0', step: '1', inputmode: 'numeric', value: p.stock == null ? '' : String(p.stock) }),
        'Leave empty if you don\u2019t count it.'),
    ]),
    cols.length ? field('Collection', h('select', { name: 'collection' }, [h('option', { value: '', text: 'None' })]
      .concat(cols.map((c) => h('option', { value: c.id, text: c.title, selected: c.id === p.collection }))))) : null,
    canSwitch ? h('fieldset', { class: 'cq-choice' }, [h('legend', { text: 'Show it in your store?' }),
      h('label', {}, [h('input', { type: 'radio', name: 'shown', value: 'active', checked: p.status === 'active' }), 'In my store']),
      h('label', {}, [h('input', { type: 'radio', name: 'shown', value: 'draft', checked: p.status !== 'active' }), 'Hidden for now']),
    ]) : h('p', { class: 'muted', text: `This product is ${STATUS[p.status].label.toLowerCase()}.` }),
    // The quiet choices on the left, Save filled on the right, as on the list (Jan 2: the main step on the right)
    h('div', { class: 'btn-row' }, [
      h('div', { class: 'row' }, [
        h('button', { class: 'linkbtn', type: 'button', text: 'Cancel', on: { click: () => { state.view = 'list'; say(null); draw(); } } }),
        p.id && p.status !== 'archived' ? h('button', { class: 'linkbtn', type: 'button', disabled: state.busy,
          text: state.removeArmed ? 'Tap again to remove' : 'Remove', on: { click: remove } }) : null,
      ]),
      h('button', { class: 'btn btn-primary', type: 'submit', disabled: state.busy, text: p.status === 'archived' ? 'Put back' : 'Save' }),
    ]),
  ]);
}

function draw() {
  const views = { loading: viewLoading, signedout: viewSignedOut, nostore: viewNoStore, list: viewList, edit: viewEdit };
  const body = views[state.view]();
  const reveal = !revealed && state.view !== 'loading';
  if (reveal) revealed = true;
  mount.replaceChildren(h('div', { class: reveal ? 'cq sp lq-reveal' : 'cq sp', 'aria-busy': state.busy ? 'true' : 'false' }, [sayBox(), body]));
}

if (mount && A) {
  // Add in the lower nav: the new-product form once a store is open, otherwise the way to set one up
  nav = mountSellerNav({ onAdd: () => (state.store && state.draft ? editProduct(null) : location.assign('/pages/signup#store')) });
  draw();
  start();
  A.onChange((on) => { if (!on) { state.view = 'signedout'; draw(); } });
}

/* ================================================================
   End of liquidity/seller/products.js
   ================================================================ */
