// The seller product editor (pages/products.html, liquidity/seller/*, selling step 2, Jan 2, 2027): the shared product model
// reads prices the way a seller types them and refuses a comma for cents, keeps photos with their small preview, and sends back
// everything the editor doesn't change; the page loads the shared account before the editor and is kept out of search; the
// account page links to it once a store is set up. Run: node --test cloudflare/product-editor.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
// The site's package is CommonJS, so the browser modules are loaded from .mjs copies (as the other tests here do)
const dir = mkdtempSync(join(tmpdir(), 'product-model-'));
writeFileSync(join(dir, 'format.mjs'), read('liquidity/store/format.js'));
writeFileSync(join(dir, 'product-model.mjs'), read('liquidity/store/product-model.js').replace("'./format.js'", "'./format.mjs'"));
const { parsePrice, priceText, picsOf, thumbOf, isBuyable, toBody, STATUS } = await import(join(dir, 'product-model.mjs'));

test('prices read the way sellers type them', () => {
  const good = { '12': 12, '12.5': 12.5, '12.50': 12.5, '$12.50': 12.5, ' 7 ': 7, '1,200': 1200, '1,200.99': 1200.99, '0': 0, '12.50 CAD': 12.5 };
  for (const [typed, n] of Object.entries(good)) assert.equal(parsePrice(typed), n, typed);
  for (const bad of ['', 'free', '12,50', '12.505', '-3', '1,20', '100001', '1e3', null, undefined]) assert.equal(parsePrice(bad), null, String(bad));
  assert.equal(priceText(12.5), '$12.50 CAD');
});

test('photos keep their preview, from rows or store-file tuples', () => {
  const row = { pics: [{ src: 'https://c/l', alt: 'Front', thumb: 'https://c/s' }, { src: 'img/b.jpg' }] };
  assert.deepEqual(picsOf(row), [{ src: 'https://c/l', alt: 'Front', thumb: 'https://c/s' }, { src: 'img/b.jpg', alt: '', thumb: null }]);
  assert.deepEqual(picsOf({ pics: [['https://c/l', 'Front', 'https://c/s'], ['img/b.jpg', 'B']] })[1], { src: 'img/b.jpg', alt: 'B', thumb: null });
  assert.equal(thumbOf(picsOf(row)[0]), 'https://c/s');
  assert.equal(thumbOf(picsOf(row)[1]), 'img/b.jpg');
});

test('a saved product goes back whole, without its place in the list', () => {
  const p = { id: 4, title: 'Candle', price: 12.5, stock: 3, status: 'active', pics: [['https://c/l', 'A', 'https://c/s']], taxClass: 'books',
    gift: { kind: 'points', amount: 50 }, weightGrams: 300, box: { l: 10, w: 10, h: 12 }, position: 20, collection: 'signature' };
  const body = toBody(p);
  assert.equal(body.position, undefined, 'the order is its own call');
  assert.deepEqual(body.pics, [{ src: 'https://c/l', alt: 'A', thumb: 'https://c/s' }]);
  assert.deepEqual([body.taxClass, body.gift.kind, body.weightGrams, body.box.h, body.collection], ['books', 'points', 300, 12, 'signature']);
  assert.equal(toBody({ title: 'New', price: 1, pics: [] }).status, 'draft', 'a new product starts hidden');
});

test('what a shopper can buy', () => {
  assert.equal(isBuyable({ status: 'active', stock: null }), true);
  assert.equal(isBuyable({ status: 'active', stock: 0 }), false);
  assert.equal(isBuyable({ status: 'draft' }), false);
  assert.equal(isBuyable({ status: 'sold' }), false);
  assert.deepEqual(Object.keys(STATUS), ['active', 'draft', 'sold_pending', 'sold', 'archived'], 'the server\u2019s statuses');
});

