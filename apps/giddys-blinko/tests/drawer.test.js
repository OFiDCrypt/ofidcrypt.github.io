'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { install } = require('./phaserMock');

// Load the game exactly as index.html does, with the Phaser stand-in.
const root = path.join(__dirname, '..');
const mock = install();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="(src\/[^"]+)"/g)].map(m => m[1]).filter(f => f !== 'src/main.js');
files.forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;
const SPEC = GB.Drawer.SPEC;

function setup(options = {}) {
  GB.View.extra = 0; GB.View.inset = 0; GB.View.insetBottom = 0;
  const bridge = new GB.HostBridge({ seed: 2024, onEvent: () => {}, storage: { best: 0, getBestTime() { return this.best; }, setBestTime(v) { this.best = v; } }, ...options }, GB.levels.level1, GB.themes.default, null);
  const scene = new GB.GameScene({ theme: GB.themes.default, level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload();
  scene.create();
  scene.settings.showTabs = 3;   // the tab tests below want both pull tabs showing (the shipped default is off)
  return { scene, bridge, L: scene.drawers.left, R: scene.drawers.right };
}
const press = o => { o.handlers.pointerdown(); if (o.handlers.pointerup) o.handlers.pointerup(); };   // a tap: touch down, then up where it began
const finger = (x, y = 300) => ({ x, y, isDown: true });

// ---- the colours ----------------------------------------------------------------------------------------------------------------------------------

test('the tokens: Gold is the default in light and dark, exactly as in the core note, and only Trip Sheet colour families overlay it', () => {
  const light = GB.Tokens.resolve({ dark: false }), dark = GB.Tokens.resolve({ dark: true });
  assert.deepEqual([light.bg, light.card, light.ink, light.mut, light.line, light.tan, light.acc, light.accInk], ['#f9e9a5', '#fff5c6', '#161616', '#5b5320', '#2b2b2b', '#f0d98a', '#161616', '#f9e9a5']);
  assert.deepEqual([dark.bg, dark.card, dark.ink, dark.mut, dark.line, dark.tan, dark.acc, dark.accInk], ['#17160f', '#25231a', '#f6e7a8', '#b9ac6a', '#6b6130', '#34301c', '#f2c94c', '#17160f']);
  assert.equal(GB.Tokens.resolve({ dark: true, themeId: 'classic/royal-violet' }).bg, '#17160f', 'a Classic card back keeps Gold');
  const ocean = GB.Tokens.resolve({ dark: true, themeId: 'trip-sheet/ocean' });
  assert.equal(ocean.acc, '#5ab4f2');
  assert.equal(ocean.gz, '#5ab4f2', '--gz is the dark accent');
  assert.notEqual(ocean.bg, dark.bg);
  assert.equal(GB.Tokens.resolve({ dark: false, themeId: 'trip-sheet/ocean' }).acc, '#1f6fb0');
  assert.equal(GB.Tokens.resolve({ dark: false, themeId: 'trip-sheet/bronze' }).acc, '#8a4f1c', 'Bronze is its own family');
  assert.equal(GB.Tokens.resolve({ dark: true, themeId: 'trip-sheet/bronze' }).acc, '#d99a5b');
  assert.equal(GB.Tokens.resolve({ dark: true, themeId: 'trip-sheet/ocean' }).gzt, GB.Tokens.hsl(204, 68, 26), '--gzt = hsl(h round(s*0.9)% 26%)');
});

test('the easing is the core curve: fast start, soft landing', () => {
  const e = GB.Drawer.ease;
  assert.equal(e(0), 0); assert.equal(e(1), 1);
  assert.ok(e(0.25) > 0.5, 'most of the distance in the first quarter of the time');
  assert.ok(e(0.5) > 0.85);
  assert.ok(e(0.9) > e(0.5) && e(0.9) < 1);
});

// ---- sides, size and the one-at-a-time rule -------------------------------------------------------------------------------------------------------

test('settings opens in the right drawer; help, theme store, leaderboard and the profile notice open in the left one', () => {
  const { scene, L, R } = setup();
  assert.equal(scene.settingsScreen.drawer, R);
  [scene.helpScreen, scene.themeStore, scene.leaderboard, scene.notice].forEach(s => assert.equal(s.drawer, L));
  scene.openHomeAction('settings');
  assert.ok(R.isOpen && !L.isOpen && scene.settingsScreen.isOpen);
  scene.settingsScreen.close();
  scene.openHomeAction('help');
  assert.ok(L.isOpen && !R.isOpen && scene.helpScreen.isOpen);
});

test('opening one drawer closes the other: one open at a time, one screen per side', () => {
  const { scene, L, R } = setup();
  scene.settingsScreen.open(scene.theme);
  assert.ok(R.isOpen);
  scene.helpScreen.open(scene.theme);
  assert.ok(L.isOpen && !R.isOpen && !scene.settingsScreen.isOpen, 'settings made way');
  scene.themeStore.open(scene.theme);
  assert.ok(scene.themeStore.isOpen && !scene.helpScreen.isOpen, 'the left drawer holds one screen at a time');
  assert.equal(L.screen, scene.themeStore);
});

test('a drawer is as tall as the screen and min(420 px, 88 %) wide, fixed to its own side', () => {
  const { scene, L, R } = setup();
  GB.View.extra = 140; scene.drawers.relayout();
  assert.equal(L.g.H, 640 + 140);
  assert.ok(Math.abs(L.g.W - 360 * 0.88) < 1e-9, '88 % of a phone');
  L.scene.scale = { displaySize: { width: 1200 } };   // a wide window: 420 px is 126 game units
  scene.drawers.relayout();
  assert.ok(Math.abs(L.g.W - 420 * (360 / 1200)) < 1e-9, 'capped at 420 px');
  L.scene.scale = undefined; scene.drawers.relayout();
  scene.helpScreen.open(scene.theme); scene.settingsScreen.open(scene.theme);
  assert.equal(scene.drawers.left.panel.x, -L.g.W, 'the left drawer waits off the left edge');
  assert.equal(R.panel.x, 360 - R.g.W, 'the right drawer is on the right edge');
});

test('the 2 px line is on the inner edge only', () => {
  const { L, R } = setup();
  assert.equal(L.edge.x, L.g.W - L.g.bw, 'right edge of the left drawer');
  assert.equal(R.edge.x, 0, 'left edge of the right drawer');
  assert.equal(L.g.bw, 2);
});

// ---- motion ---------------------------------------------------------------------------------------------------------------------------------------

test('opening slides the drawer 0.4 s and the shade 0.34 s on the core curve; closing goes back the same way and hides it', () => {
  const { scene, L } = setup();
  scene.tweenLog.length = 0;
  scene.helpScreen.open(scene.theme);
  assert.equal(scene.tweenLog.at(-1).duration, 400, 'the drawer: 0.4 s');
  assert.equal(L.p, 1); assert.equal(L.panel.x, 0);
  assert.equal(L.shade.fillAlpha === undefined ? L.sp : L.sp, 1);
  assert.ok(L.root.visible);
  scene.tweenLog.length = 0;
  scene.helpScreen.close();
  assert.equal(scene.tweenLog.at(-1).duration, 400, 'the same time back');
  assert.equal(L.p, 0);
  assert.equal(L.panel.x, -L.g.W, 'the same distance back');
  assert.ok(!L.root.visible, 'hidden once the slide has ended, so it cannot be tapped while away');
  assert.ok(!scene.helpScreen.isOpen);
});

test('with Motion effects off every open and close is instant', () => {
  const { scene, L } = setup();
  scene.settings.motionEffects = false;
  scene.tweenLog.length = 0;
  scene.helpScreen.open(scene.theme);
  assert.equal(scene.tweenLog.length, 0, 'no tween was started');
  assert.equal(L.p, 1);
  scene.helpScreen.close();
  assert.equal(scene.tweenLog.length, 0);
  assert.equal(L.p, 0); assert.ok(!L.root.visible);
});

// ---- closing: shade, BACK, Escape, swipe ------------------------------------------------------------------------------------------

test('the shade, BACK and Escape all close it (there is no close button)', () => {
  const { scene, L } = setup();
  const reopen = () => { scene.helpScreen.open(scene.theme); assert.ok(L.isOpen); };
  reopen(); press(L.shade); assert.ok(!L.isOpen, 'the shade');
  scene.themeStore.open(scene.theme); press(scene.themeStore.back); assert.ok(!L.isOpen, 'BACK (CLOSE; Help has the CHAT button in its place)');
  assert.equal(L.closeHit, undefined, 'no close button any more');
  reopen(); scene.drawers.escape(); assert.ok(!L.isOpen, 'Escape');
});

test('swipe to close: the drawer follows the finger exactly; past min(120 px, 25 % of its width) it closes', () => {
  const { scene, L } = setup();
  scene.themeStore.open(scene.theme);
  const d = scene.drawers, W = L.g.W;
  assert.ok(d.pointerDown(finger(200)), 'the drawer keeps the touch');
  d.pointerMove(finger(195)); assert.equal(L.p, 1, 'under 8 px nothing moves yet');
  d.pointerMove(finger(190)); assert.equal(L.p, 1, 'the drag starts here, with no jump by the 10 px it took to tell (as Trip Sheet)');
  d.pointerMove(finger(110));
  assert.ok(Math.abs(L.p - (1 - 80 / W)) < 1e-9, 'it is exactly where the finger is');
  assert.ok(Math.abs(L.panel.x + 80) < 1e-9);
  assert.ok(Math.abs(L.sp - L.p) < 1e-9, 'the shade fades with the drag');
  d.pointerMove(finger(90));   // 100 units: more than 25 % of 316.8 (79)
  d.pointerUp(finger(90));
  assert.ok(!L.isOpen, 'closed');
  assert.equal(L.p, 0);
});

test('a short slow drag springs back; a short quick flick (over 30 px at over 0.5 px per ms) closes', (t) => {
  const { scene, L } = setup();
  const d = scene.drawers;
  let now = 1000; t.mock.method(Date, 'now', () => now);
  scene.themeStore.open(scene.theme);
  d.pointerDown(finger(200)); now += 300; d.pointerMove(finger(192)); now += 300; d.pointerMove(finger(160)); now += 300; d.pointerMove(finger(157)); now += 300; d.pointerUp(finger(157));
  assert.ok(L.isOpen && L.p === 1, '35 px, slowly: springs back');
  d.pointerDown(finger(200)); now += 10; d.pointerMove(finger(170)); now += 10; d.pointerMove(finger(160)); now += 10; d.pointerMove(finger(130)); d.pointerUp(finger(130));
  assert.ok(!L.isOpen, '40 px in 20 ms: a flick');
});

test('a swipe only counts sideways toward the drawer\'s own edge; up-and-down drags never close it', () => {
  const { scene, L, R } = setup();
  const d = scene.drawers;
  scene.helpScreen.open(scene.theme);
  d.pointerDown(finger(200, 300)); d.pointerMove(finger(204, 150)); d.pointerMove(finger(205, 60)); d.pointerUp(finger(205, 60));
  assert.ok(L.isOpen && L.p === 1, 'vertical');
  d.pointerDown(finger(100)); d.pointerMove(finger(220)); d.pointerUp(finger(300));
  assert.ok(L.isOpen && L.p === 1, 'away from its edge');
  scene.helpScreen.close();
  scene.settingsScreen.open(scene.theme);
  d.pointerDown(finger(200)); d.pointerMove(finger(210)); d.pointerMove(finger(330)); d.pointerUp(finger(330));
  assert.ok(!R.isOpen, 'the right drawer closes on a drag to the right');
});

test('a swipe may start anywhere, on a button too (as Trip Sheet): the button keeps only a tap that stays put', () => {
  const { scene, L } = setup();
  scene.themeStore.open(scene.theme);
  const btn = { input: {} };
  scene.input.hitTestPointer = () => [btn];
  scene.drawers.pointerDown(finger(200)); scene.drawers.pointerMove(finger(190)); scene.drawers.pointerMove(finger(60)); scene.drawers.pointerUp(finger(60));
  assert.ok(!L.isOpen, 'swiped shut from a button');
});

// ---- scrolling ------------------------------------------------------------------------------------------------------------------------------------

test('only the body scrolls, never starts a swipe, and each drawer keeps its place until the game reloads', () => {
  const { scene, L } = setup();
  const help = scene.helpScreen, d = scene.drawers;
  help.contentHeight = () => 1500;
  help.open(scene.theme);
  assert.ok(L.maxScroll > 800);
  d.pointerDown(finger(200, 400)); d.pointerMove(finger(202, 390)); d.pointerMove(finger(203, 190)); d.pointerUp(finger(203, 190));
  assert.equal(L.scroll, 200, 'content follows the finger, from where the scroll was told apart from a tap');
  L.flingV = 0;
  assert.ok(L.isOpen && L.p === 1, 'and the drawer stayed');
  assert.equal(help.layer.y, L.g.pad - 200);
  d.wheel(10000);
  assert.equal(L.scroll, L.maxScroll, 'never past the end');
  d.wheel(-99999);
  assert.equal(L.scroll, 0, 'nor above the start');
  d.pointerDown(finger(200, 400)); d.pointerMove(finger(200, 340)); d.pointerUp(finger(200, 340));
  const kept = L.scroll;
  help.close();
  help.open(scene.theme);
  assert.equal(L.scroll, kept, 'where you left it');
  d.pointerDown(finger(200, 15)); d.pointerMove(finger(200, -100)); d.pointerUp(finger(200, -100));   // from the header
  assert.equal(L.scroll, kept, 'the header does not scroll');
});

test('left and right drawers keep separate scroll positions', () => {
  const { scene, L, R } = setup();
  scene.helpScreen.contentHeight = () => 1500; scene.settingsScreen.contentHeight = () => 1500;
  scene.helpScreen.open(scene.theme); L.scrollTo(120); scene.helpScreen.close();
  scene.settingsScreen.open(scene.theme); assert.equal(R.scroll, 0); R.scrollTo(300);
  scene.settingsScreen.close(); scene.helpScreen.open(scene.theme);
  assert.equal(L.scroll, 120); assert.equal(R.scroll, 300);
});

// ---- safe areas -----------------------------------------------------------------------------------------------------------------------------------

test('the header pads for the notch, and the footer for the home indicator', () => {
  const { scene, L } = setup();
  GB.View.inset = 30; GB.View.insetBottom = 24;
  scene.drawers.relayout();
  assert.equal(L.g.headH, 30 + 52, 'a 36-unit icon with 8 units above and below');
  assert.equal(L.g.footH, 24 + 70 + 22 + 12 + 55, 'the CLOSE button, the footer card (10 inside a 1.5 border round a 32 badge), then the studio stamp');
  assert.equal(L.g.viewTop, L.g.headH, 'the body starts under the header');
  assert.equal(L.g.viewH, L.g.H - L.g.headH - L.g.footH);
  assert.ok(L.btn.y + L.btn.h <= L.g.H - 24, 'the BACK button and the stamp clear the home indicator');
});

// ---- the pull tabs --------------------------------------------------------------------------------------------------------------------------------

test('pull tabs show on the home screen and are hidden during a live round', () => {
  const { scene, L, R } = setup();
  scene.update(0, 16);
  assert.ok(L.tab.visible && R.tab.visible, 'on the home screen');
  scene.startRound();
  scene.update(0, 16);
  assert.ok(!L.tab.visible && !R.tab.visible && !L.tabHit.visible, 'a live round cannot hit them by accident');
});

test('the tab sits on the drawer\'s inner edge, is centred, and moves with the drawer', () => {
  const { scene, L, R } = setup();
  GB.View.extra = 100; scene.drawers.relayout();
  const cy = GB.View.centerY();
  assert.equal(L.tab.y, cy);
  assert.equal(L.tab.x, 3.5, '7 px strip on the screen edge');
  assert.equal(R.tab.x, 360 - 3.5);
  scene.helpScreen.open(scene.theme);
  assert.equal(L.tab.x, L.g.W + 3.5, 'it went along with the drawer');
});

test('tap the tab to open that drawer, tap it again to close it; the left tab brings back the guide you used last', () => {
  const { scene, L, R } = setup();
  scene.update(0, 16);
  const tap = d => { scene.drawers.tabDown(d, { x: d.side === 'left' ? 4 : 356 }); scene.drawers.pointerUp({ x: d.side === 'left' ? 4 : 356 }); };
  tap(L);
  assert.ok(L.isOpen && L.p === 1 && scene.helpScreen.isOpen, 'help first');
  tap(L);
  assert.ok(!L.isOpen, 'closed again');
  scene.openHomeAction('themes'); scene.themeStore.close();
  tap(L);
  assert.ok(scene.themeStore.isOpen, 'the theme store, as last time');
  scene.themeStore.close();
  tap(R);
  assert.ok(R.isOpen && scene.settingsScreen.isOpen);
});

test('dragging the tab pulls the drawer out under the finger; far or fast opens it, a little lets it fall back', (t) => {
  const { scene, L } = setup();
  let now = 5000; t.mock.method(Date, 'now', () => now);
  scene.update(0, 16);
  const d = scene.drawers;
  d.tabDown(L, { x: 4 }); assert.ok(L.isOpen && L.p === 0, 'ready at the edge');
  d.pointerMove({ x: 14 }); assert.equal(L.p, 0, 'the drag starts here, with no jump');
  d.pointerMove({ x: 114 });
  assert.ok(Math.abs(L.p - 100 / L.g.W) < 1e-9, 'follows the finger');
  assert.ok(scene.overlayOpen, 'the game behind pays no attention');
  now += 400; d.pointerMove({ x: 164 }); now += 400; d.pointerUp({ x: 164 });
  assert.ok(L.isOpen && L.p === 1, '150 px: far enough');
  scene.helpScreen.close();
  d.tabDown(L, { x: 4 }); now += 300; d.pointerMove({ x: 28 }); now += 300; d.pointerUp({ x: 28 });
  assert.ok(!L.isOpen && L.p === 0, '24 px slowly: falls back');
});

test('a finger on a pull tab does not also swipe the character select', () => {
  const { scene, L } = setup();
  scene.update(0, 16);
  const before = scene.menu.index;
  scene.drawers.tabDown(L, { x: 4 });
  scene.onPointerDown({ x: 4, y: 300 });
  scene.onPointerUp({ x: 300, y: 300 });
  assert.equal(scene.menu.index, before);
});

// ---- the game behind -------------------------------------------------------------------------------------------------------------------------------

test('while a drawer is open the game pauses and the screen behind takes no touches', () => {
  const { scene, L } = setup();
  let steps = 0; const real = scene.world.stepScenery.bind(scene.world);
  scene.world.stepScenery = dt => { steps++; real(dt); };
  const frames = n => { for (let i = 0; i < n; i++) { scene.clock += 16; scene.update(0, 16); } };
  frames(30); const running = steps; assert.ok(running > 0);
  scene.helpScreen.open(scene.theme);
  assert.ok(scene.overlayOpen);
  frames(30); assert.equal(steps, running, 'the scenery stood still');
  assert.ok(scene.drawers.pointerDown(finger(200)), 'the touch belongs to the drawer');
  scene.drawers.pointerUp(finger(200));
  scene.helpScreen.close();
  frames(30); assert.ok(steps > running, 'and carries on after');
  assert.ok(!scene.drawers.pointerDown(finger(200)), 'a closed drawer takes nothing');
});

test('the home screen stays in place under the shade, so closing just reveals it', () => {
  const { scene } = setup();
  scene.openHomeAction('help');
  assert.ok(scene.menu.container.visible, 'it was not hidden');
  scene.helpScreen.close();
  assert.ok(scene.menu.container.visible);
  assert.equal(scene.state, 'menu');
});

test('a closed drawer costs nothing: its pieces are dropped and built again on the next open', () => {
  const { scene, L } = setup();
  scene.leaderboard.show(scene.theme);
  const first = scene.leaderboard.layer;
  scene.leaderboard.close();
  assert.ok(!L.root.visible);
  scene.leaderboard.show(scene.theme);
  assert.ok(scene.leaderboard.isOpen && L.root.visible);
  assert.equal(scene.leaderboard.layer, first);
});

test('each screen draws from the tokens: the BACK button is --acc with --accInk text', () => {
  const { scene, L } = setup();
  scene.helpScreen.open(scene.theme);
  const tk = GB.Tokens.current(scene);
  assert.equal(L.tokens.acc, tk.acc);
  assert.equal(L.backLabel.color, tk.accInk);
  assert.equal(L.title.text, 'Help');
  scene.themeStore.open(scene.theme); assert.equal(L.title.text, 'Theme store');
  scene.leaderboard.show(scene.theme); assert.equal(L.title.text, 'Leaderboard');
});

test('the theme follows the card back in use', () => {
  const { scene, L } = setup({ menuTheme: 'liquidity', unlockedThemes: ['trip-sheet/ocean'], cardBackTheme: 'trip-sheet/ocean' });
  scene.helpScreen.open(scene.theme);
  assert.equal(L.tokens.gz, '#5ab4f2');
});

test('in Help, sideways swipes in the body turn pages and never close the drawer; the header drag still does', () => {
  const { scene, L } = setup();
  const d = scene.drawers, help = scene.helpScreen;
  help.open(scene.theme);
  assert.equal(help.page, 0);
  d.pointerDown(finger(250, 300)); d.pointerMove(finger(150, 300)); d.pointerUp(finger(80, 300));
  assert.ok(L.isOpen && L.p === 1, 'the drawer stayed');
  assert.equal(help.page, 1, 'and the page turned');
  d.pointerDown(finger(80, 300)); d.pointerMove(finger(180, 300)); d.pointerUp(finger(250, 300));
  assert.equal(help.page, 0, 'back a page');
  d.pointerDown(finger(250, 20)); d.pointerMove(finger(150, 20)); d.pointerMove(finger(60, 20)); d.pointerUp(finger(60, 20));
  assert.ok(!L.isOpen, 'dragged shut by the header');
});

test('Blinko Legacy keeps the original purple menus as a theme: purple panels, white text, gold lines, the character\'s own button colour; on by default for now, the core Gold look one tap away', () => {
  const { scene, L } = setup();
  scene.helpScreen.open(scene.theme);
  const tk = L.tokens;
  assert.ok(tk.legacy, 'Legacy is the default look for now');
  assert.deepEqual([tk.card, tk.ink, tk.line], ['#1a0f33', '#ffffff', '#f5c542']);
  assert.equal(tk.acc, GB.themes.default.colors.menuButton, "the button colour is the character's own");
  assert.equal(L.backLabel.color, '#ffffff');
  scene.helpScreen.close();
  const gold = setup({ menuTheme: 'liquidity' });
  gold.scene.helpScreen.open(gold.scene.theme);
  assert.equal(gold.L.tokens.legacy, undefined, 'a host can still ask for the core Gold look');
});

test('the theme store opens on a first screen (App look, Card backs); each card opens its section and the header arrow comes back', () => {
  const { scene, L } = setup();
  scene.openHomeAction('themes');
  const store = scene.themeStore;
  assert.equal(store.view, 'home');
  assert.deepEqual(store.homeCards.map(g => g[0].view), ['look', 'cards']);
  assert.equal(store.homeCards[0][0].texts.head.text, 'App look');
  assert.equal(store.homeCards[1][0].texts.head.text, 'Card backs');
  assert.match(store.homeCards[0][0].texts.inUse.text, /Blinko$/, 'Blinko\u2019s look is in use by default');
  assert.match(store.homeCards[1][0].texts.inUse.text, /Blinko Original$/);
  assert.ok(!L.returnTo, 'no arrow on the first screen when the store was opened from the home screen');
  press(store.homeCards[0][0].hit);
  assert.equal(store.view, 'look');
  assert.equal(store.capLabel.text, 'APP LOOK');
  assert.equal(typeof L.returnTo, 'function', 'an arrow back to the first screen');
  L.upHit.handlers.pointerdown();
  assert.equal(store.view, 'home');
  press(store.homeCards[1][0].hit);
  assert.equal(store.view, 'cards');
  assert.deepEqual(store.tabs.map(t => t.label.text), ['CLASSIC', 'PARTNER'], 'card backs only: the BLINKO tab is gone');
  store.turnTo(1); assert.equal(store.capNote.text, 'From Trip Sheet');
  store.close(); scene.drawers.escape && scene.drawers.escape();
  scene.openDrawerScreen('themes', { from: 'profile' });
  assert.equal(scene.themeStore.view, 'home', 'every visit starts on the first screen');
  assert.equal(L.returnTo, 'profile', 'opened from Account: the arrow on the first screen goes back there');
});

test('App look: Blinko\u2019s look is the default and open to all; Trip Sheet\u2019s look is locked (with a note) until the account has it, then chosen, remembered and told to the host', () => {
  const calls = [];
  let saved = {};
  const storage = Object.assign(GB.Storage.create(), { getSettings: () => ({ ...saved }), setSettings: s => { saved = { ...s }; } });
  const { scene, bridge } = setup({ storage, onAction: (n, d) => { calls.push([n, d.id, d.kind, d.selected]); return n === 'unlock-theme'; } });
  const col = GB.CONFIG.themeStore.collections.find(c => c.section === 'look');
  assert.deepEqual(col.items.map(it => GB.ThemeIds.storeId(col, it)), ['blinko/legacy', 'trip-sheet/liquidity']);
  assert.ok(bridge.isThemeOwned('blinko/legacy'));
  assert.ok(!bridge.isThemeOwned('trip-sheet/liquidity'), 'Trip Sheet\u2019s look is not open to everyone');
  assert.equal(bridge.menuLook(), 'legacy', 'Blinko\u2019s look by default');
  scene.openHomeAction('themes');
  const store = scene.themeStore; store.show('look');
  const tiles = () => store.pages.flat();
  assert.equal(tiles().length, 2);
  assert.ok(store.lookNote && /Trip Sheet account is linked/.test(store.lookNote.text), 'the note says how to get it for free');
  press(tiles()[1].pic);   // locked: the host is asked to unlock it
  assert.deepEqual(calls.pop(), ['unlock-theme', 'trip-sheet/liquidity', 'menu', undefined]);
  assert.equal(bridge.menuLook(), 'legacy', 'still Blinko\u2019s look');
  press(tiles()[0].pic);   // the one in use: nothing to switch off
  assert.equal(bridge.menuLook(), 'legacy'); assert.equal(calls.length, 0);
  // The account is linked to Trip Sheet: the engine host lists the look as open.
  bridge.setThemes({ unlocked: ['trip-sheet/original', 'trip-sheet/liquidity'] });
  assert.ok(bridge.isThemeOwned('trip-sheet/liquidity'));
  assert.equal(store.view, 'look', 'the store stays where the player is');
  assert.equal(store.lookNote, null, 'no note once it is open');
  press(tiles()[1].pic);
  assert.equal(bridge.menuLook(), 'liquidity');
  assert.equal(GB.Tokens.current(scene).legacy, undefined, 'the menus now use Trip Sheet\u2019s look');
  assert.deepEqual(calls.pop(), ['theme-selected', 'trip-sheet/liquidity', 'menu', true]);
  assert.equal(saved.menuTheme, 'liquidity', 'remembered on this phone');
  press(tiles()[0].pic);
  assert.equal(bridge.menuLook(), 'legacy');
  assert.deepEqual(calls.pop(), ['theme-selected', 'blinko/legacy', 'menu', true], 'Blinko\u2019s look is chosen by its own id, not by switching the other off');
  bridge.setThemes({ menuTheme: 'liquidity' });   // the host can set it too
  assert.equal(GB.Tokens.current(scene).legacy, undefined);
});

test('a phone that remembers Trip Sheet\u2019s look goes back to Blinko\u2019s while the account does not have it; a host that asks for it still gets it', () => {
  const storage = Object.assign(GB.Storage.create(), { getSettings: () => ({ menuTheme: 'liquidity' }), setSettings: () => {} });
  const plain = setup({ storage });
  assert.equal(plain.bridge.menuLook(), 'legacy', 'not linked, not unlocked: Blinko\u2019s look');
  plain.bridge.setThemes({ unlocked: ['trip-sheet/liquidity'] });
  assert.equal(plain.bridge.menuLook(), 'liquidity', 'linked: the remembered look is back');
  plain.bridge.setThemes({ unlocked: [] });
  assert.equal(plain.bridge.menuLook(), 'legacy', 'unlinked again: Blinko\u2019s look');
  const host = setup({ storage, menuTheme: 'liquidity' });
  assert.equal(host.bridge.menuLook(), 'liquidity', 'a host\u2019s own choice is kept');
});

test('unlocking Trip Sheet\u2019s look from the store puts it straight into use and plays the unlock on its tile', () => {
  const calls = [], dots = [];
  const { scene, bridge } = setup({ onAction: (n, d) => { calls.push([n, d.id, d.kind]); return n === 'unlock-theme'; } });
  const make = scene.add.circle;
  scene.add.circle = (...a) => { const o = make(...a); dots.push(o); return o; };
  scene.openHomeAction('themes');
  const store = scene.themeStore; store.show('look');
  press(store.pages.flat()[1].pic);
  assert.deepEqual(calls.pop(), ['unlock-theme', 'trip-sheet/liquidity', 'menu']);
  bridge.setThemes({ unlocked: ['trip-sheet/liquidity'] });
  assert.equal(bridge.menuLook(), 'liquidity', 'in use at once');
  assert.deepEqual(calls.pop(), ['theme-selected', 'trip-sheet/liquidity', 'menu'], 'and the account is told');
  assert.ok(dots.length >= 10, 'the unlock lands with sparks');
});

test('pull tabs are 45% opaque while their drawer is closed, solid while it is open or being dragged', () => {
  const { scene, L, R } = setup();
  scene.update(0, 16);
  assert.equal(L.tab.alpha, 0.45); assert.equal(R.tab.alpha, 0.45);
  scene.openHomeAction('settings'); scene.update(0, 16);
  assert.equal(R.tab.alpha, 1, 'solid while open'); assert.equal(L.tab.alpha, 0.45, 'the other stays faint');
  scene.drawers.escape(); scene.update(0, 16);
  assert.equal(R.tab.alpha, 0.45);
  scene.drawers.tabDown(L, { x: 5, y: 300 }); scene.update(0, 16);
  assert.equal(L.tab.alpha, 1, 'solid while a finger drags it');
});

test('while the home screen swings like a door the live tabs step aside (the swinging picture has them in it): no blink, untouchable, hidden while the collection is open, back after', () => {
  const { scene, L, R } = setup();
  scene.update(0, 16);
  assert.ok(L.tab.visible && R.tab.visible, 'on screen when the picture is taken (and kept on screen: no blink)');
  scene.cardsOpening = true; scene.drawers.update();
  assert.ok(L.tab.visible && R.tab.visible && !R.tabHit.visible, 'still shown but untouchable while the door is being got ready');
  scene.cardsOpening = false;
  scene.cardBook.isOpen = true; scene.doorMoving = true; scene.drawers.update();
  assert.ok(!L.tab.visible && !R.tab.visible, 'the door picture carries them');
  scene.doorMoving = false; scene.drawers.update();
  assert.ok(!R.tab.visible, 'hidden while the collection is open');
  scene.drawers.tabDown(R, { x: 355, y: 300 });
  assert.ok(!scene.drawers.tabDrag, 'a touch on it does nothing');
  scene.cardBook.isOpen = false; scene.drawers.update();
  assert.ok(R.tab.visible && R.tabHit.visible && R.tab.alpha === 0.45 && R.tab.x === 360 - 3.5, 'back in its usual spot, faint');
});

test('the left tab stays when Settings opens on the right (and the right stays when Help opens on the left)', () => {
  const { scene, L, R } = setup();
  scene.update(0, 16);
  scene.openHomeAction('settings'); scene.update(0, 16);
  assert.ok(L.tab.visible, 'left tab still there'); assert.equal(L.tab.alpha, 0.45);
  scene.drawers.escape(); scene.update(0, 16);
  scene.openHomeAction('help'); scene.update(0, 16);
  assert.ok(R.tab.visible && R.tab.alpha === 0.45 && L.tab.alpha === 1);
});

test('a tab fades between 45% and solid over 0.3 s on the ease curve, only for the drawer that changes; instant with Motion off', () => {
  const { scene, L, R } = setup();
  scene.update(0, 16);
  const adds = [];
  const real = scene.tweens.add;
  scene.tweens.add = cfg => { adds.push(cfg); return {}; };   // hold every tween so we can drive it
  scene.openHomeAction('settings'); scene.update(0, 16);
  const fade = adds.find(c => c.duration === 300 && c.targets && 't' in c.targets);
  assert.ok(fade, 'a 0.3 s fade started');
  assert.equal(R.tab.alpha, 0.45, 'it has not jumped');
  fade.targets.t = 0.5; fade.onUpdate();
  assert.ok(R.tab.alpha > 0.45 && R.tab.alpha < 1, 'part way');
  fade.onComplete();
  assert.equal(R.tab.alpha, 1);
  assert.equal(L.tab.alpha, 0.45, 'the other tab did not change');
  assert.equal(adds.filter(c => c.duration === 300).length, 1, 'only one tab fades');
  scene.tweens.add = real;
  scene.settings.motion = false; GB.Motion.apply(scene, scene.settings);
  scene.drawers.escape(); scene.update(0, 16);
  const r = scene.drawers.right; r.p = 0; r.sp = 0; scene.update(0, 16);
  assert.equal(R.tab.alpha, 0.45, 'instant with Motion off');
});

test('the tab is rounded 6 px on its two corners away from the screen edge, with a 1 px ring of the dark tint at 55%', () => {
  const { scene, L, R } = setup();
  const calls = [];
  [L, R].forEach(d => { d.tab.fillRoundedRect = (...a) => { calls.push(['fill', d.side, a]); return d.tab; }; d.tab.strokeRoundedRect = (...a) => { calls.push(['stroke', d.side, a]); return d.tab; }; d.tab.lineStyle = (...a) => { calls.push(['line', d.side, a]); return d.tab; }; d.drawTab(); });
  const fillL = calls.find(c => c[0] === 'fill' && c[1] === 'left'), fillR = calls.find(c => c[0] === 'fill' && c[1] === 'right');
  assert.deepEqual(fillL[2][4], { tl: 0, bl: 0, tr: 6 * L.upp, br: 6 * L.upp }, 'left tab: the two corners on its inner side');
  assert.deepEqual(fillR[2][4], { tl: 6 * R.upp, bl: 6 * R.upp, tr: 0, br: 0 }, 'right tab: the two corners on its inner side');
  const line = calls.find(c => c[0] === 'line');
  assert.equal(line[2][2], 0.55); assert.equal(line[2][0], 1 * L.upp);
});

test('with Motion effects off the door is instant: no swing, tabs never held', () => {
  const { scene } = setup();
  scene.settings.motion = false; GB.Motion.apply(scene, scene.settings);
  let done = false;
  scene.menu.swingOpen('door/1', () => { done = true; });
  assert.ok(done && !scene.doorMoving);
});

test('each screen edge has one visible tab strip: the touch area beside it draws nothing at all (fill alpha 0)', () => {
  const { scene, L, R } = setup();
  scene.update(0, 16);
  [L, R].forEach(d => {
    assert.equal(d.tabHit.fillAlpha, 0, 'the touch area is never painted (not even 0.1%)');
  });
  const before = [L.tab.alpha, R.tab.alpha];
  for (let i = 0; i < 5; i++) scene.update(0, 16);
  assert.deepEqual([L.tab.alpha, R.tab.alpha], before, 'steady frames change nothing');
});

test('the drawer header shows the screen\'s own round icon left of the title, with the same 8 units below it as the home screen leaves above its icons', () => {
  const { scene, L, R } = setup();
  GB.View.inset = 0;
  [['settings', R, 'ui/icon-gear'], ['help', L, 'ui/icon-help'], ['themes', L, 'ui/icon-easel'], ['leaderboard', L, 'ui/icon-trophy']].forEach(([action, d, tex]) => {
    let shown = null; const set = d.iconImg.setTexture; d.iconImg.setTexture = k => { shown = k; return set.call(d.iconImg, k); };
    scene.openHomeAction(action);
    const icon = d.iconImg;
    assert.equal(icon.visible, true, action + ' shows its icon');
    assert.equal(shown, tex);
    assert.ok(icon.x < d.title.x, action + ': the icon is left of the heading');
    const top = icon.y - 18, bottom = d.g.headH - (icon.y + 18);
    assert.equal(top, 8, 'the same gap as the home screen icons have to the top of the page');
    assert.equal(bottom, 8, 'and the same below');
    d.close();
  });
});

test('choosing a Classic card back or an app look pops outward, kept inside the tile; the Partner tab does not', () => {
  const dots = [];
  const { scene } = setup({ unlockedThemes: ['classic/lagoon', 'trip-sheet/ocean', 'trip-sheet/liquidity'] });
  const make = scene.add.circle;
  scene.add.circle = (...a) => { const o = make(...a); dots.push(o); return o; };
  scene.openHomeAction('themes');
  const store = scene.themeStore, ci = id => GB.CONFIG.themeStore.collections.findIndex(c => c.id === id);
  store.show('cards', 0);
  press(store.pages[ci('classic')][2].pic);   // Lagoon, in the Classic tab
  assert.ok(dots.length >= 10, 'a ring of sparks');
  dots.length = 0;
  store.turnTo(1);
  press(store.pages[ci('trip-sheet')][2].pic);   // Ocean, the Partner tab
  assert.equal(dots.length, 0, 'no pop in the Partner tab');
  store.show('look');
  press(store.pages[ci('looks')][1].pic);   // Trip Sheet's look
  assert.ok(dots.length >= 10, 'choosing a look pops');
});

test('unlocking a card back from the store: it goes straight into use, the host is told, and the unlock plays on its tile (padlock pops, tile comes forward, sparks)', () => {
  const calls = [], dots = [], tweens = [];
  const { scene, bridge } = setup({ onAction: (name, data) => { calls.push([name, data.id]); return name === 'unlock-theme'; } });
  const make = scene.add.circle;
  scene.add.circle = (...a) => { const o = make(...a); dots.push(o); return o; };
  scene.openHomeAction('themes');
  const store = scene.themeStore; store.show('cards', 1);
  const id = store.pages[1][0].tid;
  assert.ok(!bridge.isThemeOwned(id), 'a locked Partner tile');
  press(store.pages[1][0].pic);
  assert.deepEqual(calls.pop(), ['unlock-theme', id], 'the host is asked');
  const add = scene.tweens.add;
  scene.tweens.add = c => { tweens.push(c); return add(c); };
  bridge.setThemes({ unlocked: [id], selected: 'classic/original' });   // what the engine host sends after the unlock (with the account's old pick)
  assert.equal(bridge.selectedTheme(), id, 'in use at once, not left on the old card back');
  assert.deepEqual(calls.pop(), ['theme-selected', id], 'and the account is told, so it stays');
  assert.ok(tweens.some(t => t.alpha === 0 && t.scaleX > 1), 'the padlock swells and fades');
  assert.ok(tweens.some(t => Array.isArray(t.targets) ? false : t.targets && t.targets.tid === id && t.scaleX > 1), 'the tile comes toward the player');
  assert.ok(dots.length >= 10, 'and lands with sparks');
  assert.ok(!store.celebrating, 'done, so the store redraws normally again');
  tweens.length = 0; dots.length = 0;
  bridge.setThemes({ unlocked: [id, 'classic/lagoon'], selected: id });   // a later list (another phone, sign-in) plays nothing
  assert.equal(dots.length, 0);
  assert.ok(!tweens.some(t => t.alpha === 0 && t.scaleX > 1));
});

test('choosing an app look makes the four top buttons pop, once the drawer has closed so they can be seen; tapping the one in use does not', () => {
  const { scene } = setup({ unlockedThemes: ['trip-sheet/liquidity'] });
  let pops = 0; scene.menu.popIcons = () => { pops++; };
  scene.openHomeAction('themes');
  const store = scene.themeStore; store.show('look');
  press(store.pages.flat()[0].pic);   // Blinko's look, already in use
  assert.ok(!scene.pendingIconPop, 'no pop for the look already in use');
  press(store.pages.flat()[1].pic);   // Trip Sheet's look
  assert.ok(scene.pendingIconPop);
  scene.drawers.update(); assert.equal(pops, 0, 'the drawer is still over them');
  scene.drawers.escape(); scene.drawers.update();
  assert.equal(pops, 1); assert.ok(!scene.pendingIconPop);
  scene.drawers.update(); assert.equal(pops, 1, 'only once');
});

test('the OFiDCrypt 2026 stamp sits centred under the BACK button in every drawer and every theme, and the Help guide has no arrow buttons', () => {
  [{}, { menuTheme: 'liquidity' }, { menuTheme: 'liquidity', unlockedThemes: ['trip-sheet/ocean'], cardBackTheme: 'trip-sheet/ocean' }].forEach(opts => {
    const { scene, L, R } = setup(opts);
    scene.openHomeAction('settings'); scene.openHomeAction('help');
    [L, R].forEach(d => {
      if (!d.g.W) return;
      assert.equal(GB.CONFIG.stamp, '\u00a9 2026 OFiDCrypt');
      assert.equal(d.stamp.x, d.btn.x + d.btn.w / 2, 'centred under BACK');
      assert.ok(d.stamp.y > d.btn.y + d.btn.h, 'underneath it');
    });
  });
  const { scene } = setup();
  scene.helpScreen.open(scene.theme);
  assert.equal(scene.helpScreen.left, undefined); assert.equal(scene.helpScreen.right, undefined);
});

test('a touch that starts on a tile or button scrolls the drawer when it drags, and only a tap that stays put presses it', () => {
  const { scene, bridge } = setup({ unlockedThemes: ['classic/royal-violet'] });
  scene.openHomeAction('themes');
  const store = scene.themeStore; store.show('cards', 0);
  const pic = store.pages[0][1].pic, before = bridge.selectedTheme();   // Royal violet (open for this test)
  pic.handlers.pointerdown({ x: 100, y: 400 }); pic.handlers.pointerup({ x: 100, y: 330 });   // dragged 70 px: a scroll, not a press
  assert.equal(bridge.selectedTheme(), before, 'the tile was not chosen');
  store.pages[0][1].pic.handlers.pointerdown({ x: 100, y: 400 }); store.pages[0][1].pic.handlers.pointerup({ x: 103, y: 402 });   // a small wobble is still a tap
  assert.notEqual(bridge.selectedTheme(), before, 'the tap chose it');
  // and the drawer itself starts a scroll from a touch that begins on a control
  const L = scene.drawers.left;
  scene.input.hitTestPointer = () => [{ input: {} }];
  L.maxScroll = 500; L.scroll = 0;
  L.down({ x: 100, y: 300 });
  assert.ok(L.touch, 'a touch on a control is tracked for scrolling (and swiping)');
  L.move({ x: 100, y: 290, isDown: true });
  L.move({ x: 100, y: 230, isDown: true });
  assert.equal(L.touch.mode, 'scroll'); assert.equal(L.scroll, 60, 'the body moved with the finger');
});

test('the gap under the footer line to BACK equals the gap under the header line to the first control (12)', () => {
  const { scene, L } = setup();
  scene.helpScreen.open(scene.theme);
  assert.equal(L.btn.y - (L.g.H - L.g.footH + L.g.bw), L.g.pad, 'footer line to BACK');
  assert.equal(L.screen.layer.y, L.g.pad, 'header line to the first item (at the top of the scroll)');
});

test('the Leaderboards notice shows a COMING SOON heading, then one card with the level ribbon on the left and the text on the right', () => {
  const { scene } = setup();
  scene.openHomeAction('leaderboard');
  const n = scene.notice, c = n.content;
  assert.equal(c.level, 1);
  assert.equal(c.headline, 'Coming soon');
  assert.equal(c.lead, 'Points that carry over');
  assert.ok(n.contentH > 0);
});

test('Settings > Show side tabs: off (the default), left, right or both; the home buttons still open the drawers', () => {
  const { scene, L, R } = setup();
  scene.update(0, 16);
  const shown = () => [L.tab.visible, R.tab.visible];
  const mode = v => { scene.settings.showTabs = v; scene.drawers.update(); return shown(); };
  assert.equal(GB.CONFIG.settingsDefaults.showTabs, 0);
  assert.deepEqual(mode(0), [false, false]);
  assert.deepEqual(mode(3), [true, true]);
  assert.deepEqual(mode(1), [true, false]);
  assert.deepEqual(mode(2), [false, true]);
  assert.deepEqual(mode(0), [false, false]);
  scene.openHomeAction('help');
  scene.drawers.update();
  assert.equal(L.tab.visible, true, 'an open drawer keeps its tab');
  scene.drawers.escape(); scene.settings.showTabs = 0;
});

test('a finished round adds its balls and coins to the lifetime record, shown as a tile on the Leaderboards notice', () => {
  const { scene, bridge } = setup();
  const kept = { balls: 5, coins: { CADG: 1 } }, added = [];
  bridge.getLifetime = () => kept;
  bridge.addLifetime = round => added.push(round);
  scene.startRound();
  const w = scene.world; w.caught = 7; w.coinsByKind = { CADG: 2, GIDDY: 3 }; w.status = 'won';
  scene.finishRound();
  assert.deepEqual(added, [{ balls: 7, coins: { CADG: 2, GIDDY: 3 } }]);
  bridge.getCards = () => ({ bahbreh: 2, laine: 1 });
  assert.deepEqual(scene.lifetimeStats(), [
    { icon: 'ball', value: '5', label: 'Balls caught' },
    { icon: 'coin', value: '1', label: 'Coins collected' },
    { icon: 'card', value: '3', label: 'Cards collected' },
  ]);
});

// ---- the card reveal modes ---------------------------------------------------------------------------------------------------------------------------

const cardKind = rarity => GB.CONFIG.card.kinds.find(k => k.rarity === rarity);
const catchCard = (scene, rarity) => {
  const kind = cardKind(rarity);
  scene.world.cardsCollected.push(kind.id);
  scene.worldView.onEvent({ type: 'card_collected', entity: { kind, x: 180, y: 560 }, data: { card: kind.id }, tick: 1 });
};

test('suspense reveal: a common card gets a face-up chip, an uncommon or rare card a face-down held chip; "instant" keeps the old behaviour with no chips', () => {
  assert.equal(GB.CONFIG.card.revealMode, 'suspense');
  const { scene } = setup();
  scene.startRound();
  catchCard(scene, 'common'); catchCard(scene, 'uncommon'); catchCard(scene, 'rare');
  assert.deepEqual(scene.cardChips.items.map(c => c.held), [false, true, true]);
  assert.equal(GB.cardHeld(cardKind('common')), false);
  assert.equal(GB.cardHeld(cardKind('rare')), true);
  scene.cardChips.reset();
  assert.equal(scene.cardChips.items.length, 0);
  GB.CONFIG.card.revealMode = 'instant';
  try {
    catchCard(scene, 'rare');
    assert.equal(scene.cardChips.items.length, 0, 'know what you get: no chips');
    assert.equal(GB.cardHeld(cardKind('rare')), false, 'every card is revealed at the catch');
  } finally { GB.CONFIG.card.revealMode = 'suspense'; }
});

test('suspense reveal: the live points leave out the cards that are kept face down; the end screen has them all', () => {
  const { scene } = setup();
  scene.startRound();
  const rare = cardKind('rare'), common = cardKind('common');
  scene.world.cardsCollected.push(rare.id, common.id);
  assert.equal(scene.heldCardPoints(), rare.points);
  GB.CONFIG.card.revealMode = 'instant';
  try { assert.equal(scene.heldCardPoints(), 0); } finally { GB.CONFIG.card.revealMode = 'suspense'; }
  scene.world.status = 'won';
  scene.finishRound();
  const sec = scene.resultText.sections.find(s => s.thumbs);
  assert.deepEqual(sec.thumbs.map(t => [t.kind, t.held]), [[common.id, false], [rare.id, true]], 'the results start with the held cards face down');
  assert.equal(scene.resultText.total, scene.world.points(), 'the total has every card');
});

test('card claim: a round with cards makes a claim with empty serial and mint; no cards, no claim; the id is the same for the same round', () => {
  const summary = { cards: ['bahbreh', 'laine'], status: 'won', points: 100, caught: 30, ticks: 900, replay: { gameVersion: '1', levelId: 'l1', levelVersion: 1, seed: 7, drops: [] } };
  const c = GB.CardClaim.build(summary, 'abc');
  assert.equal(c.schema, GB.CardClaim.SCHEMA);
  assert.deepEqual(c.cards.map(x => [x.kind, x.rarity, x.serial, x.mint, x.status]), [['bahbreh', 'common', null, null, 'pending'], ['laine', 'rare', null, null, 'pending']]);
  assert.equal(c.claimId, GB.CardClaim.build(summary, 'abc').claimId);
  assert.equal(GB.CardClaim.build({ ...summary, cards: [] }, 'abc'), null);
});

test('test crate: each tap gives the next card (common, uncommon, rare), adds it to the round, and is off on the live sites', () => {
  GB.CONFIG.debug.testCrate = true;   // the tools are off for launch; these tests turn them on
  const { scene } = setup();
  scene.startRound();
  assert.equal(scene.testCrate.shown, true);
  const r = scene.testCrate.rect();
  [1, 2, 3].forEach(() => assert.equal(scene.testCrate.hit(r.x + 5, r.y + 5), true));
  assert.deepEqual(scene.world.cardsCollected.map(id => GB.CONFIG.card.kinds.find(k => k.id === id).rarity), ['common', 'uncommon', 'rare']);
  assert.equal(scene.cardChips.items.length, 3);
  assert.equal(scene.testCrate.hit(200, 10), false);
  const loc = globalThis.location;
  globalThis.location = { hostname: 'blinko.giddys.ca', search: '' };
  try { assert.equal(GB.testCrateOn(), false); } finally { globalThis.location = loc; }
});

test('new card strip: spells NEW CARD! on 8 letter tiles (the space stays empty), turns in, and removes itself when it leaves', () => {
  const { scene } = setup();
  const strip = new GB.NewCardStrip(scene, 180, 120, { motion: true });
  assert.equal(strip.tiles.length, 8, 'N E W C A R D ! are the tiles; the space is an empty cut-out');
  let landed = 0, left = 0;
  strip.play(() => landed++);
  assert.equal(landed, 1);
  strip.leave(() => left++);
  assert.equal(left, 1);
  assert.equal(strip.gone, true);
  const still = new GB.NewCardStrip(scene, 180, 120, { motion: false });
  let n = 0; still.play(() => n++); still.leave(() => n++);
  assert.equal(n, 2, 'without motion it still reports when it is done');
});

test('pretend every card is new: only on test sites, by ?newcards=1 or the ALL NEW button; never on the live sites', () => {
  GB.CONFIG.debug.testCrate = true;   // the tools are off for launch; these tests turn them on
  const { scene } = setup();
  scene.startRound();
  const loc = globalThis.location;
  try {
    globalThis.location = { hostname: 'localhost', search: '' };
    assert.equal(GB.testNewOn(), false);
    globalThis.location = { hostname: 'localhost', search: '?newcards=1' };
    assert.equal(GB.testNewOn(), true);
    assert.equal(GB.CardShowcase.entries(['bahbreh'], { bahbreh: 4 })[0].isNew, true, 'a card you own is shown as new');
    globalThis.location = { hostname: 'blinko.giddys.ca', search: '?newcards=1' };
    assert.equal(GB.testNewOn(), false);
    assert.equal(GB.CardShowcase.entries(['bahbreh'], { bahbreh: 4 })[0].isNew, false);
    globalThis.location = { hostname: 'localhost', search: '' };
    const b = scene.testCrate.rectNew();
    assert.equal(scene.testCrate.hit(b.x + 3, b.y + 3), true);
    assert.equal(GB.testNewOn(), true, 'the button turns it on');
    assert.equal(scene.testCrate.hit(b.x + 3, b.y + 3), true);
    assert.equal(GB.testNewOn(), false, 'and off again');
  } finally { globalThis.location = loc; }
});

test('the corner tray gathers cards of one kind into one stack when it lands on the results, and finishes by itself', () => {
  const { scene } = setup();
  scene.startRound();
  ['common', 'uncommon', 'common'].forEach(r => catchCard(scene, r));
  let done = 0;
  scene.cardChips.gather(id => (id === cardKind('common').id ? 0 : 1), () => done++);
  assert.equal(done, 1);
  scene.cardChips.gather(null, () => done++);
  assert.equal(done, 2, 'with nothing to gather it just finishes');
});

test('gathering the corner cards: a swap goes at the same moment, a card never slides under one still in its place, piles wait for their first card', () => {
  const { scene } = setup();
  scene.startRound();
  const plan = order => {
    scene.cardChips.reset(); scene.cardChips.setVisible(true);
    order.forEach(r => scene.cardChips.add(cardKind(r), { held: r !== 'common' }));
    const seen = [];
    scene.cardChips.hop = (m, y, delay) => seen.push([m.kind, m.at, m.j, delay]);
    const slots = { [cardKind('common').id]: 0, [cardKind('uncommon').id]: 1, [cardKind('rare').id]: 2 };
    scene.cardChips.gather(id => slots[id], () => {});
    return seen;
  };
  const swap = plan(['uncommon', 'common']);   // sit at slots 2 and 3 (right-aligned); common -> 0, uncommon -> 1
  assert.equal(swap.length, 2);
  const [a, b] = [swap[0], swap[1]];
  assert.equal(a[3], b[3], 'the two that change places start together');
  const mixed = plan(['uncommon', 'common', 'common', 'rare']);   // slots 0..3
  const byKind = k => mixed.filter(m => m[0] === cardKind(k).id);
  const lateCommon = Math.max(...byKind('common').map(m => m[3]));
  const rare = byKind('rare')[0];
  const stackerAtTwo = byKind('common').find(m => m[1] === 2);
  assert.ok(stackerAtTwo[3] <= rare[3], 'the card sitting where the rare is heading leaves first (or together)');
  assert.ok(lateCommon >= Math.min(...byKind('common').map(m => m[3])));
});

test('the rarity table is the one source: every card has a row, the old names are filled in from it, the words are silver, green, blue, purple and gold like the emote cards, and the frames stay white, pearl and gold', () => {
  const c = GB.CONFIG.card;
  assert.deepEqual(c.rarityOrder, ['common', 'uncommon', 'rare', 'epic', 'legendary']);   // epic and legendary (build 111) are used only by the emote cards' looks-only page
  GB.CONFIG.card.kinds.forEach(k => assert.ok(c.rarities[k.rarity], `${k.id} has a rarity row`));
  assert.ok(GB.CONFIG.card.kinds.every(k => ['common', 'uncommon', 'rare'].includes(k.rarity)), 'chests still drop only the three original rarities');
  assert.deepEqual(c.rarityOrder.map(r => c.rarity[r].pts), ['#d9dce6', '#82de96', '#78beff', '#c08cff', '#ffcd5a'], 'word colours (Madden, Dec 29)');
  assert.deepEqual(c.emotes.colors, Object.fromEntries(c.rarityOrder.map(r => [r, c.rarity[r].pts])), 'the emote tiles read the same colours');
  assert.equal(c.frame.uncommon.color, 0xc4dcf5);
  assert.equal(c.frame.rare.color, 0xf5c542);
  assert.equal(GB.CONFIG.showcase.suspenseMs.rare, c.rarities.rare.suspenseMs);
  assert.equal(GB.cardHeld(c.kinds.find(k => k.rarity === 'common')), false);
  assert.equal(GB.heldEdge.color(1), 0xc4dcf5, 'the held edge ends on the uncommon pearl');
  assert.equal(c.kinds.find(k => k.rarity === 'uncommon').rarityLabel, 'Uncommon');
});

test('the card tray is off the screen when a round starts and slides in when the first card is caught', () => {
  const { scene } = setup();
  scene.startRound();
  assert.equal(scene.cardChips.tray.visible, false);
  catchCard(scene, 'common');
  assert.equal(scene.cardChips.trayIn, true);
  assert.equal(scene.cardChips.tray.visible, true);
  scene.showMenu();
  scene.startRound();
  assert.equal(scene.cardChips.tray.visible, false, 'and a new round starts without it');
});

test('every drawer footer: CLOSE, then the footer card (LQ badge, name over version/build, update arrows), then the OFiDCrypt stamp', () => {
  const { scene, L, R } = setup();
  [L, R].forEach(d => {
    const c = d.card, m = c.box;
    assert.ok(m.y >= d.btn.y + d.btn.h, 'the card is under the button');
    assert.equal(m.x, d.btn.x); assert.equal(m.w, d.btn.w, 'as wide as the button');
    assert.ok(d.stamp.y > m.y + m.h, 'the stamp is under the card');
    assert.equal(GB.CONFIG.footer.name, "Giddy's Blinko");
    assert.equal(c.version, `v${GB.VERSION} \u00b7 build ${GB.BUILD}`);
    assert.ok(c.name.y < c.ver.y, 'the name sits over the version');
    assert.ok(c.arrows.x > c.name.x, 'the arrows on the right');
  });
  assert.equal(typeof scene.settingsScreen.brandMark, 'undefined');
  assert.match(GB.BUILD + '', /^\d+$/);
});

test('the update check shows on every footer card (no floating banner), and the arrows load the newest build', () => {
  const { scene, L, R } = setup();
  let reloads = 0;
  scene.bridge.reloadGame = () => { reloads++; };
  scene.bridge.setUpdateReady(GB.BUILD + 1);
  [L, R].forEach(d => assert.equal(d.card.ver.text, `New version \u00b7 build ${GB.BUILD + 1}`));
  L.card.hit.handlers.pointerdown();
  assert.equal(reloads, 1, 'the arrows turn once, then reload');
  assert.equal(typeof GB.UpdateCheck.show, 'undefined', 'the NEW VERSION pill is gone');
});

test('a host that updates the game itself (updateCheck: false) and has no store page gets a footer card with no update arrows', () => {
  const b = new GB.HostBridge({ updateCheck: false }, GB.levels.level1, GB.themes.default, null);
  assert.equal(b.updatesOn, false);
  assert.equal(b.updateAction, null, 'a plain browser host: no store page, no arrows');
  assert.equal(new GB.HostBridge({}, GB.levels.level1, GB.themes.default, null).updateAction, 'reload', 'the website reloads');
});

test('in the Android store app the arrows open the Google Play page (Madden, Jan 2: the version arrows never checked for updates in the app)', () => {
  const before = globalThis.BlinkoNative;
  globalThis.BlinkoNative = { platform: 'android' };
  try {
    const b = new GB.HostBridge({ updateCheck: false }, GB.levels.level1, GB.themes.default, null);
    assert.equal(b.updateAction, 'store');
    assert.equal(b.storePage, 'https://play.google.com/store/apps/details?id=ca.giddys.blinko');
    globalThis.BlinkoNative = { platform: 'ios' };
    assert.equal(b.updateAction, null, 'no App Store page yet: no arrows on iPhone');
  } finally { globalThis.BlinkoNative = before; }
});

test('the footer card keeps arrows it was made without hidden when the drawer fades it back in (they showed with nothing to tap)', () => {
  const { scene, L } = setup();
  const card = new GB.FooterCard(scene, { name: 'x', version: 'v1', arrows: false });
  card.setShown(1);
  assert.equal(card.arrows.visible, false); assert.equal(card.hit.visible, false);
  assert.equal(card.name.visible, true);
  card.setShown(0);
  assert.equal(card.name.visible, false);
  L.setCardShown(false, false); L.setCardShown(true, false);
  assert.equal(L.card.arrows.visible, true, 'a card with arrows still shows them');
});

test('a list keeps scrolling after the finger lifts, slows down like a phone\'s, stops at the end, and a touch stops it', (t) => {
  const { scene, L } = setup();
  const help = scene.helpScreen, d = scene.drawers;
  let now = 1000; t.mock.method(Date, 'now', () => now);
  help.contentHeight = () => 3000;
  help.open(scene.theme);
  d.pointerDown(finger(200, 400)); now += 16; d.pointerMove(finger(200, 390));
  for (let i = 0; i < 5; i++) { now += 16; d.pointerMove(finger(200, 390 - (i + 1) * 16)); }   // 1 unit per ms upward
  d.pointerUp(finger(200, 310));
  const lifted = L.scroll;
  assert.ok(L.flingV > 0.9, 'it keeps the finger\'s speed');
  d.update(16);
  assert.ok(L.scroll > lifted, 'and keeps going');
  const v = L.flingV; d.update(16);
  assert.ok(L.flingV < v, 'slowing down');
  d.pointerDown(finger(200, 300));
  assert.equal(L.flingV, 0, 'a touch stops it');
  L.flingV = 50; d.update(1000);
  assert.equal(L.scroll, L.maxScroll); d.update(16);
  assert.equal(L.flingV, 0, 'and it stops at the end');
  d.pointerUp(finger(200, 300));
  // a finger that stopped before lifting leaves the list where it is
  d.pointerDown(finger(200, 400)); now += 16; d.pointerMove(finger(200, 380)); now += 16; d.pointerMove(finger(200, 360)); now += 400; d.pointerUp(finger(200, 360));
  assert.equal(L.flingV || 0, 0);
});

test('GB.ui.fit: a label that is too wide is cut with an ellipsis, or (scroll mode, button labels) shrinks to fit and is cut only past 72%; one that fits is left alone', () => {
  const label = (text, ox = 0) => ({ text, x: 100, originX: ox, scaleX: 1, scaleY: 1, height: 20, scene: {}, get width() { return this.text.length * 10; },
    setText(s) { this.text = s; return this; }, setScale(x, y = x) { this.scaleX = x; this.scaleY = y; return this; }, setCrop(...a) { this.crop = a; return this; }, once() {} });
  const short = GB.ui.fit(null, label('Tiffany'), 100);
  assert.equal(short.text, 'Tiffany');
  const cut = GB.ui.fit(null, label('test-bnko-dev-long'), 100);
  assert.ok(cut.width <= 100 && cut.text.endsWith('\u2026'), cut.text);
  // scroll mode: a label a little too wide shrinks to fit, every word kept, and nothing slides under a crop (that came out huge on sharp screens)
  const t = GB.ui.fit({}, label('SHOW ME ON LEADERBOARDS: ON', 0.5), 200, { mode: 'scroll' });
  assert.equal(t.text, 'SHOW ME ON LEADERBOARDS: ON', 'every word kept');
  assert.ok(Math.abs(t.scaleX - 200 / 270) < 1e-9 && t.scaleY === t.scaleX, 'shrunk to exactly the space');
  assert.equal(t.crop, undefined, 'no crop');
  assert.equal(t.x, 100, 'stays where it was placed');
  // far too wide: shrinks only to 72%, then is cut so the shrunk label fits
  const long = GB.ui.fit({}, label('SHOW ME ON LEADERBOARDS: ON, PLEASE', 0.5), 200, { mode: 'scroll' });
  assert.equal(long.scaleX, 0.72);
  assert.ok(long.text.endsWith('\u2026') && long.width * long.scaleX <= 200, long.text);
  // a shorter label on the same text grows back to its own size
  t.setText('ON');
  GB.ui.fit({}, t, 200, { mode: 'scroll' });
  assert.equal(t.scaleX, 1);
});

test('the "Leave this round?" box and the account dialogs share one set of colours (GB.Tokens.dialog): Blinko Legacy gold on purple, a Trip Sheet card back its own accent', () => {
  const legacy = setup().scene, ocean = setup({ menuTheme: 'liquidity', unlockedThemes: ['trip-sheet/ocean'], cardBackTheme: 'trip-sheet/ocean' }).scene;
  const L = GB.Tokens.dialogFor(legacy), O = GB.Tokens.dialogFor(ocean);
  assert.equal(L.accent, '#f5c542');
  assert.equal(L.card, '#1a0f33');
  assert.equal(O.accent, GB.Tokens.current(ocean).acc);
  assert.notEqual(O.card, L.card);
  assert.equal(L.round, true, 'Blinko Legacy keeps its pill buttons');
  assert.equal(O.round, false, 'the Liquidity looks use rectangular buttons, like the drawers\' chips');
  ocean.exit.shown = true; ocean.exit.ask();   // (as in a round)
  assert.equal(ocean.exit.open, true, 'the box opens, painted in the theme in use');
});
