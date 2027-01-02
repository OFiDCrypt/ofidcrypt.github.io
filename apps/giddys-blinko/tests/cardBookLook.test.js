'use strict';
// The card collection's Giddy's Cards look (Madden, Dec 29): space picture, logo, one header on every page, cards clear of the chest.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { GB } = require('./helpers');
['core/view.js', 'core/motion.js', 'view/cardBookLook.js', 'view/themeAssets.js'].forEach(f => require(path.join('..', 'src', f)));
const Look = GB.CardBookLook, V = GB.View;

function shape(extra, inset = 0, insetBottom = 0) {
  const was = [V.extra, V.inset, V.insetBottom];
  V.extra = extra; V.inset = inset; V.insetBottom = insetBottom;
  try { return Look.layout(); } finally { [V.extra, V.inset, V.insetBottom] = was; }
}

test('both pictures exist, and the logo file has the shape the layout draws it at', () => {
  const c = GB.CONFIG.cardBook.look;
  for (const f of [c.background, c.logo]) assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f);
  const webpSize = buf => { const i = buf.indexOf('VP8X'); return i < 0 ? null : { w: 1 + buf.readUIntLE(i + 12, 3), h: 1 + buf.readUIntLE(i + 15, 3) }; };
  const logo = webpSize(fs.readFileSync(path.join(__dirname, '..', c.logo)));
  if (logo) assert.ok(Math.abs(logo.h / logo.w - c.logoAspect) < 0.01, 'logoAspect matches the file');
});

test('on every screen shape: the header rows in order, two rows of cards below it, clear of the chest, and BACK at the bottom', () => {
  for (const [extra, inset, bottom] of [[0, 0, 0], [60, 0, 0], [139, 0, 0], [139, 43, 31], [260, 0, 0]]) {
    const L = shape(extra, inset, bottom), at = `${extra}/${inset}/${bottom}`;
    assert.ok(L.logo.y - L.logo.h / 2 >= L.top + 8, at + ': logo below the top edge (and a notch)');
    assert.ok(L.logo.y + L.logo.h / 2 < L.series - 8 && L.series < L.dots && L.dots < L.page && L.page < L.hint && L.hint < L.headBottom, at + ': header rows in order');
    assert.ok(L.rows[0] >= L.headBottom, at + ': first row under the header');
    assert.ok(L.card.h >= 120 && L.card.h <= 144, at + ': cards ' + L.card.h + ' tall, never smaller than 120 nor larger than before');
    const rowsEnd = L.rows[1] + L.card.h + L.labels.room;
    assert.ok(rowsEnd <= L.chestTop, at + ': the second row and its labels end above the chest');
    assert.ok(L.back + 26 <= L.bottom, at + ': BACK inside the usable screen');
    assert.ok(rowsEnd < L.back - 26, at + ': cards above BACK');
    // the picture covers the whole visible screen, with the chest fully on it (right edges together)
    assert.ok(L.art.x <= 0 && L.art.x + L.art.w >= GB.CONFIG.width - 0.01, at + ': covers the width');
    assert.ok(L.art.y <= -extra / 2 + 0.01 && L.art.y + L.art.h >= GB.CONFIG.height + extra / 2 - 0.01, at + ': covers the height');
  }
  const phone = shape(139), plain = shape(0);
  assert.equal(phone.card.h, 144, 'an iPhone in Safari keeps the full-size cards');
  assert.ok(phone.rows[0] - phone.headBottom >= 10, 'and gets room under the header (Madden: the mockup\'s cards sat too high)');
  assert.equal(plain.back, 600, 'the plain 640 frame keeps BACK where it was (within 4)');
});

test('switched off, nothing of the look is used and nothing loads', () => {
  const c = GB.CONFIG.cardBook.look;
  c.enabled = false;
  try {
    assert.equal(Look.on(), false);
    let asked = false; const saved = GB.ThemeAssets.fetch; GB.ThemeAssets.fetch = () => { asked = true; };
    try { Look.load({}, ok => assert.equal(ok, false)); } finally { GB.ThemeAssets.fetch = saved; }
    assert.equal(asked, false);
  } finally { c.enabled = true; }
});