test('the page, its scripts and the way in from the account page', () => {
  const page = read('pages/products.html');
  assert.match(page, /<meta name="robots" content="noindex">/);
  const order = ['/assets/js/site/servers.js', '/liquidity/account/sign-in.js', '/liquidity/account/session.js', '/liquidity/seller/products.js'];
  const at = order.map((src) => page.indexOf(`src="${src}`));
  assert.ok(at.every((n, i) => n > 0 && (i === 0 || n > at[i - 1])), 'the account loads before the editor');
  assert.match(page, /type="module" src="\/liquidity\/seller\/products\.js/);
  assert.match(page, /<div id="products" aria-live="polite">/);
  const editor = read('liquidity/seller/products.js');
  assert.match(editor, /fadeIn\(h\('img'/, 'product pictures fade in, never pop in');
  assert.doesNotMatch(editor, /innerHTML/, 'seller text is never read as HTML');
  // Jan 2 design check: the editor is made of the store's shared pieces, with no look of its own for them
  assert.match(page, /href="\/liquidity\/store\/store\.css/, 'the store\u2019s rows, heads, badges and quiet buttons');
  for (const shared of ["'ghead'", "'lines tickets'", "'line ticket ticket-in'", "'qty qty-plate'", "'linkbtn'", "'cq-choice'"]) {
    assert.ok(editor.includes(shared), shared);
  }
  const sheet = read('liquidity/seller/products.css');
  for (const gone of ['.sp-switch', '.sp-link', '.sp-move', '.sp-list', '.sp-head', '#e06666']) assert.ok(!sheet.includes(gone), gone);
  assert.equal(STATUS.active.badge, 'badge badge-live', 'the site\u2019s own status badge');
  const signup = read('liquidity/signup/signup.js');
  assert.match(signup, /var PRODUCTS = '\/pages\/products'/);
  assert.match(signup, /merchant \? '<div class="btn-row"><a class="btn btn-primary" href="' \+ PRODUCTS \+ '">Your products<\/a>/);
});

test('the editor on the Liquidity template: tickets, gold order box, grip, Publish on the right', () => {
  const page = read('pages/products.html');
  const editor = read('liquidity/seller/products.js');
  const frame = read('liquidity/seller/seller-nav.js');
  const store = read('liquidity/store/store.css');
  const core = read('liquidity/core.css');
  // the lower nav and the two side panels, from the shared pieces
  assert.match(page, /href="\/liquidity\/tabs\.css/);
  assert.match(page, /href="\/liquidity\/side-panel\/side-panel\.css/);
  assert.match(editor, /mountSellerNav\(/);
  assert.match(frame, /import \{ createSidePanel \} from '\.\.\/side-panel\/side-panel\.js'/);
  assert.match(frame, /class: 'tabs tabs-labelled'/);
  for (const side of ["side: 'left'", "side: 'right'"]) assert.ok(frame.includes(side), side);
  assert.match(read('liquidity/tabs.css'), /\.tabs a, \.tabs button \{/, 'a tab can be a button that opens a panel');
  // the order box sits in the ticket's corner; the dotted line is gone (Jan 2)
  assert.match(editor, /h\('div', \{ class: 'ticket-stub' \}/);
  assert.doesNotMatch(core + store + editor, /perf-left/);
  // the live badge is a thin gold frame everywhere on the website (Jan 2), no teal plate left
  assert.match(core, /^\.badge-live \{ --plate-ink: var\(--gold-bright\); border: 1\.5px solid var\(--gold-bright\);/m);
  assert.doesNotMatch(core, /#7ee6d6|badge-ring/);
  // the gold: one set of values in core.css, worn by the Coming soon badge and the order box
  assert.match(core, /\.badge-soon \{ --plate-ink: var\(--gold-ink\); --plate-edge: var\(--gold-edge\); --plate: var\(--gold\); \}/);
  assert.match(store, /\.qty-plate \{/);
  // phones drag by the grip; the arrows stay for keyboards and screen readers, hidden from sight only
  assert.match(editor, /class: 'qty-grip'[^\n]*'aria-hidden': 'true'/);
  assert.match(editor, /pointerdown: \(e\) => startDrag\(e, p\.id\)/);
  assert.match(store, /\.qty-plate \.qty-arrow \{ position: absolute; width: 1px;/);
  assert.match(store, /prefers-reduced-motion: reduce\) \{ \.tickets\.is-sorting/);
  // Publish is the filled button on the right of Add; Save is on the right of Cancel and Remove
  assert.match(editor, /h\('div', \{ class: 'btn-row' \}, \[add, h\('button', \{ class: 'btn btn-primary'[^\n]*text: 'Publish changes'/);
  assert.match(editor, /class: canPublish \? 'btn' : 'btn btn-primary'/);
});
