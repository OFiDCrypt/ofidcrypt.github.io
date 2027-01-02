'use strict';
// The level builder page (builder/): its placement rules, its kit of looks, and the one game hook it uses (theme bar and spike pictures drawn at 1/4).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { GB } = require('./helpers');

['themes/default.js', 'themes/buster.js', 'themes/rex.js', 'themes/giddy.js', 'view/textureFactory.js', 'view/worldView.js'].forEach(f => require(path.join('..', 'src', f)));
const root = path.join(__dirname, '..');
const RULES = require('../builder/js/rules.js');
const KIT = require('../builder/js/kit.js');
const RANDOM = require('../builder/js/random.js');
const CFG = GB.CONFIG;
const level1 = () => JSON.parse(JSON.stringify(GB.levels.level1));
const rulesOf = lv => RULES.check(lv, CFG).map(p => p.rule);

test('level 1 passes every placement rule', () => {
  assert.deepEqual(RULES.check(level1(), CFG), []);
});

test('two spinners whose sweeps overlap break rule A, and the problem names both', () => {
  const lv = level1(); lv.bars = [{ x: 120, y: 300, spin: 1.5 }, { x: 180, y: 300, spin: -1.5 }];
  const p = RULES.check(lv, CFG).find(r => r.rule === 'A');
  assert.ok(p, 'rule A reported');
  assert.deepEqual(p.items.map(i => i.index).sort(), [0, 1]);
});

test('a spinner too close to the wall, the sky or the character line is reported', () => {
  const at = (x, y) => { const lv = level1(); lv.bars = [{ x, y, spin: 1.5 }]; return rulesOf(lv); };
  assert.ok(at(30, 300).includes('B'), 'the wall');
  assert.ok(at(180, 170).includes('top'), 'the sky zone');
  assert.ok(at(180, 560).includes('bottom'), 'the character line');
});

test('object limits: more than five spinners or three spikes is flagged', () => {
  const lv = level1();
  lv.spikes = [200, 270, 340, 410].map(y => ({ x: 180, y, speed: 60, randomStart: true }));
  assert.ok(rulesOf(lv).includes('limits'));
});

test('a crate hanging off its shelf, or on a shelf too short, is reported', () => {
  const lv = level1(); lv.chests = [{ platform: 0, offsetX: 400 }];
  assert.ok(rulesOf(lv).includes('crate'));
});

test('mirroring level 1 left to right still passes every rule', () => {
  const lv = level1(), W = CFG.width;
  lv.platforms.forEach(p => { p.x = W - p.x; });
  lv.bars.forEach(b => { b.x = W - b.x; b.spin = -b.spin; });
  lv.spikes.forEach(s => { s.x = W - s.x; s.speed = -s.speed; });
  lv.chests.forEach(c => { c.offsetX = -c.offsetX; });
  assert.deepEqual(RULES.check(lv, CFG), []);
});

test('every kit palette makes a theme the game accepts, with no locks, and every picture it names exists', () => {
  for (const p of KIT.palettes) {
    const t = KIT.theme(GB, p.id, {});
    assert.deepEqual(GB.validate.theme(t), [], p.id);
    assert.equal(t.locked, undefined, p.id + ' is open in test play');
    for (const [slot, file] of Object.entries(t.images)) if (file) assert.ok(fs.existsSync(path.join(root, file)), `${p.id} ${slot}: ${file}`);
  }
});

test("today's three worlds keep the game's own drawn spinners and spikes; a swapped look uses its picture", () => {
  const today = KIT.theme(GB, 'PAL-01', {});
  assert.equal(today.images.bar, null); assert.equal(today.images.spike, null);
  assert.equal(today.images.platform, 'assets/themes/giddy/platform.webp');
  const swapped = KIT.theme(GB, 'PAL-01', { spinner: 'SP-02', spike: 'SK-C-RD', shelf: 'PL-11' });
  assert.equal(swapped.images.bar, KIT.spinners['SP-02'].path);
  assert.equal(swapped.images.spike, KIT.spikes['SK-C-RD'].path);
  assert.equal(swapped.images.platform, KIT.shelves['PL-11'].path);
});

test('every look in the kit has its picture in the game folder', () => {
  for (const table of [KIT.spinners, KIT.spikes, KIT.shelves]) for (const [id, it] of Object.entries(table)) assert.ok(fs.existsSync(path.join(root, it.path)), id);
});

test("a level built in the builder is a level the game accepts (the builder's export shape)", () => {
  const lv = Object.assign({ id: 'built-my-level', version: 1 }, level1()); delete lv.spareChests;
  assert.deepEqual(GB.validate.level(lv), []);
});