test('a fetch that finds the loader busy waits for it, then loads its own pictures (the boost cards stayed blank on an iPhone, Dec 29)', () => {
  const have = new Set(), handlers = {}, added = [];
  let busy = true;
  const load = {
    isLoading: () => busy,
    once(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); },
    on() {}, off() {},
    image(key) { added.push(key); },
    start() { busy = true; },
  };
  const fire = () => { busy = false; const list = handlers.complete || []; handlers.complete = []; list.forEach(fn => fn()); };
  const scene = { load, textures: { exists: k => have.has(k) } };
  let result = null;
  GB.ThemeAssets.fetch(scene, [{ key: 'a', path: 'a' }], ok => { result = ok; });
  assert.deepEqual(added, [], 'nothing is added to a load already under way');
  fire();                              // the other load ends: now ours is added and started
  assert.deepEqual(added, ['a']);
  have.add('a'); fire();
  assert.equal(result, true, 'done once its own picture is here');
  // a load that ends without the picture and without an error is asked once more
  const added2 = added.length; result = null;
  GB.ThemeAssets.fetch(scene, [{ key: 'b', path: 'b' }], ok => { result = ok; });
  fire();                              // complete, but 'b' never arrived
  assert.equal(added.length, added2 + 2, 'asked again');
  have.add('b'); fire();
  assert.equal(result, true);
});

// Jan 2 2027 (Tokin: new cards stayed empty frames until he reloaded): a failed download is asked for again after a pause, twice, before done(false)
test('a picture that fails to download is asked for again after a pause, and the page gets it', () => {
  const have = new Set(), handlers = {}, added = [], waits = [];
  let onError = null;
  const load = {
    isLoading: () => false,
    once(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); },
    on(ev, fn) { if (ev === 'loaderror') onError = fn; }, off() { onError = null; },
    image(key) { added.push(key); },
    start() {},
  };
  const complete = () => { const list = handlers.complete || []; handlers.complete = []; list.forEach(fn => fn()); };
  const scene = { load, textures: { exists: k => have.has(k) }, time: { delayedCall: (ms, fn) => waits.push({ ms, fn }) } };
  let result = null;
  GB.ThemeAssets.fetch(scene, [{ key: 'c', path: 'c' }], ok => { result = ok; });
  onError(); complete();                             // the first download fails
  assert.equal(result, null, 'not given up yet');
  assert.equal(waits.length, 1, 'a pause before asking again');
  waits.shift().fn();
  assert.deepEqual(added, ['c', 'c'], 'asked again');
  have.add('c'); complete();
  assert.equal(result, true, 'done once it arrives');
  // three failures in a row: done(false), so the blank face stays rather than waiting for ever
  result = null;
  GB.ThemeAssets.fetch(scene, [{ key: 'd', path: 'd' }], ok => { result = ok; });
  for (let i = 0; i < 3; i++) { onError(); complete(); if (waits.length) waits.shift().fn(); }
  assert.equal(result, false);
});

test('the Account drawer counts cards as the CARDS button and the collection do: holding an Original never reads 9 of 8 (Madden, Dec 29)', () => {
  require(path.join('..', 'src', 'view', 'cardBook.js'));
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'view', 'accountScreen.js'), 'utf8');
  assert.match(src, /GB\.cardCount\(have\)/, 'the drawer uses the shared count');
  const all = {}; GB.CONFIG.card.kinds.forEach(k => { all[k.id] = 1; });
  const gold = GB.CONFIG.card.walletKinds[0].id;
  assert.deepEqual(GB.cardCount({ ...all, [gold]: 1 }), { have: 9, total: 9 }, 'every card plus Golden Giddy: 9 of 9');
  assert.deepEqual(GB.cardCount({ 'hero-giddy': 1, [gold]: 1 }), { have: 2, total: 9 });
  assert.deepEqual(GB.cardCount({ 'hero-giddy': 1, 'emote-0001': 3 }), { have: 1, total: 8 }, 'looks-only cards never count');
});

test('fading in a picture made invisible shows it fully, with motion on or off (the late card faces stayed blank, Dec 29)', () => {
  const mk = () => { const o = { alpha: 0, setAlpha(v) { o.alpha = v; return o; } }; return o; };
  const off = mk(), on = mk(), saved = GB.Motion.on;
  try {
    GB.Motion.on = () => false;
    GB.ThemeAssets.fadeIn({}, [off]);
    assert.equal(off.alpha, 1, 'motion off: shown at once');
    GB.Motion.on = () => true;
    let tw = null;
    GB.ThemeAssets.fadeIn({ tweens: { add: t => { tw = t; } } }, [on]);
    tw.targets.t = 1; tw.onUpdate(); tw.onComplete();
    assert.equal(on.alpha, 1, 'motion on: ends fully shown');
  } finally { GB.Motion.on = saved; }
});
