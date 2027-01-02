/* ================================================================
   liquidity/seller/products.js
   The seller product editor (pages/products.html; OFiDCrypt Commerce selling step 2, Jan 2, 2027). A seller signed in with
   their OFiD account adds, edits, hides, reorders and removes the products of their own store(s): photos, title, a short
   line, description, price in CAD, stock and whether it shows in the store. Changes are saved as a draft; the store owner
   publishes them when ready (a Demo store never goes live).
   The server is OFiDCrypt Commerce (GIDDYS_SERVERS.commerce): it checks who may change a store and every value again.
   Products mean the same thing here as in the store and at checkout (liquidity/store/product-model.js).
   Looks: only the store's shared pieces (Jan 2 design check): the section head (.ghead), the cart's product rows (.lines,
   .line, .qty for the order), the site's badges, the quiet underlined buttons (.linkbtn), and the Concierge request page's
   fields, photo tiles and choices (.cq-field, .cq-photos, .cq-choice). Pages use square fields; only the setup card leans.
   Sign-in: the shared account (liquidity/account/session.js); signed out, the page points to the account page.
   ================================================================ */

import { h, fadeIn } from '../dom.js';
import { STATUS, parsePrice, priceText, picsOf, thumbOf, toBody } from '../store/product-model.js';
import { makeSizes } from './photos.js';

const mount = document.getElementById('products');
const A = window.LiquidityAccountSession;
const MAX_PICS = 8;
const ORDER_WAIT_MS = 700;   // a few taps on Move up or down save as one new order

const state = { view: 'loading', stores: [], demoStores: [], store: null, draft: null, edit: null, say: null, busy: false, removeArmed: false };
let revealed = false;   // the page fades up once, when the first real view arrives, not on every redraw
let orderTimer = null;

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
function move(id, by) {
  const list = state.draft.products;
  const live = shown();
  const at = live.findIndex((p) => p.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= live.length) return;
  [live[at], live[to]] = [live[to], live[at]];
  state.draft.products = [...live, ...list.filter((p) => !live.includes(p))];
  draw();
  mount.querySelector(`[data-move="${id}:${by}"]`)?.focus();
  clearTimeout(orderTimer);
  orderTimer = setTimeout(() => {
    call('PUT', storePath('/products/order'), { ids: live.map((p) => p.id) })
      .then(() => { say('New order saved.'); draw(); }, fail);
  }, ORDER_WAIT_MS);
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

function storeHead() {
  const s = state.store;
  const pick = state.stores.length > 1
    ? field('Store', h('select', { name: 'store', on: { change: (e) => openStore(state.stores.find((x) => x.id === e.target.value)) } },
      state.stores.map((x) => h('option', { value: x.id, text: x.name, selected: x.id === s.id }))))
    : null;
  return h('div', {}, [h('div', { class: 'ghead' }, [h('div', {}, [h('h2', { text: s.name || 'Your store' }), h('p', { text: headLine() })])]), pick]);
}
function headLine() {
  const n = shown().length;
  const live = state.draft.liveVersion ? 'Publish to show your changes.' : 'Not published yet.';
  return `${n} product${n === 1 ? '' : 's'}. ${state.draft.role === 'owner' ? live : 'The store owner publishes changes.'}`;
}

// A product row is the cart's row (store.css .line): photo, title with price and status, and, in store order, the cart's
// quantity box (.qty) holding Move up, the place number and Move down
const NO_PHOTO = '/brands/ofidcrypt/media/ofidcrypt-logo.webp';
function productRow(p, i, list) {
  const pics = picsOf(p);
  const stock = p.stock == null ? '' : ` \u00b7 ${p.stock} in stock`;
  const photo = pics.length ? picture(pics[0], '') : fadeIn(h('img', { src: NO_PHOTO, alt: 'No photo yet', width: '52', height: '52' }));
  return h('div', { class: 'line', role: 'listitem' }, [
    photo,
    h('div', {}, [
      h('h4', { text: p.title }),
      h('div', { class: 'sub', text: priceText(p.price) + stock }),
      h('div', { class: 'row' }, [statusTag(p.status),
        h('button', { class: 'linkbtn', type: 'button', 'aria-label': `Edit ${p.title}`, text: 'Edit', on: { click: () => editProduct(p) } })]),
    ]),
    list ? h('div', { class: 'qty qty-plate' }, [
      h('button', { type: 'button', 'data-move': `${p.id}:-1`, 'aria-label': `Move ${p.title} up`, disabled: i === 0 || state.busy,
        text: '\u2191', on: { click: () => move(p.id, -1) } }),
      h('b', { text: String(i + 1) }),
      h('button', { type: 'button', 'data-move': `${p.id}:1`, 'aria-label': `Move ${p.title} down`, disabled: i === list.length - 1 || state.busy,
        text: '\u2193', on: { click: () => move(p.id, 1) } }),
    ]) : null,
  ]);
}

function viewList() {
  const live = shown(), gone = removed(), owner = state.draft.role === 'owner';
  const demo = state.demoStores.includes(state.store.id);
  return h('div', { class: 'card' }, [
    storeHead(),
    h('div', { class: 'row' }, [
      h('button', { class: 'btn btn-primary', type: 'button', disabled: state.busy, text: 'Add a product', on: { click: () => editProduct(null) } }),
      owner && !demo ? h('button', { class: 'btn', type: 'button', disabled: state.busy, text: 'Publish changes', on: { click: publish } }) : null,
    ]),
    demo ? h('p', { class: 'muted', text: 'This is a Demo store. Try everything here; it never goes live.' }) : null,
    live.length
      ? h('div', { class: 'lines', role: 'list', 'aria-label': 'Your products, in store order' }, live.map((p, i) => productRow(p, i, live)))
      : h('p', { class: 'muted', text: 'No products yet. Add your first one.' }),
    gone.length ? h('details', {}, [
      h('summary', { text: `Removed (${gone.length})` }),
      h('div', { class: 'lines', role: 'list' }, gone.map((p, i) => productRow(p, i, null))),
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
    photoGrid(p),
    h('p', { class: 'muted', text: 'The first photo is the cover. Up to 8, taken in good light.' }),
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
    h('div', { class: 'row' }, [
      h('button', { class: 'btn btn-primary', type: 'submit', disabled: state.busy, text: p.status === 'archived' ? 'Put back' : 'Save' }),
      h('button', { class: 'linkbtn', type: 'button', text: 'Cancel', on: { click: () => { state.view = 'list'; say(null); draw(); } } }),
      p.id && p.status !== 'archived' ? h('button', { class: 'linkbtn', type: 'button', disabled: state.busy,
        text: state.removeArmed ? 'Tap again to remove' : 'Remove', on: { click: remove } }) : null,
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
  draw();
  start();
  A.onChange((on) => { if (!on) { state.view = 'signedout'; draw(); } });
}

/* ================================================================
   End of liquidity/seller/products.js
   ================================================================ */