test("the world view draws a theme's own bar and spike pictures at 1/4, and the drawn metal ones at full size", () => {
  const made = [];
  const sprite = () => { const s = { scale: 1, setScale(v) { s.scale = v; return s; }, setDisplaySize() { return s; }, setPosition() { return s; }, setRotation() { return s; }, destroy() {} }; made.push(s); return s; };
  const scene = { add: { image: sprite, rectangle: sprite } };
  const keepHero = GB.HeroView; GB.HeroView = function () { this.destroy = () => {}; };
  try {
    const world = { platforms: [], bars: [{ x: 100, y: 300 }], spikes: [{ x: 180, y: 240 }], hero: {} };
    const plain = new GB.WorldView(scene, world, KIT.theme(GB, 'PAL-01', {}));
    assert.equal(plain.barSprites[0].scale, 1); assert.equal(plain.spikeSprites[0].scale, 1);
    const kit = new GB.WorldView(scene, world, KIT.theme(GB, 'PAL-04', {}));
    assert.equal(kit.barSprites[0].scale, 1 / CFG.art.objectArtScale); assert.equal(kit.spikeSprites[0].scale, 1 / CFG.art.objectArtScale);
  } finally { GB.HeroView = keepHero; }
});

test('the builder page is a separate plug-in: not listed in index.html, and it can be switched off', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(!html.includes('builder/'), 'the game page never loads the builder');
  assert.equal(CFG.builder.enabled, true);
  const page = fs.readFileSync(path.join(root, 'builder/index.html'), 'utf8');
  assert.ok(page.includes('noindex'), 'kept out of search results');
});

test('147: the builder offers every look drawn in the asset sheets, each with its picture, and two more themes', () => {
  assert.equal(Object.keys(KIT.spinners).length, 16, 'SP-01 to SP-16');
  assert.equal(Object.keys(KIT.spikes).length, 56, 'seven shapes in eight colours (shape E left the kit on Jan 2)');
  assert.equal(Object.keys(KIT.shelves).length, 16, 'PL-01 to PL-16');
  assert.deepEqual(KIT.palettes.map(p => p.id), ['PAL-01', 'PAL-02', 'PAL-03', 'PAL-04', 'PAL-05', 'PAL-06', 'PAL-07', 'PAL-08', 'PAL-09']);
  const root = path.join(__dirname, '..');
  for (const p of KIT.palettes) for (const f of [p.background, p.ground]) if (f) assert.ok(fs.existsSync(path.join(root, f)), f);
  for (const p of KIT.palettes) for (const [t, k] of [[KIT.shelves, 'shelf'], [KIT.spinners, 'spinner'], [KIT.spikes, 'spike']]) assert.ok(t[p[k]], `${p.id} ${k}`);
  for (const id of Object.keys(KIT.spinners).concat(Object.keys(KIT.spikes), Object.keys(KIT.shelves))) assert.match(id, /^[A-Z0-9][A-Z0-9-]{0,23}$/, 'the points engine keeps the id of a submitted look');
});

test('147: the builder page shows a loading screen from the first paint, loads the game files all at once, and opens Swap looks', () => {
  const root = path.join(__dirname, '..');
  const page = fs.readFileSync(path.join(root, 'builder/index.html'), 'utf8');
  assert.ok(page.indexOf('id="loading"') > 0 && page.indexOf('id="loading"') < page.indexOf('id="app"'), 'loading screen first in the page');
  assert.match(page, /lq-loader lq-loader--holo-pass/, 'the shared holo pass look');
  assert.match(page, /<details class="bl-adv" open>/, 'Swap looks open by default');
  const loader = fs.readFileSync(path.join(root, 'builder/js/loader.js'), 'utf8');
  assert.match(loader, /Promise\.all\(list\.map\(load\)\)/, 'every file asked for at once');
  assert.doesNotMatch(loader, /reduce\(\(p, src\) => p\.then/, 'no more one file after another');
  // Jan 1: the fade-out moved from js/app.js into js/loading.js, called once the board's first frame is drawn (test below)
});

test('Jan 1: the loading screen is a splash with the pink LQ mark, BLINKO BUILDER and a progress bar, lifted after the first frame', () => {
  const root = path.join(__dirname, '..');
  const page = fs.readFileSync(path.join(root, 'builder/index.html'), 'utf8');
  const splash = page.slice(page.indexOf('id="loading"'), page.indexOf('id="app"'));
  assert.match(splash, /BLINKO<\/div>\s*<div class="bl-splash-sub">BUILDER/, 'the words Blinko builder');
  assert.match(splash, />LQ<\/text>/, 'the Liquidity LQ mark');
  assert.match(splash, /role="progressbar"[^>]*aria-valuenow="0"/, 'a progress bar screen readers can follow');
  assert.ok(page.indexOf('<script src="js/loading.js') > 0 && page.indexOf('<script src="js/loading.js') < page.indexOf('<script src="js/loader.js'), 'the bar API loads before the game files');
  const loading = fs.readFileSync(path.join(root, 'builder/js/loading.js'), 'utf8');
  assert.match(loading, /classList\.add\('bl-gone'\)/, 'it fades out');
  const loader = fs.readFileSync(path.join(root, 'builder/js/loader.js'), 'utf8');
  assert.match(loader, /LOADING\.progress\(ran, total\)/, 'each game file moves the bar');
  const app = fs.readFileSync(path.join(root, 'builder/js/app.js'), 'utf8');
  assert.match(app, /canvas\.classList\.add\('bl-ready'\); lift\(\);/, 'lifted once the board is drawn, not before');
});

test('Jan 1: on phones the builder is one column that fits the screen (it opened about 1,470 px wide)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'builder/builder.css'), 'utf8');
  assert.match(css, /@media \(max-width:820px\)\{\.bl-main\{grid-template-columns:minmax\(0,1fr\)\}\}/, 'the phone column may shrink');
  assert.match(css, /\.bl-main>\*\{min-width:0\}/, 'its cards never grow past it');
  assert.match(page0(), /name="viewport" content="width=device-width/, 'the page asks for the phone width');
  function page0() { return fs.readFileSync(path.join(__dirname, '..', 'builder/index.html'), 'utf8'); }
});

test("Jan 2: the lopsided crystal spikes are gone, and the looks and themes sit in drop-downs that fit a phone's panel", () => {
  const root = path.join(__dirname, '..');
  assert.ok(!Object.keys(KIT.spikes).some(id => id.startsWith('SK-E-')), 'no crystal cluster spikes in the kit');
  assert.ok(!fs.readdirSync(path.join(root, 'builder/assets')).some(f => f.startsWith('sk-e-')), 'and no leftover pictures');
  const app = fs.readFileSync(path.join(root, 'builder/js/app.js'), 'utf8');
  assert.match(app, /key: 'shelf'[^}]*cols: 4, rows: 1/, 'shelves: one row of four closed');
  assert.match(app, /key: 'spinner'[^}]*cols: 4, rows: 1/, 'spinners: one row of four closed');
  assert.match(app, /key: 'spike'[^}]*cols: 8, rows: 3/, 'spikes: three rows of eight closed');
  assert.match(app, /dropdown\('themes', 'bl-palettes', 1, 3/, 'themes: one row of three closed');
  const css = fs.readFileSync(path.join(root, 'builder/builder.css'), 'utf8');
  assert.match(css, /\.bl-fold\{[^}]*repeat\(var\(--cols,4\),minmax\(0,1fr\)\)/, 'columns may shrink below a picture\'s own width');
  assert.doesNotMatch(css, /border-radius:999px;padding:8px 16px/, 'no pill buttons');
});

// Nubs (Jan 2 2027): a shelf from 40 long may sit on a side wall; one shorter than 60 floating in the middle is flagged.
test('builder: a nub on a side wall passes, a floating one is flagged', () => {
  const lv = level1();
  lv.platforms.push({ x: 20, y: 240, w: 40, h: 14 });
  assert.ok(!rulesOf(lv).includes('nub'), 'a 40 nub touching the left wall is fine');
  lv.platforms[lv.platforms.length - 1] = { x: CFG.width - 25, y: 240, w: 50, h: 14 };
  assert.ok(!rulesOf(lv).includes('nub'), 'a 50 nub touching the right wall is fine');
  lv.platforms[lv.platforms.length - 1] = { x: 180, y: 240, w: 40, h: 14 };
  assert.ok(rulesOf(lv).includes('nub'), 'a short shelf in the middle is flagged');
});

// Random level (Jan 2 2027): every level it returns passes every rule; the same seed gives the same level.
test('builder: Random makes levels that pass every rule', () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 40; i++) {
    const lv = RANDOM.make(CFG, RULES, { random: rnd });
    assert.ok(lv, 'a passing level within the tries');
    assert.deepEqual(RULES.check(lv, CFG), []);
  }
  const a = (() => { let s = 3; return RANDOM.make(CFG, RULES, { random: () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; } }); })();
  const b = (() => { let s = 3; return RANDOM.make(CFG, RULES, { random: () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; } }); })();
  assert.deepEqual(a, b);
});
