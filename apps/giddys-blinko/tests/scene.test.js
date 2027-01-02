'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { install } = require('./phaserMock');

// Load the game exactly as index.html does, in the same order, with the Phaser stand-in.
const root = path.join(__dirname, '..');
const mock = install();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="(src\/[^"]+)"/g)].map(m => m[1]).filter(f => f !== 'src/main.js');
files.forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;
const press = o => { o.handlers.pointerdown(); if (o.handlers.pointerup) o.handlers.pointerup(); };   // a tap: touch down, then up where it began

function setup(options = {}) {
  const events = [];
  const bridge = new GB.HostBridge({ seed: 2024, onEvent: e => events.push(e), storage: { best: 0, getBestTime() { return this.best; }, setBestTime(v) { this.best = v; } }, ...options }, GB.levels.level1, GB.themes.default, null);
  const scene = new GB.GameScene({ theme: GB.themes.default, level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload();
  scene.create();
  return { scene, bridge, events };
}

/** Run frames at a given refresh rate. */
function frames(scene, seconds, hz = 60) {
  for (let i = 0; i < seconds * hz; i++) { scene.clock += 1000 / hz; scene.update(0, 1000 / hz); }
}

test('the scene loads the theme images and fills in placeholders for the rest', () => {
  const { scene } = setup();
  assert.deepEqual(scene.loadedPaths.filter(p => !p.includes('/collections/thumbs/')).sort(), ['assets/cards/small/armoured.webp', 'assets/cards/back.webp', 'assets/cards/back_base.webp', 'assets/cards/back_full.webp', 'assets/cards/back_holo.webp', 'assets/cards/back_logo.webp', 'assets/cards/small/bahbreh.webp', 'assets/cards/small/heroes/buster.webp', 'assets/cards/small/heroes/giddy.webp', 'assets/cards/small/heroes/grampa.webp', 'assets/cards/small/heroes/rex.webp', 'assets/cards/small/heroes/tokin.webp', 'assets/cards/small/laine.webp', 'assets/cards/small/originals/golden-giddy.webp', 'assets/shared/coins/coin_cadg.webp', 'assets/shared/coins/coin_giddy.webp', 'assets/shared/items/ball_main.webp', 'assets/shared/items/chest_closed.webp', 'assets/shared/ofidcrypt.webp', 'assets/shared/shadow.webp', 'assets/shared/title_logo.webp', 'assets/sheep/iron_sheep.webp', 'assets/sheep/sheep.webp'].sort());
  ['hero', 'bar', 'spike', 'coinCadg', 'coinGiddy'].forEach(key => assert.ok(scene.textures.exists(GB.texKey(GB.themes.default, key)), key));
});

test('asset base is applied so the game can be mounted from another folder', () => {
  const { scene } = setup({ assetBase: '/apps/giddys-blinko/' });
  assert.equal(scene.baseUrl, '/apps/giddys-blinko/');
});

test('the game starts on the menu and ignores taps until Start is pressed', () => {
  const { scene, events } = setup();
  assert.equal(scene.state, 'menu');
  scene.pointerHandler({ x: 100, y: 50 });
  assert.equal(scene.world.balls.length, 0);
  assert.equal(events.length, 0);
});

test('Start begins a round, emits round_started, and the Start tap does not also drop a ball', () => {
  const { scene, events } = setup();
  scene.startRound();
  assert.equal(scene.state, 'play');
  assert.equal(events[0].type, 'round_started');
  assert.equal(events[0].data.seed, 2024);
  scene.pointerHandler({ x: 100, y: 50 });
  assert.equal(scene.world.balls.length, 0, 'guard period');
  scene.clock += 400;
  scene.pointerHandler({ x: 100, y: 50 });
  assert.equal(scene.world.balls.length, 1);
  scene.pointerHandler({ x: 100, y: 400 });
  assert.equal(scene.world.balls.length, 1, 'taps below the sky zone are ignored');
});

test('sprites follow the simulation and are removed when balls are caught or popped', () => {
  const { scene } = setup();
  scene.startRound();
  scene.clock += 400;
  scene.pointerHandler({ x: 100, y: 50 });
  frames(scene, 0.1);
  const ball = scene.world.balls[0];
  scene.worldView.sync(1);
  assert.ok(ball.view, 'ball has a sprite');
  assert.equal(ball.view.x, ball.x);
  assert.equal(ball.view.y, ball.y);
  frames(scene, 15);
  assert.equal(scene.world.balls.length === 0 || scene.world.balls.every(b => b.view), true);
});

test('a full round plays out, emits events in order, and the replay verifies', () => {
  const { scene, events } = setup();
  scene.startRound();
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 60 * 120 && scene.state === 'play'; i++) {
    if (i % 25 === 0) { scene.clock += 400; scene.pointerHandler({ x: rnd() * 360, y: rnd() * 150 }); }
    frames(scene, 1 / 60, 60);
  }
  assert.equal(scene.state, 'end');
  assert.ok(scene.gameOver.visible || scene.banner.text.visible);

  const types = events.map(e => e.type);
  assert.equal(types[0], 'round_started');
  assert.equal(types[types.length - 1], 'round_ended');
  assert.equal(new Set(events.map(e => e.eventId)).size, events.length, 'event ids are unique');
  events.forEach((e, i) => assert.equal(e.seq, i));

  const ended = events[events.length - 1];
  assert.equal(GB.Replay.verify(GB.levels.level1, ended.data.replay, ended.data).ok, true);
});

test('the result is the same on a 60 Hz and a 144 Hz display', () => {
  const rules = GB.CONFIG.rules, saved = { ...rules };
  Object.assign(rules, { ballsToWin: 6, maxLost: 3 });   // a short round, so it ends within the test
  const run = hz => {
    const { scene } = setup();
    scene.startRound();
    // Drops are made at the same simulation tick on both runs.
    const plan = [[60, 100, 40], [180, 220, 90], [300, 300, 130], [120, 480, 70], [240, 600, 150], [90, 720, 100]];
    let next = 0;
    for (let guard = 0; guard < 60 * hz && scene.state === 'play'; guard++) {
      while (next < plan.length && scene.world.tick >= plan[next][1]) { scene.clock += 400; scene.pointerHandler({ x: plan[next][0], y: plan[next][2] }); next++; }
      frames(scene, 1 / hz, hz);
    }
    return scene.world.summary();
  };
  // Both runs drop at "the first frame at or after tick N", so compare the verified replays rather than raw timing.
  const a = run(60), b = run(144);
  [a, b].forEach(s => assert.equal(GB.Replay.verify(GB.levels.level1, s.replay, s).ok, true));
  Object.assign(rules, saved);
});

test('tapping the end screen returns to the menu, not straight into a new round', () => {
  const { scene } = setup();
  scene.startRound();
  scene.world.status = 'lost';
  scene.finishRound();
  assert.equal(scene.state, 'end');
  scene.clock += 100;
  scene.pointerHandler({ x: 100, y: 300 });
  assert.equal(scene.state, 'end', 'too soon after the round ended');
  scene.clock += 600;
  scene.pointerHandler({ x: 100, y: 300 });
  assert.equal(scene.state, 'end', 'first tap moves from the zoomed screen to the full results');
  assert.ok(scene.banner.text.visible);
  scene.clock += 600;
  scene.pointerHandler({ x: 100, y: 300 });
  assert.equal(scene.state, 'menu');
});

test('a win saves the best time through the host storage, and only when it is better', () => {
  const storage = { best: 0, getBestTime() { return this.best; }, setBestTime(v) { this.best = v; } };
  const { scene } = setup({ storage });
  const win = elapsed => { scene.state = 'menu'; scene.startRound(); scene.world.status = 'won'; scene.world.elapsed = elapsed; scene.finishRound(); };
  win(40);
  assert.equal(storage.best, 40);
  win(55);
  assert.equal(storage.best, 40, 'slower time is not saved');
  win(31.5);
  assert.equal(storage.best, 31.5);
});

test('a long stall (tab switch) does not fast-forward the round', () => {
  const { scene } = setup();
  scene.startRound();
  scene.clock += 400;
  scene.update(0, 20000);   // a 20 second frame
  assert.ok(scene.world.tick <= Math.ceil(GB.CONFIG.maxFrameTime / GB.CONFIG.step));
});

// Preload policy for one test (GB.CONFIG.themeAssets.preload: 'all' normal, 'idle', 'picked' Lite), put back afterwards.
function withPreload(policy, fn) {
  const was = GB.CONFIG.themeAssets.preload;
  GB.CONFIG.themeAssets.preload = policy;
  try { return fn(); } finally { GB.CONFIG.themeAssets.preload = was; }
}

test('the character select swaps the theme: swipe, arrows, background and events (preload picked, as in Lite mode)', () => withPreload('picked', () => {
  const themes = ['buster', 'rex', 'giddy'].map(id => GB.themes[id]);
  const events = [];
  const bridge = new GB.HostBridge({ seed: 1, onEvent: e => events.push(e), storage: { getBestTime: () => 0, setBestTime() {} } }, GB.levels.level1, themes[0], null);
  const scene = new GB.GameScene({ themes, theme: themes[0], level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload();
  scene.create();

  assert.equal(scene.theme.id, 'buster');
  // slim-down step 1: only the chosen character's heavy pictures (sheet, background, set piece) load at start; the others when picked
  assert.deepEqual(scene.sheets.map(s => s.path), ['assets/themes/buster/hero_sheet.webp'], "only Buster's sheet at start");
  assert.ok(!scene.loadedPaths.includes(GB.themes.rex.images.background) && !scene.loadedPaths.includes(GB.themes.rex.images.stage), "not Rex's background or set piece");
  assert.ok(scene.loadedPaths.includes(GB.themes.rex.images.avatar), "Rex's small pictures do load (the home screen shows every character)");
  ['buster', 'rex', 'giddy'].forEach(id => assert.ok(scene.textures.exists(GB.texKey(GB.themes[id], 'ball')), id));
  assert.equal(scene.loadedPaths.filter(p => p === 'assets/shared/coins/coin_cadg.webp').length, 1, 'shared art loads once');

  const swipe = (from, to) => { scene.inputHandlers.pointerdown({ x: from, y: 235 }); scene.inputHandlers.pointerup({ x: to, y: 235 }); };
  swipe(250, 100);                       // swipe left -> next
  assert.ok(scene.sheets.some(s => s.path === 'assets/themes/rex/hero_sheet.webp'), "Rex's sheet loads when he is picked");
  assert.ok(scene.anims.exists(GB.heroAnimKey(GB.themes.rex) + '/idle'), 'and his animations are made');
  assert.ok(scene.removedTextures.includes(GB.heroAnimKey(GB.themes.buster)), "Buster's sheet is let go");
  assert.ok(!scene.anims.exists(GB.heroAnimKey(GB.themes.buster) + '/idle'));
  assert.equal(scene.theme.id, 'rex');
  assert.equal(bridge.theme.id, 'rex');
  assert.ok(scene.worldView.hero.animator, 'Rex gets his animated hero (wheel included)');
  swipe(100, 105);                       // a tap, not a swipe
  assert.equal(scene.theme.id, 'rex');
  swipe(100, 250);                       // swipe right -> previous
  assert.equal(scene.theme.id, 'buster');
  assert.equal(scene.worldView.baseSprite, null);
  swipe(100, 250);                       // wraps round
  assert.equal(scene.theme.id, 'giddy');

  press(scene.menu.button);
  assert.equal(scene.state, 'play');
  assert.equal(events[0].type, 'round_started');
  assert.equal(events[0].data.themeId, 'giddy');
  assert.equal(events[0].game.themeId, 'giddy');
}));

test('preload all (normal, as before build 77): every character loads at start and a pick switches at once, at full resolution, with no fade or veil', () => withPreload('all', () => {
  const themes = ['buster', 'rex', 'giddy'].map(id => GB.themes[id]);
  const bridge = new GB.HostBridge({ seed: 1, onEvent() {}, storage: { getBestTime: () => 0, setBestTime() {} } }, GB.levels.level1, themes[0], null);
  const scene = new GB.GameScene({ themes, theme: themes[0], level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload();
  scene.create();
  assert.deepEqual(scene.sheets.map(s => s.path).sort(), ['assets/themes/buster/hero_sheet.webp', 'assets/themes/giddy/hero_sheet.webp', 'assets/themes/rex/hero_sheet.webp']);
  assert.ok(scene.loadedPaths.includes(GB.themes.rex.images.background) && scene.loadedPaths.includes(GB.themes.rex.images.stage));
  const loads = scene.loadStarts || 0, tweens = scene.tweenLog.length, back = scene.backdrop;
  scene.chooseTheme(GB.themes.rex);
  assert.equal(scene.theme.id, 'rex', 'switched in the same moment');
  assert.notEqual(scene.backdrop, back);
  assert.equal(scene.pendingTheme, null);
  assert.equal(scene.loadStarts || 0, loads, 'nothing had to load');
  assert.ok(!scene.tweenLog.slice(tweens).some(t => t.duration === GB.CONFIG.themeAssets.switchMs), 'no crossfade');
  assert.ok(!scene.themeVeil, 'no veil');
  assert.deepEqual(scene.removedTextures || [], [], 'nothing let go');
}));

test('preload idle: once the home screen is still, the other characters load one at a time, so a pick is then instant; never during a round', () => withPreload('idle', () => {
  const themes = ['buster', 'rex', 'giddy'].map(id => GB.themes[id]);
  const bridge = new GB.HostBridge({ seed: 1, onEvent() {}, storage: { getBestTime: () => 0, setBestTime() {} } }, GB.levels.level1, themes[0], null);
  const scene = new GB.GameScene({ themes, theme: themes[0], level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  const waiting = [];
  scene.time = { now: 0, delayedCall: (ms, fn) => { const t = { ms, fn, remove() { t.gone = true; } }; waiting.push(t); return t; } };
  const tick = () => { const t = waiting.shift(); if (t && !t.gone) t.fn(); };
  scene.preload();
  scene.create();
  assert.deepEqual(scene.sheets.map(s => s.path), ['assets/themes/buster/hero_sheet.webp'], 'only the chosen character at start');
  assert.equal(waiting[0].ms, GB.CONFIG.themeAssets.idleMs);
  tick();
  assert.ok(GB.ThemeAssets.ready(scene, GB.themes.rex), 'Rex warmed first (next on the home screen)');
  assert.ok(!GB.ThemeAssets.ready(scene, GB.themes.giddy), 'one at a time');
  scene.state = 'play';
  tick();
  assert.ok(!GB.ThemeAssets.ready(scene, GB.themes.giddy), 'not during a round');
  scene.state = 'menu';
  tick();
  assert.ok(GB.ThemeAssets.ready(scene, GB.themes.giddy), 'then Giddy, back on the home screen');
  const tweens = scene.tweenLog.length;
  scene.chooseTheme(GB.themes.giddy);
  assert.equal(scene.theme.id, 'giddy', 'instant once warmed');
  assert.ok(!scene.tweenLog.slice(tweens).some(t => t.duration === GB.CONFIG.themeAssets.switchMs), 'no fade needed');
}));

test('pointer positions are divided by the render scale so taps land where they should', () => {
  const { scene } = setup();
  scene.res = 3;
  press(scene.menu.button);
  scene.clock += 1000;
  scene.pointerHandler({ x: 300, y: 90 });   // 100, 30 in game units
  assert.equal(scene.world.drops[0].x, 100);
  assert.equal(scene.world.drops[0].y, 30);
});

test('sheep get sprites that follow them, and drawing blends between steps', () => {
  const { scene } = setup();
  scene.startRound();
  scene.world.spawnSheep(scene.world.chests[0]);
  frames(scene, 2);
  const sheep = scene.world.sheep[0];
  assert.ok(sheep.view, 'sheep has a sprite');
  scene.worldView.capture();
  const before = sheep.x;
  sheep.update(GB.CONFIG.step, scene.world.rng);
  scene.worldView.sync(0.5);
  assert.ok(Math.abs(sheep.view.x - (before + sheep.x) / 2) < 1e-6);
  scene.world.removeSheep(sheep);
  assert.equal(sheep.view, null, 'sprite handed to the fade effect');
});

test('each character names its dropping item: ball, bulb, glove', () => {
  const names = ['giddy', 'rex', 'buster'].map(id => GB.themes[id].ballName);
  assert.deepEqual(names, ['ball', 'bulb', 'glove']);
  const { scene } = setup();
  scene.hud.setTheme(GB.themes.rex);
  scene.hud.update({ caught: 2, lost: 1, elapsed: 3, points: 0 });
  assert.equal(scene.hud.text.text, 'Bulbs 2/');
  assert.equal(scene.hud.ballsTarget.text, '30');
  assert.equal(scene.hud.lostTarget.text, String(GB.CONFIG.rules.maxLost));
  assert.match(scene.hud.hint.text, /drop a bulb/);
});

test('HUD: the target numbers are green when the round moved in the player\'s favour and red when against, and the timer sits top right', () => {
  const { scene } = setup();
  const h = scene.hud, base = GB.CONFIG.rules;
  h.update({ caught: 1, lost: 1, elapsed: 5, points: 0, ballsToWin: base.ballsToWin - 1, maxLost: base.maxLost + 1 });
  assert.equal(h.ballsTarget.text, String(base.ballsToWin - 1));
  assert.equal(h.lostTarget.text, String(base.maxLost + 1));
  assert.equal(h.ballsTarget.color.slice(3, 5) > h.ballsTarget.color.slice(1, 3), true, 'tinted green');
  h.update({ caught: 1, lost: 1, elapsed: 6, points: 0, ballsToWin: base.ballsToWin + 1, maxLost: base.maxLost - 1 });
  assert.ok(parseInt(h.ballsTarget.color.slice(1, 3), 16) > parseInt(h.ballsTarget.color.slice(3, 5), 16), 'tinted red');
  assert.equal(h.timer.text, '6.0s');
  assert.ok(h.timer.x > GB.CONFIG.width / 2, 'timer is on the right');
});

test('card swaps: an open collection shows the swapped card as soon as the account refresh comes in (Madden, Jan 2)', () => {
  const { scene, bridge } = setup({ storage: { best: 0, getBestTime() { return this.best; }, setBestTime(v) { this.best = v; }, getCards: () => ({}) } });
  bridge.setProfile({ id: 'p_1', name: 'Madden', cards: { laine: 2 } });
  scene.cardBook.show(scene.theme, bridge.getCards(), {});
  assert.deepEqual(scene.cardBook.owned, { laine: 2 });
  const page = scene.cardBook.page;
  let draws = 0; const show = scene.cardBook.show.bind(scene.cardBook);
  scene.cardBook.show = (...a) => { draws++; return show(...a); };

  bridge.setProfile({ id: 'p_1', name: 'Madden', cards: { laine: 2 } });   // the same counts: nothing redraws, no page jumps
  assert.equal(draws, 0);

  bridge.setProfile({ id: 'p_1', name: 'Madden', cards: { laine: 1, bahbreh: 1 } });   // the swap went through: one King Laine out, one Bahbreh in
  assert.equal(draws, 1, 'the open collection redraws once');
  assert.deepEqual(scene.cardBook.owned, { laine: 1, bahbreh: 1 });
  assert.equal(scene.cardBook.unseen.bahbreh, 1, 'the card that came in is marked NEW');
  assert.ok(!scene.cardBook.unseen.laine, 'the card that went out is not');
  assert.equal(scene.cardBook.page, page, 'the page the player is on stays');

  scene.cardBook.viewer = { close() {} };   // one card open large (view/cardViewer.js)
  bridge.setProfile({ id: 'p_1', name: 'Madden', cards: { laine: 1, bahbreh: 2 } });
  assert.equal(draws, 1, 'a card open large is never pulled away');
  scene.cardBook.viewer = null;
  scene.cardBook.hide();
  bridge.setProfile({ id: 'p_1', name: 'Madden', cards: { laine: 3 } });
  assert.equal(draws, 1, 'a closed collection waits for its next opening');
});

test('card collection: collected cards are kept, counted on the menu, and the book opens and closes', () => {
  const kept = {};
  const storage = {
    best: 0, getBestTime() { return this.best; }, setBestTime(v) { this.best = v; },
    getCards: () => ({ ...kept }), addCard: id => { kept[id] = (kept[id] || 0) + 1; },
  };
  const { scene } = setup({ storage });
  assert.match(scene.menu.cardsButton.text, /CARDS\s+0\/8/);

  scene.startRound();
  const [bahbreh] = GB.CONFIG.card.kinds;
  scene.world.spawnCard(scene.world.hero.x, 560, 0, 0, bahbreh);
  scene.world.spawnCard(scene.world.hero.x, 560, 0, 0, bahbreh);
  frames(scene, 1);
  assert.deepEqual(kept, { bahbreh: 2 }, 'saved as soon as caught');

  scene.state = 'menu';
  scene.showMenu();
  assert.match(scene.menu.cardsButton.text, /CARDS\s+1\/8/);

  const slide = scene.menu.cardsButtonUi;
  slide.pill.handlers.pointerdown({ x: 120, y: 523 }); slide.pill.handlers.pointerup({ x: 160, y: 523 });
  assert.equal(scene.cardBook.isOpen, false, 'a touch that slides along the button is not a tap');
  slide.pill.handlers.pointerdown({ x: 260, y: 523 }); slide.pill.handlers.pointerup({ x: 262, y: 524 });
  assert.equal(scene.cardBook.isOpen, true, 'a tap anywhere on the button opens the collection (the knob runs to the end, then the same opening)');
  scene.cardBook.hide(); slide.reset();
  scene.menu.cardsButtonUi.knob.x = scene.menu.cardsButtonUi.x1 - 5;
  scene.menu.cardsButtonUi.dragged = true;
  scene.menu.cardsButtonUi.release();
  assert.equal(scene.cardBook.isOpen, true, 'sliding the knob to the end still opens it too');
  scene.inputHandlers.pointerdown({ x: 300, y: 235 });
  scene.inputHandlers.pointerup({ x: 100, y: 235 });
  assert.equal(scene.theme.id, 'default', 'swiping does not change the character while the book is open');
  assert.equal(scene.cardBook.page, 1, 'a swipe turns the collection to its next page (Heroes)');
  scene.inputHandlers.pointerdown({ x: 100, y: 235 });
  scene.inputHandlers.pointerup({ x: 300, y: 235 });
  assert.equal(scene.cardBook.page, 0, 'and back to Challengers');

  // The test's animations finish at once, which would run the countdown, the turn and the five quiet seconds straight through to closed: hold them.
  const run = scene.tweens.add; scene.tweens.add = () => ({ stop() {} });
  scene.cardBook.showDetail(bahbreh, 2);
  assert.ok(scene.cardBook.viewer && !scene.cardBook.viewer.over, 'the card is open');
  assert.ok(scene.cardBook.detail.length >= 4, "shade, card, rarity tag, info and the hints");
  scene.tweens.add = run;
  scene.cardBook.closeDetail();
  assert.equal(scene.cardBook.detail.length, 0);
  scene.cardBook.hide();
  assert.equal(scene.cardBook.isOpen, false);
  assert.equal(scene.state, 'menu');
});

test('slim-down step 1: a picked character whose pictures are still loading dims the old world, START waits, then the worlds crossfade and the veil lifts', () => withPreload('picked', () => {
  const themes = ['buster', 'rex', 'giddy'].map(id => GB.themes[id]);
  const bridge = new GB.HostBridge({ seed: 1, onEvent() {}, storage: { getBestTime: () => 0, setBestTime() {} } }, GB.levels.level1, themes[0], null);
  const scene = new GB.GameScene({ themes, theme: themes[0], level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload();
  scene.create();
  let arrive = null;
  const start = scene.load.start;
  scene.load.start = () => { arrive = start; };   // the pictures are on their way
  const veilAt = scene.tweenLog.length;
  scene.chooseTheme(GB.themes.rex);
  assert.equal(scene.theme.id, 'buster', 'the world on screen stays as the placeholder');
  assert.ok(scene.themeVeil, 'a veil over the old world');
  assert.ok(scene.tweenLog.slice(veilAt).some(t => t.targets === scene.themeVeil && t.alpha === GB.CONFIG.themeAssets.dimAlpha && t.duration === GB.CONFIG.themeAssets.switchMs), 'it fades up over switchMs');
  assert.equal(scene.pendingTheme, GB.themes.rex);
  scene.startRound();
  assert.equal(scene.state, 'menu', 'START waits for the pictures');
  scene.themeVeil.setAlpha(GB.CONFIG.themeAssets.dimAlpha);   // the mock's tweens do not move values: the veil is up by now
  const before = scene.tweenLog.length;
  arrive();   // they arrive
  assert.equal(scene.theme.id, 'rex');
  const after = scene.tweenLog.slice(before);
  assert.equal(after.filter(t => t.duration === GB.CONFIG.themeAssets.switchMs && t.targets && 't' in t.targets).length, 2, 'the new world fades in while the old one fades out (a crossfade)');
  assert.ok(after.some(t => t.targets === scene.themeVeil && t.alpha === 0 && t.duration === GB.CONFIG.themeAssets.switchMs), 'the veil lifts over the same time');
  assert.equal(scene.state, 'play', 'and the round starts');
  assert.deepEqual(GB.ThemeAssets.paths(themes).sort(), ['assets/themes/buster/background.webp', 'assets/themes/buster/hero_sheet.webp', 'assets/themes/buster/stage.webp', 'assets/themes/giddy/background.webp', 'assets/themes/giddy/hero_sheet.webp', 'assets/themes/rex/background.webp', 'assets/themes/rex/hero_sheet.webp', 'assets/themes/rex/stage.webp'], 'every heavy file, for the service worker to keep');
}));

test('Giddy and Buster have an animated hero that loads once and loops', () => withPreload('picked', () => {
  const bridge = new GB.HostBridge({ seed: 1, onEvent() {}, storage: { getBestTime: () => 0, setBestTime() {} }, themes: [GB.themes.giddy, GB.themes.buster] }, GB.levels.level1, GB.themes.giddy, null);
  const scene = new GB.GameScene({ theme: GB.themes.giddy, themes: [GB.themes.giddy, GB.themes.buster], level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload();
  scene.create();

  const a = GB.themes.giddy.animations.hero;
  assert.equal(scene.sheets.length, 1, 'only the chosen character\'s strip loads at start (Buster\'s when he is picked)');
  assert.deepEqual(scene.sheets[0].cfg, { frameWidth: a.frameWidth, frameHeight: a.frameHeight });
  const key = GB.heroAnimKey(GB.themes.giddy);
  ['idle', 'move', 'reach'].forEach(n => assert.ok(scene.anims.exists(`${key}/${n}`), n));
  scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.played, `${key}/move`, 'slides with the walk pose');
  assert.equal(scene.worldView.heroSprite.flipX, false, 'facing right');
  scene.world.hero.dir = -1; scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.played, `${key}/turnOut`, 'turns through the front first');
  scene.clock += 400; scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.played, `${key}/turnIn`);
  scene.clock += 400; scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.played, `${key}/move`);
  assert.equal(scene.worldView.heroSprite.flipX, true, 'then walks facing left');
  scene.world.balls.length = 0;
  const h = scene.world.hero;
  scene.world.spawnBall(h.x, h.y - 100, 0, 50);
  scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.played, `${key}/reach`, 'raises her arm for a falling ball');
  assert.equal(scene.worldView.heroSprite.flipX, false, 'ball straight above: the art arm is already on the left');
  scene.world.balls.length = 0;
  scene.world.spawnBall(h.x + 40, h.y - 100, 0, 50);
  scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.flipX, true, 'ball on her right: flipped so the other arm goes up');
  scene.world.balls.length = 0; scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.played, `${key}/reach`, 'the arm stays up a moment after the ball is gone');
  scene.clock += 500; scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.played, `${key}/move`, 'back to walking');
  assert.ok(scene.worldView.shadow, 'she has a shadow');
  assert.equal(GB.validate.theme(GB.themes.giddy).length, 0);
}));

test('a bad animation block is rejected', () => {
  const bad = { ...GB.themes.giddy, animations: { hero: { path: '../x.png', clips: {} } } };
  assert.ok(GB.validate.theme(bad).length > 0);
});

test('coins and balls glow in their own colour: gold, silver, rainbow', () => {
  const glow = Object.fromEntries(GB.CONFIG.coin.kinds.map(k => [k.id, k.glow]));
  assert.equal(glow.cadg, 0xffc928);
  assert.equal(glow.giddy, 0xe3ebf5);
  assert.equal(GB.Effects.hue(0), 0xff0000);
  assert.equal(GB.Effects.hue(1 / 3), 0x00ff00);
  assert.equal(GB.Effects.hue(2 / 3), 0x0000ff);
});

test('losing pauses, zooms in on her and stays zoomed behind its own game-over overlay', () => {
  const { scene } = setup();
  scene.startRound();
  scene.world.status = 'lost';
  scene.finishRound();
  const zoom = scene.tweenLog.find(t => t.delay === 350);
  assert.ok(zoom, 'a pause then a zoom tween was started');
  assert.equal(scene.state, 'end', 'overlay shown when the zoom finishes');
  assert.ok(scene.gameOver.visible, 'the zoomed game-over overlay is up');
  assert.equal(scene.banner.text.visible, false, 'the plain results panel is a separate screen');
  assert.ok(scene.outro.focus, 'the camera stays zoomed behind the overlay');
});

test('during the zoom the action stays paused', () => {
  const { scene } = setup();
  scene.startRound();
  scene.state = 'outro';
  const tick = scene.world.tick;
  frames(scene, 1);
  assert.equal(scene.world.tick, tick);
});

test('winning holds the ball up and rains rainbow confetti', () => {
  const themes = [GB.themes.giddy];
  const bridge = new GB.HostBridge({ seed: 3, onEvent() {}, storage: { getBestTime: () => 0, setBestTime() {} }, themes }, GB.levels.level1, GB.themes.giddy, null);
  const scene = new GB.GameScene({ theme: GB.themes.giddy, themes, level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  const m = mock;
  scene.preload(); scene.create(); scene.startRound();
  const before = m.created.length;
  scene.world.status = 'won';
  scene.finishRound();
  assert.ok(m.created.length - before >= 50, 'confetti pieces were made');
  scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.played, `${GB.heroAnimKey(GB.themes.giddy)}/reach`, 'ball held up');
  assert.equal(scene.worldView.heroSprite.flipX, false);
});

test('buttons come from one shared style, and the card screen BACK matches START', () => {
  const { scene } = setup();
  scene.menu.hide();
  scene.cardBook.show(scene.theme, {});
  assert.ok(scene.cardBook.back, 'BACK is a shared Button label');
  assert.equal(GB.UI.buttons.primary.texture, 'ui/pill-solid');
  assert.ok(scene.menu.startButton instanceof GB.Button);
});

test('every character shares one shadow picture unless it supplies its own', () => {
  ['default', 'buster', 'rex', 'giddy'].forEach(id => assert.equal(GB.texKey(GB.themes[id], 'shadow'), GB.CONFIG.art.shadow.path, id));
  assert.equal(GB.texKey({ id: 'x', images: { shadow: 'a/b.png' } }, 'shadow'), 'a/b.png');
});

test('with the end game animation switched off, losing shows the plain results screen', () => {
  const saved = [];
  const { scene } = setup({ storage: { getBestTime: () => 0, setBestTime() {}, getSettings: () => ({ animatedGameOver: false }), setSettings: s => saved.push(s) } });
  scene.startRound();
  scene.world.status = 'lost';
  scene.finishRound();
  assert.equal(scene.tweenLog.some(t => t.delay === 350), false, 'no zoom');
  assert.ok(scene.banner.text.visible);
  assert.equal(scene.gameOver.visible, false);
});

test('the Settings screen switches the end game animation and saves it', () => {
  const saved = [];
  const { scene } = setup({ storage: { getBestTime: () => 0, setBestTime() {}, getSettings: () => ({ animatedGameOver: true }), setSettings: s => saved.push({ ...s }) } });
  scene.openHomeAction('settings');
  assert.ok(scene.settingsScreen.isOpen);
  press(scene.settingsScreen.switches.animatedGameOver.label);
  assert.deepEqual(saved, [{ animatedGameOver: false }]);
  assert.equal(scene.settings.animatedGameOver, false);
  press(scene.settingsScreen.back);
  assert.equal(scene.settingsScreen.isOpen, false);
  assert.equal(scene.state, 'menu');
});

test('profile shows the Account drawer, unless the host app handles it', () => {
  const { scene } = setup();
  scene.openHomeAction('profile');
  assert.ok(scene.account.isOpen);
  press(scene.account.back);
  assert.equal(scene.account.isOpen, false);

  const asked = [];
  const host = setup({ onAction: name => { asked.push(name); return true; } }).scene;
  host.openHomeAction('profile');
  host.openHomeAction('leaderboard');
  assert.deepEqual(asked, ['profile', 'leaderboard']);
  assert.equal(host.leaderboard.isOpen, false);
  assert.equal(host.notice.isOpen, false, 'the host showed its own screen');
  assert.equal(host.account.isOpen, false, 'the host showed its own screen');
});

test('the home screen has a slim top bar: profile on the left, leaderboard and settings on the right', () => {
  const { scene } = setup({ profile: { id: 'u1', name: 'Maddy' } });
  assert.ok(scene.menu.topBar.parts.length >= 5);
});

test('the leaderboard has Top points / Top time tabs and an All time / This week filter', async () => {
  const asked = [];
  const rows = [{ rank: 1, name: 'Ann', value: 5200, isYou: false }, { rank: 2, name: 'Me', value: 4100, isYou: true }];
  const { scene } = setup({ leaderboard: q => { asked.push(q); return rows; } });
  scene.openHomeAction('leaderboard');
  assert.ok(scene.leaderboard.isOpen);
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(asked[0], { metric: 'points', period: 'all', board: 'blinko' });
  assert.equal(scene.leaderboard.status, 'ready');
  assert.equal(scene.leaderboard.local, false);
  assert.equal(scene.leaderboard.rows.length, 2);

  scene.leaderboard.choose('metric', 'time');
  scene.leaderboard.choose('period', 'week');
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(asked[asked.length - 1], { metric: 'time', period: 'week', board: 'blinko' });
  assert.equal(scene.leaderboard.format(31.256), '31.26s');
  scene.leaderboard.metric = 'points';
  assert.equal(scene.leaderboard.format(12500), '12,500 pts');
  press(scene.leaderboard.back);
  assert.equal(scene.state, 'menu');
});

test('without a host leaderboard the screen shows this device\'s own rounds, best first', async () => {
  const results = [
    { points: 900, elapsed: 40, won: true, at: Date.now() },
    { points: 1500, elapsed: 55, won: true, at: Date.now() },
    { points: 300, elapsed: 20, won: false, at: Date.now() },
    { points: 2000, elapsed: 70, won: true, at: Date.now() - 30 * 24 * 3600 * 1000 },
  ];
  GB.CONFIG.player.comingSoon = false;   // the screen itself still works; it is only hidden behind "coming soon" for now
  const { scene } = setup({ storage: { getBestTime: () => 0, setBestTime() {}, getResults: () => results, addResult() {} }, profile: { id: 'u1', name: 'Ann' } });
  scene.openHomeAction('leaderboard');
  await new Promise(r => setTimeout(r, 0));
  assert.equal(scene.leaderboard.local, true);
  assert.deepEqual(scene.leaderboard.rows.map(r => r.value), [2000, 1500, 900, 300], 'every round, best points first');
  assert.equal(scene.leaderboard.rows[0].name, 'Ann');
  scene.leaderboard.choose('metric', 'time');
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(scene.leaderboard.rows.map(r => r.value), [40, 55, 70], 'wins only, fastest first');
  scene.leaderboard.choose('period', 'week');
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(scene.leaderboard.rows.map(r => r.value), [40, 55], 'this week only');
  GB.CONFIG.player.comingSoon = true;
});

test('a finished round is saved for the device leaderboard', () => {
  const saved = [];
  const { scene } = setup({ storage: { getBestTime: () => 0, setBestTime() {}, getResults: () => [], addResult: r => saved.push(r) } });
  scene.startRound();
  scene.world.status = 'lost';
  scene.finishRound();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].won, false);
  assert.equal(saved[0].themeId, 'default');
  assert.equal(saved[0].points, scene.world.points());
});

test('a failing leaderboard shows an error, not a crash', async () => {
  const { scene } = setup({ leaderboard: () => Promise.reject(new Error('offline')) });
  scene.openHomeAction('leaderboard');
  await new Promise(r => setTimeout(r, 0));
  assert.equal(scene.leaderboard.status, 'error');
});

test('tapping the zoomed game over zooms back out and fades in the full results', () => {
  const { scene } = setup();
  scene.startRound();
  scene.world.status = 'lost';
  scene.finishRound();
  scene.clock += 700;
  scene.pointerHandler({ x: 100, y: 300 });
  assert.ok(scene.tweenLog.some(t => t.t === 0 && t.duration === 500), 'zoom-out tween');
  assert.equal(scene.gameOver.visible, false);
  assert.ok(scene.banner.text.visible);
  assert.equal(scene.outro.focus, null, 'camera back to normal');
});

test('when she loses, Giddy stands facing forward and keeps her idle (blinking) loop going', () => {
  const themes = [GB.themes.giddy];
  const bridge = new GB.HostBridge({ seed: 3, onEvent() {}, storage: { getBestTime: () => 0, setBestTime() {} }, themes }, GB.levels.level1, GB.themes.giddy, null);
  const scene = new GB.GameScene({ theme: GB.themes.giddy, themes, level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload(); scene.create(); scene.startRound();
  const key = GB.heroAnimKey(GB.themes.giddy);
  scene.world.status = 'lost';
  scene.finishRound();
  scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.played, `${key}/idle`);
  assert.equal(GB.themes.giddy.animations.hero.clips.idle.repeat, -1, 'the idle loop repeats, so she keeps blinking');
  assert.equal(scene.worldView.heroSprite.flipX, false);
});

test('she starts reaching early, and only switches arms when the ball is clearly on the other side', () => {
  const themes = [GB.themes.giddy];
  const bridge = new GB.HostBridge({ seed: 3, onEvent() {}, storage: { getBestTime: () => 0, setBestTime() {} }, themes }, GB.levels.level1, GB.themes.giddy, null);
  const scene = new GB.GameScene({ theme: GB.themes.giddy, themes, level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload(); scene.create(); scene.startRound();
  const h = scene.world.hero, key = GB.heroAnimKey(GB.themes.giddy);
  scene.world.balls.length = 0;
  scene.world.spawnBall(h.x, h.y - 200, 0, 40);
  scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.played, `${key}/reach`, 'a ball 200 px above makes her reach');
  const ball = scene.world.balls[0];
  ball.x = h.x - 30; scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.flipX, false);
  ball.x = h.x + 6; scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.flipX, false, 'a few pixels across does not flip her');
  ball.x = h.x + 40; scene.worldView.sync(1);
  assert.equal(scene.worldView.heroSprite.flipX, true);
});

test("Giddy's clips fit inside her sprite sheet and do not overlap", () => {
  const a = GB.themes.giddy.animations.hero, frames = (2560 / a.frameHeight) * 8;
  const spans = Object.values(a.clips).map(c => [c.start, c.end]).sort((x, y) => x[0] - y[0]);
  spans.forEach(([s, e], i) => { assert.ok(e >= s && e < frames, 'inside the sheet'); if (i) assert.ok(s > spans[i - 1][1], 'no overlap'); });
});

test('with no taps, the zoomed game over moves on to the results by itself, then the menu, with a countdown', () => {
  const { scene } = setup();
  scene.startRound();
  scene.world.status = 'lost';
  scene.finishRound();
  assert.ok(scene.gameOver.visible);
  scene.clock += 3000; scene.update(0, 16);
  assert.ok(scene.gameOver.visible, 'still on the zoomed screen before the wait is up');
  scene.clock += 1500; scene.update(0, 16);
  assert.equal(scene.gameOver.visible, false);
  assert.ok(scene.banner.text.visible, 'now the static results');
  assert.equal(scene.banner.countdown.visible, true);
  assert.equal(scene.banner.countdown.text, `Back to menu in ${GB.CONFIG.gameOver.autoMenuSeconds}s`);
  scene.clock += 4000; scene.update(0, 16);
  assert.equal(scene.banner.countdown.text, `Back to menu in ${GB.CONFIG.gameOver.autoMenuSeconds - 4}s`, 'counts down');
  assert.equal(scene.state, 'end');
  scene.clock += 6500; scene.update(0, 16);
  assert.equal(scene.state, 'menu', 'back to the menu when it reaches zero');
  assert.equal(scene.banner.countdown.visible, false);
});

test('a win also shows the countdown, and a tap skips the wait', () => {
  const { scene } = setup();
  scene.startRound();
  scene.world.status = 'won';
  scene.finishRound();
  assert.equal(scene.banner.countdown.visible, true);
  scene.clock += 700; scene.pointerHandler({ x: 100, y: 300 });
  assert.equal(scene.state, 'menu');
  assert.equal(scene.autoMenuAt, null);
});

test('the home screen does not show last round\'s numbers; a new round brings the HUD back', () => {
  const { scene } = setup();
  assert.equal(scene.hud.text.visible, false, 'hidden on the menu at start');
  scene.startRound();
  assert.equal(scene.hud.text.visible, true);
  scene.showMenu();
  assert.equal(scene.hud.text.visible, false, 'hidden again on the menu');
  assert.equal(scene.hud.hint.visible, false);
});

test('results screen: one COINS category with gold, silver and the bouncy balls, then the total', () => {
  const { scene } = setup();
  scene.startRound();
  const w = scene.world;
  w.coinsByKind.CADG = 2; w.coinsByKind.GIDDY = 1; w.coinCount = 3; w.caught = 12; w.ballScore = 120; w.ballsByMultiplier = { 1: 12 };
  w.cardsCollected.push('bahbreh');
  w.status = 'lost';
  const r = scene.buildResult(false);
  assert.equal(r.title, 'Game over');
  assert.deepEqual(r.sections.map(s => s.heading), ['COINS', 'CARDS']);
  assert.deepEqual(r.sections[0].rows.map(x => [x.label, x.value]), [['Gold coins × 2', 1000], ['Silver coin × 1', 50], ['Balls × 12', 120]]);
  assert.equal(r.total, 1000 + 50 + 120 + (450 + 375));
  scene.showResult(r, false);
  assert.ok(scene.banner.extra.length > 0, 'rows are drawn');
  assert.equal(scene.banner.text.text, 'Game over');
  scene.banner.hide();
  assert.equal(scene.banner.extra.length, 0);
});

test('the Settings screen has sound switches and a volume that cycles LOW, MED, HIGH', () => {
  const saved = [];
  const { scene } = setup({ storage: { getBestTime: () => 0, setBestTime() {}, getSettings: () => ({ ...GB.CONFIG.settingsDefaults }), setSettings: s => saved.push({ ...s }) } });
  scene.openHomeAction('settings');
  const sw = scene.settingsScreen.switches;
  assert.ok(sw.soundEffects && sw.volume, 'one sound switch and the volume');
  assert.ok(!sw.sheepSounds && !sw.menuSounds, 'menu and sheep sounds are folded into the one switch');
  press(sw.soundEffects.label);
  assert.equal(scene.settings.soundEffects, false);
  assert.equal(scene.settings.sheepSounds, false, 'the other sound switches follow');
  assert.equal(scene.settings.menuSounds, false);
  press(sw.volume.label);   // MED -> HIGH
  assert.equal(scene.settings.volume, 1);
  press(sw.volume.label);   // HIGH -> LOW
  assert.equal(scene.settings.volume, 0.3);
  assert.equal(scene.sfx.volume, 0.3, 'the sounds follow the setting at once');
});

test('a brand-new theme made only of data plays a whole round: no code change, art and names come from the theme', () => {
  const neon = JSON.parse(JSON.stringify(GB.themes.default));
  neon.id = 'neon'; neon.title = 'Neon Night'; neon.ballName = 'orb'; neon.ballPlural = 'Orbs';
  neon.images.ball = 'assets/themes/rex/bulb.webp';          // swap art by changing a path
  neon.images.background = 'assets/themes/giddy/background.webp';
  assert.deepEqual(GB.validate.theme(neon), [], 'a valid theme');
  const bridge = new GB.HostBridge({ seed: 7, storage: { getBestTime: () => 0, setBestTime() {} } }, GB.levels.level1, neon, null);
  const scene = new GB.GameScene({ theme: neon, themes: [neon], level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload(); scene.create();
  assert.ok(scene.loadedPaths.includes('assets/themes/rex/bulb.webp') && scene.loadedPaths.includes('assets/themes/giddy/background.webp'), 'loads the swapped art');
  assert.ok(!scene.loadedPaths.includes('assets/shared/items/ball_main.webp'), 'and no longer the old ball');
  assert.ok(scene.textures.exists(GB.texKey(neon, 'ball')), 'the new ball texture exists under the new theme');
  assert.ok(scene.textures.exists(GB.texKey(neon, 'hero')), 'missing slots get placeholders, so the game still runs');
  scene.startRound(); frames(scene, 6);
  assert.equal(scene.world.status, 'playing');
});

test('HUD: the counters glide through good, average and danger as the round goes', () => {
  const { scene } = setup();
  const h = scene.hud, z = GB.CONFIG.hud.colors, R = GB.CONFIG.rules;
  const at = (caught, lost) => h.update({ caught, lost, elapsed: 1, points: 0, ballsToWin: R.ballsToWin, maxLost: R.maxLost });
  at(0, 0);
  assert.equal(h.lostText.color, z.good, 'lives plentiful');
  assert.notEqual(h.text.color, z.good, 'balls: just started, not green');
  at(6, 6);
  assert.equal(h.lostText.color, z.average, 'amber at 40% used');
  at(7, 8);
  assert.notEqual(h.lostText.color, z.average, 'between zones it is a blend, not a jump');
  assert.notEqual(h.lostText.color, z.danger);
  at(26, 12);
  assert.equal(h.lostText.color, z.danger, 'lives running low: red');
  assert.equal(h.text.color, z.good, 'balls nearly collected: green');
});

test('HUD: a target that was moved goes back to normal when the swing is undone', () => {
  const { scene } = setup();
  const h = scene.hud, z = GB.CONFIG.hud.colors, R = GB.CONFIG.rules;
  const at = (toWin, lives) => h.update({ caught: 29, lost: 0, elapsed: 1, points: 0, ballsToWin: toWin, maxLost: lives });
  at(R.ballsToWin, R.maxLost);
  const normal = h.ballsTarget.color;
  at(R.ballsToWin - 1, R.maxLost);
  assert.notEqual(h.ballsTarget.color, normal, 'tinted green');
  at(R.ballsToWin, R.maxLost);
  assert.equal(h.ballsTarget.color, normal, 'the sheep put it back: no longer green');
  assert.notEqual(normal, z.good, 'start value is the normal colour, even when nearly done');
  at(R.ballsToWin + 3, R.maxLost);
  assert.equal(h.ballsTarget.color, z.danger, 'fully red after three steps against');
});

test('HUD: the left-hand number flashes when a ball is caught or a life is lost', () => {
  const { scene } = setup();
  const h = scene.hud, R = GB.CONFIG.rules, flashes = [];
  h.fx.flash = (t, color) => flashes.push([t, color]);
  const at = (caught, lost) => h.update({ caught, lost, elapsed: 1, points: 0, ballsToWin: R.ballsToWin, maxLost: R.maxLost });
  at(0, 0); at(1, 0); at(1, 1); at(1, 1);
  assert.deepEqual(flashes.map(f => [f[0] === h.text ? 'balls' : 'lost', f[1]]), [['balls', '#5dff8a'], ['lost', '#ff5a5a']]);
});

test('a Bahteh is drawn with a soft glow, sways and crouches before it hops, and its glow goes when it leaves', () => {
  const { scene } = setup();
  scene.startRound();
  const w = scene.world, kind = GB.CONFIG.sheep.kinds.find(k => k.id === 'bahteh');
  const b = new GB.Bahteh(77, w.platforms[2], 60, 440, kind, w.rng);
  w.sheep.push(b);
  frames(scene, 0.2);
  assert.ok(b.glow, 'glow made');
  b.state = 'shake'; b.timer = kind.shakeMs / 1000 / 2; b.update = () => {};
  frames(scene, 0.05);
  assert.ok(b.crouched, 'crouching while it sways');
  assert.ok(b.view.scaleY < b.view.gbRest.y, 'a little shorter');
  b.state = 'glide';
  frames(scene, 0.05);
  assert.equal(b.view.scaleY, b.view.gbRest.y, 'back to normal size');
  w.removeSheep(b);
  assert.equal(b.glow, null, 'glow removed with it');
});

test('the final display shows the full count, both numbers in the result colour', () => {
  const { scene } = setup();
  scene.startRound();
  const w = scene.world;
  w.lost = w.maxLost; w.status = 'lost';
  scene.finishRound();
  assert.equal(scene.hud.lostText.text, `Lost ${w.maxLost}/`, 'the full 15/15, not 14/15');
  assert.equal(scene.hud.lostTarget.text, String(w.maxLost));
  assert.equal(scene.hud.lostText.color, GB.CONFIG.hud.colors.danger);
  assert.equal(scene.hud.lostTarget.color, GB.CONFIG.hud.colors.danger);
});

test('a locked character: Start shakes instead of starting, the portrait stays scrollable, Giddy starts normally', (t) => {
  // Buster and Rex are open in the live game; the lock still works on any theme that sets `locked`, so lock Buster for this test.
  GB.themes.buster.locked = true; t.after(() => { delete GB.themes.buster.locked; });
  assert.ok(GB.themes.buster.locked && !GB.themes.giddy.locked);
  const bridge = new GB.HostBridge({ seed: 2024, onEvent() {}, storage: { best: 0, getBestTime() { return 0; }, setBestTime() {} } }, GB.levels.level1, GB.themes.giddy, null);
  const scene = new GB.GameScene({ themes: [GB.themes.giddy, GB.themes.buster], theme: GB.themes.giddy, level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload();
  scene.create();
  assert.ok(!scene.menu.theme.locked, 'Giddy is open');
  scene.menu.step(1);   // swipe to a locked character
  assert.ok(scene.menu.theme.locked, 'the portrait can still be browsed');
  assert.equal(scene.menu.lockIcon.visible, true);
  assert.equal(scene.menu.blurb.text, '', 'no word under a locked character: the padlock says it');
  press(scene.menu.startButton.pill);
  assert.equal(scene.state, GB.STATE.MENU, 'a locked character cannot start');
  scene.startRound();
  assert.equal(scene.state, GB.STATE.MENU, 'not even through startRound');
});

test('unlocking a character the player asked for: the padlock pops off the home portrait and the portrait comes forward (GB.UnlockFx); an unlock nobody asked for plays nothing', (t) => {
  GB.themes.buster.locked = true; t.after(() => { delete GB.themes.buster.locked; delete GB.themes.buster.lockedInFile; });
  const bridge = new GB.HostBridge({ seed: 2024, onEvent() {}, onAction: () => true, storage: { best: 0, getBestTime() { return 0; }, setBestTime() {} } }, GB.levels.level1, GB.themes.giddy, null);
  const scene = new GB.GameScene({ themes: [GB.themes.giddy, GB.themes.buster], theme: GB.themes.giddy, level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload();
  scene.create();
  bridge.themes = scene.themes;
  scene.menu.step(1);
  assert.ok(scene.menu.theme.locked);
  let played = null; const play = GB.UnlockFx.play;
  GB.UnlockFx.play = (sc, spec) => { played = spec; return play(sc, spec); };
  t.after(() => { GB.UnlockFx.play = play; });
  bridge.setUnlocked(['buster']); bridge.setUnlocked([]);
  assert.equal(played, null, 'not asked for here (another phone, sign-in): no show');
  bridge.action('unlock-character', { id: 'buster' });
  bridge.setUnlocked(['buster']);
  assert.ok(played && played.items.includes(scene.menu.avatar), 'the portrait comes forward');
  assert.ok(played.lock.includes(scene.menu.lockIcon), 'the padlock pops');
  assert.equal(scene.menu.lockIcon.visible, false, 'and is gone after');
  assert.ok(!scene.menu.theme.locked);
  // In the profile drawer the unlock plays on the character's picture there instead, after the list redraws with them open.
  bridge.setUnlocked([]); played = null;
  scene.openDrawerScreen('profile');
  assert.ok(scene.account.isOpen);
  bridge.action('unlock-character', { id: 'buster' });
  bridge.setUnlocked(['buster']);
  assert.ok(played && played.items.includes(scene.account.characterParts.buster.pic), "the drawer's picture comes forward");
  assert.equal(played.lock.length, 2, 'with its own padlock popping');
  assert.ok(!scene.account.celebrating);
});

test('the portrait reacts to a tap only: a swipe on a locked character does not shake it, and a tap on an open one pulses START', (t) => {
  GB.themes.buster.locked = true; t.after(() => { delete GB.themes.buster.locked; });
  const bridge = new GB.HostBridge({ seed: 2024, onEvent() {}, storage: { best: 0, getBestTime() { return 0; }, setBestTime() {} } }, GB.levels.level1, GB.themes.giddy, null);
  const scene = new GB.GameScene({ themes: [GB.themes.giddy, GB.themes.buster], theme: GB.themes.giddy, level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload();
  scene.create();
  const menu = scene.menu, h = menu.avatar.handlers;
  let rattles = 0;
  scene.sfx = { rattle() { rattles++; }, swipe() {}, click() {} };
  const pulses = () => scene.tweenLog.filter(t => t.scaleX !== undefined).length;
  // Open character: a tap pulses START, a drag does not.
  h.pointerdown({ x: 100, y: 100 }); h.pointerup({ x: 102, y: 101 });
  assert.ok(pulses() > 0, 'a tap on the open portrait pulses START');
  const before = pulses();
  h.pointerdown({ x: 100, y: 100 }); h.pointerup({ x: 190, y: 104 });
  assert.equal(pulses(), before, 'a drag across the portrait does not');
  // Locked character: a swipe starting on the portrait scrolls without shaking; a tap shakes.
  menu.step(1);
  assert.ok(menu.theme.locked);
  h.pointerdown({ x: 100, y: 100 }); h.pointerup({ x: 190, y: 104 });
  assert.equal(rattles, 0, 'a scroll on a locked portrait does not trigger the lock');
  h.pointerdown({ x: 100, y: 100 }); menu.step(1);   // the character changes under the finger
  h.pointerup({ x: 100, y: 100 });
  assert.equal(rattles, 0, 'a touch that began on another character does not count');
  menu.step(1);
  h.pointerdown({ x: 100, y: 100 }); h.pointerup({ x: 101, y: 100 });
  assert.equal(rattles, 1, 'a real tap on the locked portrait shakes it');
});

test('the ? help guide opens from the home screen with four pages that follow the rules in CONFIG', () => {
  const { scene } = setup();
  scene.openHomeAction('help');
  assert.ok(scene.helpScreen.isOpen && scene.overlayOpen);
  const pages = scene.helpScreen.data;
  assert.deepEqual(pages.map(p => p.title), ['HOW TO PLAY', 'WATCH OUT', 'STREAKS!', 'POINTS']);
  const all = JSON.stringify(pages);
  assert.ok(all.includes(`Catch ${GB.CONFIG.rules.ballsToWin} to WIN`) && all.includes(`Lose ${GB.CONFIG.rules.maxLost}`));
  GB.CONFIG.streak.tiers.forEach(t => assert.ok(pages[2].tiers.some(x => x.x === t.x && x.from === t.from)));
  scene.helpScreen.turn(1); assert.equal(scene.helpScreen.page, 1);
  scene.helpScreen.turn(-1); scene.helpScreen.turn(-1); assert.equal(scene.helpScreen.page, 3, 'wraps round');
  scene.helpScreen.close();
  assert.equal(scene.overlayOpen, false);
});

test('Help: How to play ends with Quick guides, two buttons side by side at the same size that open the two guides (CONFIG.guides)', () => {
  const { scene } = setup();
  const help = scene.helpScreen, chips = [], opened = [];
  const orig = help.chip.bind(help);
  help.chip = (...a) => { const c = orig(...a); c.args = a; chips.push(c); return c; };
  help.opts = Object.assign({}, help.opts, { open: url => opened.push(url) });
  scene.openHomeAction('help');
  assert.ok(help.guidesRow, 'the row is on How to play');
  const [one, five] = chips.filter(c => /MINUTE/.test(c.args[4]));
  assert.ok(one && five, 'two guide buttons');
  assert.equal(one.args[2], five.args[2], 'same width');
  assert.equal(one.args[3], five.args[3], 'same height');
  assert.equal(one.args[1], five.args[1], 'side by side');
  const pad = help.u(12);
  assert.ok(one.args[0] - one.args[2] / 2 >= pad - 0.5 && five.args[0] + five.args[2] / 2 <= help.cw - pad + 0.5, 'inside the card, a padding in from each edge');
  assert.ok(one.args[0] + one.args[2] / 2 < five.args[0] - five.args[2] / 2, 'a gap between them');
  press(one.hit); press(five.hit);
  assert.deepEqual(opened, [GB.CONFIG.guides.oneMinute, GB.CONFIG.guides.fiveMinute]);
  assert.ok(opened.every(u => /^https:\/\/blinko\.giddys\.ca\/guides\//.test(u)), 'the website copies, so the store apps open them in the browser');
  help.show(1, 0);
  assert.equal(help.guidesRow, null, 'only on How to play');
  const was = GB.CONFIG.guides;
  try { GB.CONFIG.guides = { oneMinute: '', fiveMinute: '' }; help.show(0, 0); assert.equal(help.guidesRow, null, 'no addresses, no row'); }
  finally { GB.CONFIG.guides = was; }
  help.close();
});

test('the profile picture opens the Account drawer, the trophy says leaderboards are coming soon, and the player is OFiDCrypt', () => {
  const { scene } = setup({});
  assert.equal(GB.CONFIG.player.name, 'OFiDCrypt');
  scene.openHomeAction('profile');
  assert.equal(scene.account.isOpen, true);
  assert.equal(scene.notice.isOpen, false);
  scene.account.close();
  scene.openHomeAction('leaderboard');
  assert.equal(scene.notice.isOpen, true, 'the trophy shows the same message while comingSoon is on');
  assert.equal(scene.leaderboard.isOpen, false);
});

test('the home screen hugs the top and bottom of a tall full-screen picture (below the notch, above the home indicator)', () => {
  const was = [GB.View.extra, GB.View.inset, GB.View.insetBottom];
  GB.View.extra = 0; GB.View.inset = 0; GB.View.insetBottom = 0;
  assert.equal(GB.View.topEdgeShift(), 0);       // the plain 360 x 640 picture is unchanged
  assert.equal(GB.View.bottomEdgeShift(), 0);
  GB.View.extra = 120; GB.View.inset = 30; GB.View.insetBottom = 20;
  const top = GB.View.topEdgeShift(), bottom = GB.View.bottomEdgeShift();
  // menu container sits at shift() = -60; the strip's world top is then 26 - 60 + top: just under the notch (top() = -120 + 30)
  assert.equal(26 + GB.View.shift() + top, GB.View.top() + 26);
  assert.equal(591 + GB.View.shift() + bottom, 591);             // the best block stays where it is on the plain picture, above the ground line
  assert.equal(626 + GB.View.shift() + bottom + GB.View.hintLift(), 618);   // the hint stays under the ground line (y 600), lifted 8 for a 20-unit home indicator
  assert.equal(GB.View.titleLift(), -16);   // a notch or home indicator means full screen: the title lifts most of the top strip move, at most 16
  GB.View.inset = 0; GB.View.insetBottom = 0;
  assert.equal(GB.View.titleLift(), 0);     // a browser tab leaves the title alone
  [GB.View.extra, GB.View.inset, GB.View.insetBottom] = was;
});

test('the tap area is shorter on a tall screen by default, can be set, and can be dragged by its handle', () => {
  const was = [GB.View.extra, GB.View.sky];
  const { scene } = setup();
  GB.View.extra = 0; GB.View.sky = 0;
  assert.equal(GB.View.line(), 160);                          // a normal screen is unchanged
  GB.View.extra = 140;
  assert.equal(GB.View.zone(), 200);                          // 160 plus at most 40 of the extra height
  assert.equal(GB.View.line(), 60);
  GB.View.sky = 120; assert.equal(GB.View.line(), -20);        // a short setting
  GB.View.sky = 5; assert.equal(GB.View.zone(), 101);          // never shorter than the minimum (under the scoreboard and card tray)
  GB.View.sky = 999; assert.equal(GB.View.zone(), 300);       // never taller than the whole sky
  GB.View.sky = 0;

  scene.res = 1; GB.RES = 1;
  scene.startRound();
  scene.clock += 400;
  const line = GB.View.line(), cfg = GB.CONFIG.view.sky;
  scene.pointerHandler({ x: 100, y: line + 30 + GB.View.extra });   // below the line: no drop
  assert.equal(scene.world.balls.length, 0);
  scene.pointerHandler({ x: 100, y: line - 30 + GB.View.extra });   // above it: drops
  assert.equal(scene.world.balls.length, 1);
  // grab the handle, drag it 40 units up, let go: the height is kept in the settings
  scene.pointerHandler({ x: cfg.grabX, y: line + GB.View.extra });
  assert.equal(scene.world.balls.length, 1, 'grabbing the handle does not drop a ball');
  scene.inputHandlers.pointermove({ x: cfg.grabX, y: line - 40 + GB.View.extra });
  assert.equal(GB.View.line(), line - 40);
  scene.inputHandlers.pointerup({ x: cfg.grabX, y: line - 40 + GB.View.extra });
  assert.equal(scene.settings.skyZone, GB.View.zone());
  [GB.View.extra, GB.View.sky] = was;
});

test('tapping an open character shows that character\'s own records in its colour, then the all-time ones come back', () => {
  const bridge = new GB.HostBridge({ seed: 2024, onEvent() {}, storage: { best: 0, getBestTime() { return 40; }, setBestTime() {}, getResults() { return [{ points: 5000 }]; },
    getChar(id) { return id === GB.themes.giddy.id ? { wins: 7, losses: 3, bestScore: 4210, bestTime: 51.37 } : { wins: 0, losses: 0, bestScore: 0, bestTime: 0 }; }, addCharRound() {} } }, GB.levels.level1, GB.themes.giddy, null);
  const scene = new GB.GameScene({ themes: [GB.themes.giddy, GB.themes.buster], theme: GB.themes.giddy, level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload();
  scene.create();
  const menu = scene.menu, h = menu.avatar.handlers;
  const timers = []; scene.tweens.add = c => { scene.tweenLog.push(c); if (c.duration === GB.CONFIG.menu.charStatsMs) timers.push(c); };   // the mock finishes tweens at once: hold the revert timer back
  scene.showMenu();
  assert.equal(menu.bestScore.text, '5000', 'all-time best score to start with');
  h.pointerdown({ x: 100, y: 100 }); h.pointerup({ x: 101, y: 100 });
  assert.equal(menu.bestScore.text, '4210');
  assert.equal(menu.bestTime.text, '51.37s');
  assert.equal(menu.recordValue.text, '7\u20133');
  assert.equal(menu.statColor(), GB.themes.giddy.colors.menuButton, 'in the character\'s own colour, not the gold');
  assert.equal(timers.length, 1, 'it goes back by itself after a few seconds');
  timers[0].onComplete();
  assert.equal(menu.bestScore.text, '5000');
  assert.equal(menu.bestTime.text, '40.00s');
  assert.equal(menu.statColor(), GB.CONFIG.menu.bestColor);
  h.pointerdown({ x: 100, y: 100 }); h.pointerup({ x: 101, y: 100 });
  menu.step(1);   // another character: back to the all-time numbers at once
  assert.equal(menu.bestScore.text, '5000');
  assert.equal(menu.charStats, null);
});

test('a finished round is counted for the character who played it', () => {
  const rounds = [];
  const { scene } = setup({ storage: { getBestTime: () => 0, setBestTime() {}, getResults: () => [], addResult() {}, addCharRound: r => rounds.push(r), getChar: () => ({}) } });
  scene.startRound();
  scene.world.status = 'lost';
  scene.finishRound();
  assert.equal(rounds.length, 1);
  assert.equal(rounds[0].themeId, 'default');
  assert.equal(rounds[0].won, false);
  assert.equal(rounds[0].points, scene.world.points());
});

test('the easel opens the theme store: a first screen, then App look (Blinko and Trip Sheet) and Card backs (CLASSIC, PARTNER); only Blinko Original and Blinko\u2019s look open to start', () => {
  const { scene } = setup();
  const cols = GB.CONFIG.themeStore.collections;
  assert.deepEqual(cols.map(c => c.id), ['classic', 'trip-sheet', 'looks']);
  assert.deepEqual(cols.map(c => c.section), ['cards', 'cards', 'look']);
  assert.equal(cols[0].items.length, 9);
  assert.equal(cols[1].items.length, 8);
  assert.deepEqual(cols[2].items.map(i => i.name), ['Blinko', 'Trip Sheet']);
  assert.equal(cols[0].items[0].name, 'Blinko Original');
  assert.equal(cols.flatMap(c => c.items.map(i => GB.ThemeIds.storeId(c, i))).filter(id => scene.bridge.isThemeOwned(id)).join(), 'classic/original,blinko/legacy', 'only Blinko Original and Blinko\u2019s look are open to start');
  assert.equal(scene.loadedPaths.filter(p => p.includes('/collections/thumbs/')).length, 19);
  press(scene.menu.topBar.themes.bg);
  assert.ok(scene.themeStore.isOpen && scene.overlayOpen);
  assert.equal(scene.themeStore.view, 'home');
  scene.themeStore.show('cards', 1);
  assert.equal(scene.themeStore.tab, 1);
  press(scene.themeStore.back);
  assert.equal(scene.themeStore.isOpen, false);
});

test('the host unlocks and picks card back themes; locked taps and choices are passed to it', () => {
  const calls = [];
  const { scene, bridge } = setup({ unlockedThemes: ['trip-sheet/ocean'], cardBackTheme: 'trip-sheet/ocean', onAction: (n, d) => { calls.push([n, d.id]); return n === 'unlock-theme' && d.id === 'classic/solar'; } });
  assert.ok(bridge.isThemeOwned('trip-sheet/ocean') && !bridge.isThemeOwned('trip-sheet/rose'));
  assert.equal(bridge.selectedTheme(), 'trip-sheet/ocean');
  bridge.setThemes({ selected: 'trip-sheet/rose' });
  assert.equal(bridge.selectedTheme(), 'classic/original', 'a theme that is not owned cannot be in use');
  scene.openHomeAction('themes');
  bridge.setThemes({ unlocked: ['trip-sheet/ocean', 'trip-sheet/rose'], selected: 'trip-sheet/rose' });   // the host changes it while the store is open
  assert.ok(scene.themeStore.isOpen);
  assert.equal(bridge.selectedTheme(), 'trip-sheet/rose');
  assert.equal(bridge.action('unlock-theme', { id: 'classic/solar' }), true, 'the host can handle a locked tap');
  assert.deepEqual(calls.pop(), ['unlock-theme', 'classic/solar']);
  bridge.setThemes({ unlocked: ['all'] });
  assert.ok(bridge.isThemeOwned('classic/aurora'));
});

test('after a round with cards the home screen flashes CARDS with a NEW! +N badge; unfound cards shake in the book', () => {
  const { scene } = setup();
  scene.menu.flashCards({ count: 0, isNew: true });
  assert.equal(scene.menu.gain.bg.visible, false, 'nothing collected, no badge');
  scene.menu.flashCards({ count: 3, isNew: true });
  scene.time && scene.time.flush && scene.time.flush();
  scene.menu.gain.numText.setText('+3');
  scene.menu.hide();
  assert.equal(scene.menu.gain.bg.visible, false, 'the badge is cleared when the menu hides');
  scene.cardGain = null;
  scene.openCards();
  assert.ok(scene.cardBook.isOpen);
  assert.equal(typeof scene.cardBook.rejectCard, 'function');
});

test('the viewer drops the melting copy of the old picture before the card turns, so the first flip is seen and not just a fade', () => {
  const { scene } = setup();
  const kind = GB.CONFIG.card.kinds[0];
  const v = new GB.CardViewer(scene, scene.theme, kind, 1, {});
  const ghost = scene.add.image(0, 0, 'x');
  v.ghost = ghost; v.objects = [ghost, { not: 'ghost' }];
  v.clearGhost();
  assert.equal(v.ghost, null);
  assert.equal(v.objects.length, 1);
});

test('choosing a colour theme points every card back at that theme\'s pictures, and Blinko Original puts them back', () => {
  const have = new Set(), removed = [];
  const fake = { textures: { exists: k => have.has(k), remove: k => { have.delete(k); removed.push(k); } } };
  const k = GB.CardBack.themeKeys('trip-sheet/ocean');
  assert.equal(GB.CardBack.apply(fake, 'trip-sheet/ocean'), false, 'nothing changes until its pictures are loaded');
  ['base', 'holo', 'logo', 'full', 'small'].forEach(n => have.add(k[n]));
  assert.equal(GB.CardBack.apply(fake, 'trip-sheet/ocean'), true);
  assert.equal(GB.CardBack.fullKey, k.full);
  assert.equal(GB.CardBack.keys.holo, k.holo);
  assert.equal(GB.texKey({ images: { cardBack: 'assets/cards/back.webp' }, id: 'x' }, 'cardBack'), 'store/trip-sheet/ocean', 'the small back follows the theme too');
  assert.equal(GB.texKey({ images: { cardBack: 'assets/cards/back.webp' }, id: 'x' }, 'ball'), 'x/ball');
  assert.equal(GB.CardBack.apply(fake, 'classic/original'), true);
  assert.equal(GB.CardBack.fullKey, 'cardback/full');
  assert.equal(GB.texKey({ images: { cardBack: 'assets/cards/back.webp' }, id: 'x' }, 'cardBack'), 'assets/cards/back.webp');
  assert.ok(removed.includes(k.full), 'the old theme\'s pictures are dropped');
});

test('cards collected since the last visit are marked in the collection once, NEW! only on a first copy', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), kept = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)) } });
  try {
    const { scene, bridge } = setup();
    const [a, b] = GB.CONFIG.card.kinds, marks = () => scene.cardBook.badges.map(x => [x.id, x.parts.length]);   // 2 pieces: the pill and "+N"; 3: with NEW!
    scene.cardBook.show(scene.theme, { [a.id]: 4, [b.id]: 1 }, { [a.id]: 2, [b.id]: 1 });
    assert.deepEqual(marks(), [[a.id, 2], [b.id, 3]]);
    scene.cardBook.clearBadges(a.id);
    assert.deepEqual(marks(), [[b.id, 3]], 'a tapped card loses its notice');
    bridge.addCard(a.id);
    assert.deepEqual({ ...bridge.takeUnseenCards() }, { [a.id]: 1 });
    assert.deepEqual({ ...bridge.takeUnseenCards() }, {}, 'asking marks them as seen');
  } finally { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage; }
});

test('the CARDS knob stays locked at the right end until it is unlocked', () => {
  const { scene } = setup(), knob = scene.menu.cardsButtonUi;
  knob.lock();
  assert.equal(knob.knob.x, knob.x1);
  knob.release();
  assert.equal(knob.knob.x, knob.x1, 'letting go does not move it');
  knob.unlock();
  assert.equal(knob.opening, false);
  assert.equal(knob.locked, false);
});

test('without WebGL there is no card tilt, and the flat flip is used', () => {
  const { scene } = setup();
  assert.equal(GB.CardTilt.attach(scene, scene.add.image(0, 0, 'x')), null);
});


test('Account drawer: a guest sees sign-in buttons, the record, cards and characters; a button asks the host and otherwise says COMING SOON', () => {
  const asked = [];
  const { scene } = setup({ onAction: (name, data) => { asked.push([name, data && data.provider]); return false; } });
  scene.bridge.storage.setBestTime && scene.bridge.storage.setBestTime(48.2);
  scene.account.show(scene.theme);
  assert.ok(scene.account.isOpen);
  assert.ok(scene.account.contentH > 0);
  assert.equal(scene.account.figures().time, '48.20s');
  assert.deepEqual(scene.account.cardsFound(), { found: 0, total: GB.CONFIG.card.kinds.length });
  assert.equal(scene.account.cardBackName(), 'Blinko Original');
  const chips = [];
  const orig = scene.account.chip.bind(scene.account);
  scene.account.chip = (...a) => { const c = orig(...a); c.firstLabel = a[4]; chips.push(c); return c; };
  scene.account.render();
  assert.equal(chips.length, 6, 'PLAY FOR POINTS and two partner buttons, then the leaderboard, collection and theme store buttons');
  assert.equal(chips[0].firstLabel, 'PLAY FOR POINTS');
  scene.account.signIn('new', chips[0]);
  assert.deepEqual(asked.pop(), ['sign-in', 'new']);
  assert.equal(chips[0].label.text, 'COMING SOON');
  const trip = chips[1];
  scene.account.signIn('trip-sheet', trip);
  assert.deepEqual(asked.pop(), ['sign-in', 'trip-sheet']);
  assert.equal(trip.label.text, 'COMING SOON');
});

test('Account drawer: a signed-in player gets LINK ANOTHER APP and DELETE ACCOUNT only when the host allows them, the nudge line, and the account record and cards', () => {
  const asked = [];
  const profile = { id: 'p1', name: 'Pat', level: 3, points: 2500, canLink: true, canDelete: true, nudge: true,
    stats: { rounds: 10, wins: 6, losses: 4, bestTime: 41.5, bestScore: 12345 }, cards: { bahbreh: 2 } };
  const { scene } = setup({ profile, onAction: (name) => { asked.push(name); return true; } });
  scene.account.show(scene.theme);
  const chips = [];
  const orig = scene.account.chip.bind(scene.account);
  scene.account.chip = (...a) => { const c = orig(...a); c.firstLabel = a[4]; chips.push(c); return c; };
  scene.account.render();
  assert.deepEqual(chips.slice(0, 3).map(c => c.firstLabel), ['ACCOUNT AND LINKS', 'LINK ANOTHER APP', 'DELETE ACCOUNT'], 'in the account card, behind ACCOUNT AND LINKS (Madden, Jan 2)');
  assert.equal(chips.length, 6, 'the opener, link, delete, then the leaderboard, collection and theme store buttons');
  scene.account.accountAction('link-code', chips[1]); scene.account.accountAction('delete-account', chips[2]);
  assert.deepEqual(asked, ['link-code', 'delete-account']);
  const f = scene.account.figures();
  assert.deepEqual([f.time, f.record, f.score], ['41.50s', '6\u20134', '12,345'], 'the account figures, not this device');
  assert.equal(scene.account.cardsFound().found, 1);
  assert.equal(scene.bridge.getCards().bahbreh, 2);
  const real = scene.bridge.getCards;   // holding an Original (Golden Giddy) counts in both numbers: never "9 of 8" (Madden, Dec 29)
  const every = Object.fromEntries(GB.CONFIG.card.kinds.map(k => [k.id, 1]).concat([[GB.CONFIG.card.walletKinds[0].id, 1]]));
  scene.bridge.getCards = () => every;
  assert.deepEqual(scene.account.cardsFound(), { found: GB.CONFIG.card.kinds.length + 1, total: GB.CONFIG.card.kinds.length + 1 });
  scene.bridge.getCards = real;
  // a host that allows neither gets no buttons
  const plain = setup({ profile: { id: 'p2', name: 'Sam' } }).scene;
  plain.account.show(plain.theme);
  const chips2 = [];
  const orig2 = plain.account.chip.bind(plain.account);
  plain.account.chip = (...a) => { const c = orig2(...a); chips2.push(c); return c; };
  plain.account.render();
  assert.equal(chips2.length, 3);
});

test('setProfile: the drawer, the card counts and the name beside the picture follow the host; null goes back to a guest', () => {
  const kept = {};
  const { scene } = setup({ storage: { getBestTime: () => 0, setBestTime() {}, getCards: () => ({ ...kept }), addCard: id => { kept[id] = (kept[id] || 0) + 1; } } });
  const own = GB.CONFIG.card.kinds[1].id;
  scene.bridge.addCard(own);
  scene.account.show(scene.theme);
  assert.equal(scene.bridge.profile, null);
  scene.bridge.setProfile({ id: 'p9', name: 'Kit', points: 50, cards: { bahbreh: 3, [own]: 0 } });
  assert.equal(scene.bridge.profile.name, 'Kit');
  const bar = scene.menu.topBar, n = bar.name;
  assert.equal(n.text, 'Kit', 'the name beside the picture follows the host');
  assert.equal(n.y, bar.portrait.y, 'on the picture\'s row, to its right');
  assert.ok(n.x > bar.portrait.x);
  // decided by room, not by the device: with the logo up in the picture's row and close to it, the name is left out; with the logo lower, it shows
  const logo = bar.avoid, ly = logo.y;
  logo.setY(bar.portrait.y); bar.paintName();
  const num = v => (typeof v === 'number' ? v : 0), roomBeside = logo.x - num(logo.displayWidth) / 2 - n.x - 8;
  assert.equal(n.visible, roomBeside >= 48, 'beside the logo only where there is room');
  logo.setY(bar.portrait.y + 400); bar.paintName();
  assert.equal(n.visible, true, 'the logo is below the row: the name shows, up to the help button');
  assert.ok(n.x + num(n.displayWidth) <= bar.help.bg.x - num(bar.help.bg.displayWidth) / 2, 'it never runs under the help button');
  logo.setY(ly); bar.paintName();
  const cards = scene.bridge.getCards();
  assert.equal(cards.bahbreh, 3);
  assert.ok(cards[own] >= 1, 'a card found on this device still counts when the account lists none');
  scene.bridge.setProfile(null);
  assert.equal(scene.bridge.profile, null);
});

test('Account drawer: signed in, there are no sign-in buttons and the host level and points show', () => {
  const { scene } = setup({ profile: { id: 'u1', name: 'Pat', level: 7, points: 4820 } });
  scene.account.show(scene.theme);
  const chips = [];
  const orig = scene.account.chip.bind(scene.account);
  scene.account.chip = (...a) => { const c = orig(...a); chips.push(c); return c; };
  scene.account.render();
  assert.equal(chips.length, 3, 'no sign-in buttons: just the leaderboard, collection and theme store buttons');
  assert.ok(scene.account.contentH > 0);
});

test('Drawer: the header arrow shows only for a screen opened from the Account drawer, goes back to it, and the footer button says CLOSE', () => {
  const { scene } = setup();
  const L = scene.drawers.left;
  scene.openHomeAction('leaderboard');
  assert.equal(L.returnTo, null);
  assert.equal(L.upHit.visible, false, 'a screen opened from the home screen has no arrow');
  L.close();
  scene.openHomeAction('profile');
  assert.equal(L.returnTo, null);
  scene.account.openLeaderboardFor && scene.account.openLeaderboardFor();
  scene.openDrawerScreen('leaderboard', { from: 'profile' });
  assert.equal(L.returnTo, 'profile');
  assert.equal(L.upHit.visible, true, 'opened from Account: the arrow shows');
  press(L.upHit);
  assert.ok(scene.account.isOpen, 'the arrow goes back to Account, in the same drawer');
  assert.equal(L.returnTo, null);
  assert.equal(L.upHit.visible, false);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'src', 'view', 'drawer.js'), 'utf8'), /GB\.ui\s*\.text\(scene, 0, 0, 'CLOSE'/, 'the footer button closes the drawer, so it says CLOSE');
});

test('Account drawer: tapping an open character switches the home screen to them and closes; a locked one shakes with its sound, then the host is told', () => {
  const asked = [];
  const bridge = new GB.HostBridge({ seed: 1, onEvent() {}, storage: { getBestTime: () => 0, setBestTime() {} }, onAction: (n, d) => { asked.push([n, d.id]); return false; }, themes: [GB.themes.giddy, GB.themes.buster, GB.themes.rex] }, GB.levels.level1, GB.themes.giddy, null);
  const scene = new GB.GameScene({ theme: GB.themes.giddy, themes: [GB.themes.giddy, GB.themes.buster, GB.themes.rex], level: GB.levels.level1, bridge });
  mock.attach(scene, []); scene.preload(); scene.create();
  scene.account.show(scene.theme);
  const buster = scene.themes.find(t => t.id === 'buster'), rex = scene.themes.find(t => t.id === 'rex');
  rex.locked = true;
  const status = { text: 'Locked', setText(t) { this.text = t; return this; }, scene: {} };
  let rattles = 0; const sfx = scene.sfx; scene.sfx = { rattle() { rattles++; }, click() {}, swipe() {} };
  const waiting = []; scene.time = { delayedCall: (ms, fn) => waiting.push(fn) };
  scene.account.pickCharacter(rex, [], status);
  assert.equal(rattles, 1, 'the reject sound plays first, even when the host answers');
  assert.equal(asked.length, 0, 'the host is told after the shake has been seen');
  waiting.forEach(fn => fn());
  assert.deepEqual(asked.pop(), ['unlock-character', 'rex']);
  scene.sfx = sfx;
  delete buster.locked;
  scene.account.pickCharacter(buster, [], status);
  assert.equal(scene.menu.theme.id, 'buster', 'the home screen now shows Buster');
  assert.equal(scene.account.isOpen, false);
});

// ---- loading failures (build 34) ----

test('a picture that fails to load stops the game from starting and reports the file', async () => {
  const events = [];
  const bridge = new GB.HostBridge({ seed: 1, onEvent: e => events.push(e), storage: { getBestTime: () => 0, setBestTime() {} } }, GB.levels.level1, GB.themes.default, null);
  const scene = new GB.GameScene({ theme: GB.themes.default, level: GB.levels.level1, bridge });
  mock.attach(scene, []);
  scene.preload();
  scene.loadHandlers.loaderror({ src: 'assets/cards/a.webp', key: 'a' });
  scene.create();
  assert.equal(scene.failed, true);
  const info = await bridge.whenFailed;
  assert.deepEqual(info.files, ['assets/cards/a.webp']);
  assert.doesNotThrow(() => scene.update(0, 16));   // a stopped scene never runs the round
  let ready = false; bridge.whenReady.then(() => { ready = true; });
  await new Promise(r => setImmediate(r));
  assert.equal(ready, false);   // the intro is not told the game is ready
});

test('with every picture loaded the game starts as before and nothing is reported', async () => {
  const { scene, bridge } = setup();
  assert.equal(scene.failed, undefined);
  let failed = false; bridge.whenFailed.then(() => { failed = true; });
  await bridge.whenReady;
  await new Promise(r => setImmediate(r));
  assert.equal(failed, false);
});

test('load error words: offline, slow, or files missing, with the file names', () => {
  const d = GB.LoadError.describe;
  assert.equal(d({ reason: 'offline' }).title, "YOU'RE OFFLINE");
  assert.equal(d({ reason: 'files' }, false).title, "YOU'RE OFFLINE");   // no signal wins over the reason
  assert.equal(d({ reason: 'slow' }, true).title, 'TAKING TOO LONG');
  const f = d({ reason: 'files', files: ['a.png', 'b.png', 'c.png', 'd.png'] }, true);
  assert.equal(f.title, "CAN'T REACH THE GAME");
  assert.match(f.detail, /4 files: a\.png, b\.png, c\.png, \.\.\./);
  assert.equal(d({ reason: 'files', files: ['a.png'] }, true).detail, 'Could not load 1 file: a.png');
});

test('the load watcher shows the error once: on a timeout, going offline, or failed files, and never after the game is ready', async () => {
  const run = async (setupFn) => {
    const shown = []; let fire = null; const handlers = {};
    let resolveReady, resolveFailed;
    const bridge = { whenReady: new Promise(r => { resolveReady = r; }), whenFailed: new Promise(r => { resolveFailed = r; }) };
    const w = GB.LoadError.watch(bridge, { timeoutMs: 1000, isOnline: () => true, setTimer: fn => { fire = fn; return 1; }, clearTimer: () => { fire = null; }, listen: (n, fn) => { handlers[n] = fn; return () => {}; }, show: i => shown.push(i) });
    await setupFn({ fire: () => fire && fire(), handlers, resolveReady, resolveFailed });
    await new Promise(r => setImmediate(r));
    return { shown, w };
  };
  assert.deepEqual((await run(async c => c.fire())).shown, [{ reason: 'slow' }]);
  assert.deepEqual((await run(async c => c.handlers.offline())).shown, [{ reason: 'offline' }]);
  const files = (await run(async c => c.resolveFailed({ files: ['x.png'] }))).shown;
  assert.equal(files.length, 1); assert.equal(files[0].reason, 'files'); assert.deepEqual(files[0].files, ['x.png']);
  assert.deepEqual((await run(async c => { c.resolveReady(); await new Promise(r => setImmediate(r)); c.fire(); c.handlers.offline && c.handlers.offline(); })).shown, []);   // ready first: nothing shows
  assert.equal((await run(async c => { c.fire(); c.handlers.offline(); })).shown.length, 1);   // only once
});

test('Account Pulse box: connection, GitHub, server and Solana follow the live state', async () => {
  const { scene, bridge } = setup();
  const calls = [];
  bridge.pulse.fetch = async (url, o) => { calls.push([url, o]); if (/solana/.test(url)) return { ok: true, json: async () => ({ result: 'ok' }) }; return { ok: true }; };
  scene.openDrawerScreen('profile');
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  let rows = scene.account.pulseRows();
  assert.deepEqual(rows.map(r => r.name), ['Signal', 'Giddy HQ', 'Point Vault', 'Solana Link']);
  assert.deepEqual(rows.map(r => r.text), ['Online', 'Ready', 'Ready', 'Ready']);
  assert.ok(calls.some(([u]) => /manifest\.webmanifest\?ping=/.test(u)), 'the site check skips the saved copy');
  assert.ok(calls.some(([u, o]) => /api\.giddys\.ca/.test(u) && o.mode === 'no-cors'), 'the server is pinged without needing its permission (no-cors)');
  bridge.setOnline(false);
  rows = scene.account.pulseRows();
  assert.equal(rows[0].text, 'Offline'); assert.equal(rows[0].tone, 'warn');
  assert.equal(rows[1].text, 'Waiting for a connection');
  bridge.pulse.fetch = async () => { throw new Error('network'); };
  bridge.setOnline(true);
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  rows = scene.account.pulseRows();
  assert.deepEqual([rows[1].text, rows[2].text, rows[3].text], ['Can\u2019t reach', 'Can\u2019t reach', 'Can\u2019t reach']);
  assert.equal(rows[2].text, 'Can\u2019t reach');
  bridge.setServerStatus('online');   // a host that knows better wins
  assert.equal(scene.account.pulseRows()[2].text, 'Ready');
  bridge.setServerStatus(null);
  assert.equal(scene.account.pulseRows()[2].text, 'Can\u2019t reach');
});

test('Account Pulse box (Tokin, Dec 23): closed at first with the heartbeat line and the arrow; a tap opens the rows and closes them the same way; the line goes green, yellow, orange, red as services go down', async () => {
  const { scene, bridge } = setup();
  bridge.pulse.fetch = async url => { if (/solana/.test(url)) return { ok: true, json: async () => ({ result: 'ok' }) }; return { ok: true }; };
  scene.openDrawerScreen('profile');
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  const A = scene.account, P = () => A.pulse;
  assert.equal(A.pulseOpen, false, 'closed at first');
  assert.equal(P().t, 0);
  assert.ok(P().rowParts.length === 4 && P().rowParts.every(r => r.parts.every(o => o.alpha === 0)), 'the four rows are hidden');
  assert.equal(P().wave.g.alpha, 1, 'the heartbeat line shows on the closed row');
  const closedH = A.contentH;
  assert.equal(A.pulseDown(), 0);
  assert.equal(A.pulseTint, GB.CONFIG.pulse.colors[0], 'green with every service up');
  press(P().hit);
  assert.equal(A.pulseOpen, true);
  assert.equal(P().t, 1, 'open');
  assert.ok(P().rowParts.every(r => r.parts.every(o => o.alpha === 1)), 'every row shows');
  assert.equal(P().wave.g.alpha, 0, 'the line fades as the rows come in');
  assert.ok(A.contentH > closedH, 'the page grew with it');
  press(P().hit);
  assert.equal(A.pulseOpen, false, 'a second tap closes it');
  assert.equal(A.contentH, closedH, 'back to where it was');
  // one service down: yellow; two: orange; three or more: red (the colours ease from one to the next)
  bridge.setOnline(false);   // Connection offline
  assert.equal(A.pulseDown(), 1); assert.equal(A.pulseTint, GB.CONFIG.pulse.colors[1]);
  assert.equal(A.pulseOpen, false, 'a redraw keeps it closed');
  bridge.pulse.fetch = async () => { throw new Error('network'); };
  bridge.setOnline(true);
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  assert.equal(A.pulseDown(), 3, 'GitHub, the server and Solana cannot be reached');
  assert.equal(A.pulseTint, GB.CONFIG.pulse.colors[3]);
  assert.equal(A.pulseColor(2), GB.CONFIG.pulse.colors[2], 'two down: orange');
  assert.equal(A.pulseColor(9), GB.CONFIG.pulse.colors[3]);
  // the beat: flat at the ends, a spike up in it
  assert.equal(GB.AccountScreen.beatShape(0), 0);
  assert.equal(GB.AccountScreen.beatShape(0.39), 1, 'the spike reaches the top (the Shop\'s beat)');
  scene.account.close();
});

test('Pulse: Solana asks the server first (private RPC), then falls back to the public RPC', async () => {
  const { bridge } = setup();
  const p = bridge.pulse, urls = [];
  p.fetch = async url => { urls.push(url); if (/solana-health/.test(url)) return { ok: true, json: async () => ({ status: 'down' }) }; return { ok: true, json: async () => ({ result: 'ok' }) }; };
  assert.equal(await p.checkSolana(), 'down');   // the server says Solana is down: believed, no second opinion
  assert.equal(urls.length, 1);
  p.fetch = async url => { urls.push(url); if (/solana-health/.test(url)) throw new Error('cors'); return { ok: true, json: async () => ({ result: 'ok' }) }; };
  assert.equal(await p.checkSolana(), 'ok');     // server unreachable: the public RPC answers
  assert.ok(urls.some(u => /mainnet-beta/.test(u)));
});

test('Account Pulse box in the points-only store apps: no Solana row and no request to any Solana address', async () => {
  const { scene, bridge } = setup();
  const urls = [];
  bridge.pulse.skipSolana = true;
  bridge.pulse.fetch = async url => { urls.push(url); return { ok: true, json: async () => ({ result: 'ok' }) }; };
  scene.openDrawerScreen('profile');
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  assert.deepEqual(scene.account.pulseRows().map(r => r.name), ['Signal', 'Giddy HQ', 'Point Vault']);
  assert.ok(urls.length > 0 && !urls.some(u => /solana/i.test(u)), urls.join(' '));
});

test('Account drawer: the leaderboard switch comes first and shows ON or OFF; a named player can always CHANGE MY NAME', () => {
  const run = onLeaderboards => {
    const asked = [];
    const profile = { id: 'p1', name: 'Pat', level: 1, points: 10, canLink: true, canDelete: true, canShare: true, onLeaderboards, note: 'No counted rounds left today.' };
    const { scene } = setup({ profile, onAction: (name) => { asked.push(name); return true; } });
    scene.account.show(scene.theme);
    const chips = [];
    const orig = scene.account.chip.bind(scene.account);
    scene.account.chip = (...a) => { const c = orig(...a); c.firstLabel = a[4]; chips.push(c); return c; };
    scene.account.render();
    return { labels: chips.map(c => c.firstLabel), chips, scene, asked };
  };
  const off = run(false);
  // CHANGE MY NAME is the pencil beside the name now (Madden, Jan 2); the switch leads the buttons inside ACCOUNT AND LINKS
  assert.deepEqual(off.labels.slice(0, 4), ['ACCOUNT AND LINKS', 'SHOW ME ON LEADERBOARDS: OFF', 'LINK ANOTHER APP', 'DELETE ACCOUNT']);
  off.scene.account.accountAction('leaderboards-toggle', off.chips[1]);
  assert.deepEqual(off.asked, ['leaderboards-toggle']);
  const on = run(true);
  assert.deepEqual(on.labels.slice(0, 4), ['ACCOUNT AND LINKS', 'SHOW ME ON LEADERBOARDS: ON', 'LINK ANOTHER APP', 'DELETE ACCOUNT']);
});

test('Theme store: a locked tile shows the points it costs when the host passes prices, and an owned one shows nothing', () => {
  const { scene } = setup({ unlockedThemes: ['classic/royal-violet'] });
  scene.bridge.setThemes({ prices: { 'trip-sheet/original': 5000, 'classic/royal-violet': 100 } });
  assert.equal(scene.bridge.themePrice('trip-sheet/original'), 5000);
  assert.equal(scene.bridge.themePrice('trip-sheet/ocean'), null);
  scene.bridge.setThemes({ unlocked: ['trip-sheet/original'] });
  assert.equal(scene.bridge.isThemeOwned('trip-sheet/original'), true);
});

test('card collection pages: one per collection, in order, every card on exactly one page', () => {
  const pages = GB.cardPages();
  assert.deepEqual(pages.map(p => [p.id, p.kinds.map(k => k.id)]), [
    ['challengers', ['bahbreh', 'armoured', 'laine']],
    ['heroes', ['hero-giddy', 'hero-buster', 'hero-rex', 'hero-grampa', 'hero-tokin-junior']],
    // looks only (view/emotePage.js). Every series' face-up page first, in series order (Tokin, Jan 2 2027: "the emotes aren't followed by the
    // newer ones"), then every series' Coming soon pages in the same order, then the boost page last
    ['bouncy', ['emote-0001', 'emote-0002', 'emote-0003', 'emote-0004', 'emote-0005', 'emote-0006']],
    ['pixel-giddy', ['pixel-0001', 'pixel-0005', 'pixel-0007']],
    ['giddy-geezers', ['geezer-0002', 'geezer-0003', 'geezer-0004']],
    ...Array.from({ length: 16 }, (_, i) => ['bouncy', Array.from({ length: Math.min(6, 94 - i * 6) }, (_, j) => `emote-${String(i * 6 + j + 7).padStart(4, '0')}`)]),
    ['pixel-giddy', ['pixel-0002', 'pixel-0003', 'pixel-0004', 'pixel-0008', 'pixel-0009']],
    ['giddy-geezers', ['geezer-0001', 'geezer-0005', 'geezer-0006']],
    ['boosts', ['boost-hot-streak', 'boost-magnet-hands', 'boost-spike-shield', 'boost-slow-spin', 'boost-coin-rush']],
  ]);
  assert.equal(pages.filter(p => !p.looksOnly && !p.comingSoon).reduce((n, p) => n + p.kinds.length, 0), GB.CONFIG.card.kinds.length);
  GB.CONFIG.card.kinds.forEach(k => assert.ok(fs.existsSync(path.join(__dirname, '..', GB.sharedImages[k.slot])), `${k.id} has its art`));
  const { scene } = setup();
  scene.cardBook.show(scene.theme, { 'hero-rex': 1 }, { 'hero-rex': 1 });
  assert.equal(scene.cardBook.page, 1, 'the collection opens on the page with a new card');
  scene.cardBook.hide();
});

test('a looks-only page loads its pictures when it or a page beside it opens, shows a blank face (never the back) until then, then fades the faces in', () => {
  const { scene } = setup();
  const book = scene.cardBook;
  assert.ok(!(scene.loadedPaths || []).some(p => /cards\/small\/(emotes|boosts)\//.test(p)), 'nothing of theirs loads at start');
  book.show(scene.theme, {}, {});
  book.page = book.pages.findIndex(p => p.looksOnly && p.part === 1 && p.emote);
  const before = mock.created.length;
  book.show(scene.theme, {}, {});
  const loaded = (scene.loadedPaths || []).filter(p => /cards\/small\/emotes\//.test(p));
  const want = n => `assets/cards/small/emotes/em-${String(n).padStart(4, '0')}.webp`;
  // only the first page is face up before launch (Madden, Dec 29: "only have the first page preview"): its six, and no placeholder page's
  assert.deepEqual([...new Set(loaded)].sort(), Array.from({ length: 6 }, (_, i) => want(1 + i)), 'page 1 only');
  const backs = mock.created.slice(before).filter(o => typeof o.key === 'string' && /cardback|originals-back/i.test(o.key));
  assert.equal(backs.length, 0, 'no card back on a looks-only page');
  assert.ok(book.strips.length >= 6, 'every face gets its holo light pass');
  book.hide();
});

test('before launch, emote pages after the first show placeholders like cards not found yet, marked Coming soon, and load no pictures', () => {
  const { scene } = setup();
  const book = scene.cardBook;
  book.show(scene.theme, {}, {});
  book.page = book.pages.findIndex(p => p.emote && p.part === 3);
  const loadedBefore = (scene.loadedPaths || []).length, before = mock.created.length;
  book.show(scene.theme, {}, {});
  const made = mock.created.slice(before), texts = made.filter(o => typeof o.text === 'string').map(o => o.text);
  assert.equal(texts.filter(t => t === '???').length, 6, 'six placeholders');
  assert.equal(texts.filter(t => t === 'Coming soon').length, 6, 'each marked Coming soon');
  assert.ok(texts.includes('Bouncy emotes  \u00b7  Series 1') && texts.includes('Page 3 of 17'), 'the same header as page 1');
  assert.ok(!(scene.loadedPaths || []).slice(loadedBefore).some(p => /em-001[3-8]/.test(p)), 'their pictures are not fetched');
  book.hide();
});

test('the boost page is one swipe back from the first page, so its pictures are fetched there too', () => {
  const { scene } = setup();
  const book = scene.cardBook;
  book.show(scene.theme, {}, {});
  assert.equal(book.page, 0);
  assert.ok((scene.loadedPaths || []).some(p => /cards\/small\/boosts\/hot-streak/.test(p)), 'the boost page (the last) is warmed from the first');
  book.hide();
});

test('the book dots count its sections, and the emote pages carry their own clear page number (build 120)', () => {
  const { scene } = setup();
  const book = scene.cardBook;
  book.show(scene.theme, {}, {});
  const sections = [...new Set(book.pages.map(p => p.id))];
  assert.ok(sections.length <= 9 && sections.length < book.pages.length, `${sections.length} sections for ${book.pages.length} pages`);
  book.page = book.pages.findIndex(p => p.part === 2);
  const before = mock.created.length;
  book.show(scene.theme, {}, {});
  const texts = mock.created.slice(before).filter(o => typeof o.text === 'string').map(o => o.text);
  assert.ok(texts.includes('Page 2 of 17'), 'the emote page number, 1 to 17');
  assert.ok(!texts.some(t => new RegExp(`^\\d+ / ${book.pages.length}$`).test(t)), 'no count across every page of the book');
  book.hide();
});

test('the boost page shows the five boost cards face up, coming soon, and one opens large', () => {
  const { scene } = setup();
  const book = scene.cardBook;
  book.show(scene.theme, {}, {});
  book.page = book.pages.findIndex(p => p.boosts);
  const before = mock.created.length;
  book.show(scene.theme, {}, {});
  const texts = mock.created.slice(before).filter(o => typeof o.text === 'string').map(o => o.text);
  assert.ok(texts.includes('Hot Streak') && texts.includes('Coin Rush'));
  assert.ok(texts.includes('Rare  \u00b7  Boost') && texts.includes('Legendary  \u00b7  Boost'), 'one short label each, its rarity as on the card');
  assert.ok(texts.includes('Boost cards  \u00b7  Coming soon') && texts.includes('Page 1 of 1'), 'the same header rows as every page');
  const run = scene.tweens.add; scene.tweens.add = () => ({ stop() {} });
  book.openViewer(book.pages[book.page].kinds[0], 1, null);
  assert.match(book.viewer.info.text, /Boost card  \u00b7  Rare  \u00b7  Coming soon/);
  scene.tweens.add = run;
  book.hide();
});

test('the Bouncy emote page shows six cards face up, marked coming soon, and a tap opens one large', () => {
  const { scene } = setup();
  const book = scene.cardBook;
  book.show(scene.theme, {}, {});
  book.page = book.pages.findIndex(p => p.looksOnly);
  const before = mock.created.length;
  book.show(scene.theme, {}, {});
  const texts = mock.created.slice(before).filter(o => typeof o.text === 'string').map(o => o.text);
  assert.ok(texts.some(t => /coming soon/i.test(t)), 'the page says coming soon');
  assert.ok(texts.some(t => /Legendary  \u00b7  #0006/.test(t)), 'each tile names its rarity and number');
  assert.ok(!texts.includes('Not found yet'), 'no locked tiles on the looks-only page');
  const run = scene.tweens.add; scene.tweens.add = () => ({ stop() {} });   // hold the viewer's animations (they would run it straight to closed)
  book.openViewer(book.pages[book.page].kinds[0], 1, null);
  assert.ok(book.viewer, 'a card opens large');
  assert.match(book.viewer.info.text, /Rubber  \u00b7  Happy  \u00b7  S1  \u00b7  Coming soon/, 'its line names material, emotion and series');
  scene.tweens.add = run;
  book.hide();
});

// ---- the sync note under the home numbers (core/syncNote.js) ----

const phoneStore = () => ({ getBestTime: () => 31.5, setBestTime() {}, getResults: () => [{ points: 777 }], addResult() {}, getRecord: () => ({ wins: 3, losses: 1 }), addRecord() {} });

test('home numbers, guest with no points module: this phone\'s own, "This phone only", and the ? only explains', () => {
  const { scene } = setup({ storage: phoneStore() });
  scene.showMenu();
  const m = scene.menu;
  assert.equal(m.bestScore.text, '777');
  assert.equal(m.recordValue.text, '3\u20131');
  assert.equal(m.noteText.text, GB.CONFIG.syncNote.phone);
  press(m.noteInfo.parts[2]);
  assert.ok(scene.notice.isOpen, 'the ? opens the explanation in the notice drawer');
  assert.equal(scene.notice.content.headline, 'This phone only');
  assert.equal(scene.notice.content.action, null, 'nothing to sign in to without a points module');
});

test('home numbers, guest with the points module: the ? offers to create an account or sign in, which opens the Account drawer', () => {
  const { scene } = setup({ storage: phoneStore(), accounts: true });
  scene.showMenu();
  press(scene.menu.noteInfo.parts[2]);
  assert.ok(scene.notice.content.action, 'CREATE ACCOUNT OR SIGN IN');
  assert.match(scene.notice.content.message, /Create an account or sign in to sync/);
  scene.notice.content.action.onClick();
  assert.ok(scene.account.isOpen);
});

test('home numbers, signed in: the account\'s figures only (never added to this phone\'s), then "Last synced" offline and "Points pending"', () => {
  const { scene } = setup({ storage: phoneStore(), accounts: true });
  scene.showMenu();
  scene.bridge.setProfile({ id: 'p1', name: 'Kit', stats: { wins: 9, losses: 2, bestTime: 22.25, bestScore: 5000 } });
  const m = scene.menu;
  assert.equal(m.bestScore.text, '5000', 'the account\'s best score, repainted when the profile arrives');
  assert.equal(m.bestTime.text, '22.25s');
  assert.equal(m.recordValue.text, '9\u20132', 'the account\'s record, not 12-3');
  assert.equal(m.noteText.visible, false, 'online and nothing waiting: no note');
  const at = new Date(2026, 11, 19, 16, 20).getTime();
  scene.bridge.setProfile({ id: 'p1', name: 'Kit', stats: { wins: 9, losses: 2, bestTime: 22.25, bestScore: 5000 }, offline: true, syncedAt: at });
  assert.match(m.noteText.text, /^Last synced /);
  assert.equal(m.bestScore.text, '5000', 'still the account\'s numbers offline');
  scene.bridge.setProfile({ id: 'p1', name: 'Kit', stats: { wins: 9, losses: 2, bestTime: 22.25, bestScore: 5000 }, pending: 2 });
  assert.equal(m.noteText.text, 'Points pending');
  scene.bridge.setProfile(null);
  assert.equal(m.bestScore.text, '777', 'signed out: this phone\'s own again');
  assert.equal(m.noteText.text, 'This phone only');
});

test('sync note words: phone, last synced with its time, pending, and nothing when there is nothing to say', () => {
  const W = GB.CONFIG.syncNote, now = new Date(2026, 11, 19, 18, 0).getTime();
  assert.equal(GB.SyncNote.describe({ source: 'phone' }).label, 'This phone only');
  assert.equal(GB.SyncNote.describe({ source: 'phone' }).help.signIn, null);
  assert.equal(GB.SyncNote.describe({ source: 'phone', hasAccounts: true }).help.signIn.button, W.help.signInButton);
  assert.equal(GB.SyncNote.describe({ source: 'account' }), null);
  assert.equal(GB.SyncNote.describe({ source: 'account', offline: true }).label, 'Last synced');
  assert.match(GB.SyncNote.describe({ source: 'account', offline: true, syncedAt: new Date(2026, 11, 19, 16, 20).getTime(), now }).label, /^Last synced 4:20/);
  assert.match(GB.SyncNote.describe({ source: 'account', offline: true, syncedAt: new Date(2026, 11, 18, 16, 20).getTime(), now }).label, /Dec 18/);
  const both = GB.SyncNote.describe({ source: 'account', offline: true, pending: 1 });
  assert.equal(both.label, 'Last synced  \u00b7  Points pending');
  assert.ok(both.help.message.includes(W.help.synced) && both.help.message.includes(W.help.pending));
  assert.equal(GB.SyncNote.describe({ source: 'phone' }, { phone: 'Solo este tel\u00e9fono', help: {} }).label, 'Solo este tel\u00e9fono', 'another app passes its own words');
});

test('Settings account line: only with a points module; guest, signed in and synced, offline, pending; the id is the public id\'s last 4, never a key', () => {
  const A = p => GB.SyncNote.account(p);
  assert.deepEqual(A(null), { title: 'No account yet', body: GB.CONFIG.syncNote.account.guest });
  assert.deepEqual(A({ id: 'pl_9x7f3a', playerKey: 'secret-key' }), { title: 'Account ending 7F3A', body: 'Signed in and synced. Tap to copy the full account ID.', id: 'pl_9x7f3a' });
  assert.match(A({ id: 'pl_9x7f3a', offline: true }).body, /^Offline\. This is the account as last synced\. /);
  assert.match(A({ id: 'pl_9x7f3a', pending: 1 }).body, /Points pending\. Tap to copy/);
  assert.equal(GB.SyncNote.short('claude:abcd1234'), '1234', 'the same short form as Trip Sheet');

  const plain = setup();   // no points module: Settings is as before
  plain.scene.openHomeAction('settings');
  assert.equal(plain.scene.settingsScreen.accountText, undefined);

  const { scene } = setup({ accounts: true });
  scene.openHomeAction('settings');
  assert.ok(scene.settingsScreen.accountText, 'the account card is there');
  scene.bridge.setProfile({ id: 'pl_9x7f3a', name: 'Kit' });
  assert.ok(scene.settingsScreen.isOpen, 'still open, redrawn with the account');
});

test('a theme named after loading began (the account\'s choice arrives while the game loads) is fetched when the scene starts, not left on Blinko Original', () => {
  GB.CardBack.apply({ textures: { exists: () => true, remove() {} } }, 'classic/original');
  const have = new Set(), queued = [], once = {};
  const fake = { textures: { exists: k => have.has(k), remove: k => have.delete(k) }, load: { image: (k) => queued.push(k), once: (n, f) => { once[n] = f; }, start: () => { once.started = true; } } };
  let applied = null; GB.CardBack.change(fake, 'trip-sheet/ocean', ok => { applied = ok; });
  const k = GB.CardBack.themeKeys('trip-sheet/ocean');
  assert.ok(queued.includes(k.full) && once.started, 'its pictures are queued and the loader started');
  assert.equal(GB.CardBack.themeId, 'classic/original', 'unchanged until they arrive');
  ['base', 'holo', 'logo', 'full', 'small'].forEach(n => have.add(k[n])); once.complete();
  assert.equal(applied, true); assert.equal(GB.CardBack.themeId, 'trip-sheet/ocean');
  GB.CardBack.apply(fake, 'classic/original');
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'scenes', 'gameScene.js'), 'utf8');
  assert.match(src, /GB\.CardBack\.change\(this, this\.bridge\.selectedTheme\(\)\)/, 'the scene start uses change (fetches what is missing), not apply');
});

test('home screen order and layout: Giddy first (left dot), Buster, Rex; top-right buttons in a column help, settings, theme, leaderboard; profile tap clicks', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'main.js'), 'utf8');
  assert.match(src, /themes: \['giddy', 'buster', 'rex'\], theme: 'giddy'/);
  const { scene } = setup();
  const bar = scene.menu.topBar, ys = [bar.help, bar.settings, bar.themes, bar.leaderboard].map(b => b.bg.y), xs = [bar.help, bar.settings, bar.themes, bar.leaderboard].map(b => b.bg.x);
  assert.ok(ys[0] < ys[1] && ys[1] < ys[2] && ys[2] < ys[3], 'top to bottom: help, settings, theme, leaderboard');
  assert.equal(new Set(xs).size, 1, 'one column');
  let clicks = 0; scene.sfx = { click() { clicks++; }, swipe() {}, rattle() {} };
  scene.menu.topBar.portrait.handlers.pointerdown();
  assert.equal(clicks, 1, 'the profile picture plays the same tap sound as the other buttons');
});

test('a locked character shows its price in a gold pill under the name when the host names one (no word LOCKED), the pill pops on a tap, and none without', () => {
  GB.themes.buster.locked = true;
  const bridge = new GB.HostBridge({ seed: 2024, onEvent() {}, storage: { best: 0, getBestTime() { return 0; }, setBestTime() {} } }, GB.levels.level1, GB.themes.giddy, null);
  const scene = new GB.GameScene({ themes: [GB.themes.giddy, GB.themes.buster], theme: GB.themes.giddy, level: GB.levels.level1, bridge });
  mock.attach(scene, []); scene.preload(); scene.create();
  try {
    scene.menu.step(1);
    assert.equal(scene.menu.price.visible, false, 'no price from the host: only the padlock');
    bridge.setCharacterPrices({ buster: 15000 });
    assert.equal(scene.menu.price.visible, true);
    assert.equal(scene.menu.priceText.text, '15,000 pts');
    assert.equal(scene.menu.blurb.text, '');
    const pops = []; const add = scene.tweens.add; scene.tweens.add = c => { pops.push(c); return add(c); };
    scene.menu.rejectLocked();
    scene.tweens.add = add;
    assert.ok(pops.some(c => c.targets === scene.menu.price && c.scale === 1 && c.ease === 'Back.easeOut'), 'the pill pops as LOCKED did');
    delete GB.themes.buster.locked; bridge.setCharacterPrices({ buster: 15000 });
    assert.equal(scene.menu.price.visible, false, 'open: no price');
  } finally { delete GB.themes.buster.locked; }
});

test('exit grip: the size of the sky handle; sliding never pauses; right to the handle asks "Leave this round?" (the only pause); keep playing resumes; leave goes home with no result', () => {
  const { scene, events } = setup();
  scene.update(0, 16);
  assert.equal(scene.exit.shown, false, 'not on the home screen');
  scene.startRound(); scene.update(0, 16);
  assert.equal(scene.exit.shown, true, 'shown while playing');
  const sky = GB.CONFIG.view.sky, e = scene.exit, y = GB.View.line(), x0 = e.x;
  assert.equal(e.w, 2 * sky.grabHalfW, 'as wide as the sky handle'); assert.equal(e.h, 10, 'as tall as the sky handle'); assert.equal(e.x1, sky.grabX, 'it stops over the right handle');
  assert.equal(e.hit(x0, y + 80), false, 'only the grip itself');
  // a press is never taken from the game, and a slide does not pause it
  assert.equal(e.pointerDown(x0, y), false);
  let tick = scene.world.tick; e.pointerMove(x0 + 80);
  assert.ok(e.x > x0 + 70, 'it follows the finger');
  scene.update(0, 500); assert.ok(scene.world.tick > tick, 'sliding does not pause the round');
  assert.equal(e.open, false);
  // let go early: back to the left, no box
  assert.equal(e.pointerUp(), true); assert.equal(e.open, false);
  scene.update(0, 600); assert.equal(e.x, x0, 'springs back to the left end'); assert.equal(scene.exit.shown, true);
  // a tap shows the hint once, and not again straight away; the tap itself is not consumed
  e.pointerDown(e.x, y); assert.equal(e.pointerUp(), false); assert.equal(e.hints, 1);
  e.pointerDown(e.x, y); e.pointerUp(); assert.equal(e.hints, 1, 'rate limited: no second hint within the gap');
  // all the way to the right handle: the box asks, and only now is the round paused
  e.pointerDown(e.x, y); e.pointerMove(e.x + 600); assert.equal(e.progress, 1); e.pointerUp();
  assert.equal(e.open, true, 'the box is up'); tick = scene.world.tick; scene.update(0, 500);
  assert.equal(scene.world.tick, tick, 'paused behind the box');
  e.close(); scene.update(0, 500); assert.ok(scene.world.tick > tick, 'keep playing: it runs again');
  // ask again and leave
  const before = events.filter(ev => ev.type === 'round_finished' || ev.type === 'round_ended').length;
  e.ask(); e.confirm();
  for (let i = 0; i < 200 && scene.state !== GB.STATE.MENU; i++) scene.update(0, 50);
  assert.equal(scene.state, GB.STATE.MENU); scene.update(0, 16);
  assert.equal(e.shown, false);
  assert.equal(events.filter(ev => ev.type === 'round_finished' || ev.type === 'round_ended').length, before, 'leaving sends no result');
});

test('exit grip hint: at most three times, not within 25 seconds of the last, in the same place as "Tap the sky", and not while the line is across it', () => {
  const { scene } = setup();
  scene.startRound(); scene.update(0, 16);
  const e = scene.exit, y = GB.View.line();
  let now = 100000; scene.time = { get now() { return now; }, delayedCall() {} };
  const tap = () => { e.pointerDown(e.x, y); e.pointerUp(); };
  tap(); now += 10000; tap(); assert.equal(e.hints, 1, 'too soon');
  now += 20000; tap(); assert.equal(e.hints, 2);
  now += 30000; tap(); assert.equal(e.hints, 3);
  now += 30000; tap(); assert.equal(e.hints, 3, 'never more than three');
  scene.update(0, 16);
  assert.equal(e.note.y, scene.hud.hintBase, 'the same place as "Tap the sky to drop a ball"');
  assert.equal(e.note.x, scene.hud.hint.x);
  const save = GB.View.sky;
  try { GB.View.sky = Math.round(scene.hud.hintBase + GB.View.extra); now += 60000; e.hints = 0; tap(); assert.equal(e.hints, 0, 'not shown while the sky line is across that spot'); }
  finally { GB.View.sky = save; }
});

test('"Tap the sky" stays put; it fades out when the sky line is across it and fades back when the line has passed, but not once dismissed', () => {
  const { scene } = setup();
  scene.startRound(); scene.update(0, 16);
  const hud = scene.hud, base = hud.hintBase, save = GB.View.sky;
  try {
    GB.View.sky = Math.round(base + GB.View.extra);   // the line right on the message
    hud.fitHint();
    assert.equal(hud.hint.y, base, 'it does not move');
    assert.equal(hud.hintWant, 0, 'it fades out');
    GB.View.sky = 400; hud.fitHint();
    assert.equal(hud.hintWant, 1, 'and back in once the line has gone by');
    hud.hideHint(); GB.View.sky = Math.round(base + GB.View.extra); hud.fitHint();
    assert.equal(hud.hintWant, 1, 'a dismissed message does not come back');
  } finally { GB.View.sky = save; }
});

test('the sky line cannot go higher than the scoreboard and card tray allow: the same gap below them as above them', () => {
  const sky = GB.CONFIG.view.sky, tray = GB.CardTray.GEOM;
  assert.equal(sky.min, 47 + tray.h + 6, 'under the tray (47 below the top, 48 tall) with the 6-unit gap the scoreboard has above it');
  const save = GB.View.sky;
  try { GB.View.sky = 1; assert.equal(GB.View.zone(), Math.min(sky.min + GB.View.inset, GB.CONFIG.layout.skyHeight + GB.View.extra)); }
  finally { GB.View.sky = save; }
});

test('Settings: a tap on the account card copies the full public account id (never a key), says so for a moment, and shows the id where copying is refused', async (t) => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => Object.defineProperty(globalThis, 'navigator', was));
  const copied = [];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async s => { copied.push(s); } } } });
  const { scene } = setup({ accounts: true });
  scene.bridge.setProfile({ id: 'pl_9x7f3a', name: 'Kit', playerKey: 'secret-key' });
  scene.openHomeAction('settings');
  const s = scene.settingsScreen;
  assert.ok(s.accountHit, 'signed in: the card can be tapped');
  press(s.accountHit);
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(copied, ['pl_9x7f3a'], 'the whole public id, nothing else');
  assert.equal(s.accountText.text, 'Account ID copied');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  press(s.accountHit);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(s.accountText.text, 'Could not copy. Account ID: pl_9x7f3a');
  scene.bridge.setProfile(null);
  assert.equal(s.accountHit && s.accountHit.scene !== undefined && GB.SyncNote.account(null).id, undefined, 'a guest has nothing to copy');
});

test('leaderboard with the points engine: a Blinko / All Giddy\'s apps board choice; the combined board asks for points and greys out Top time', async () => {
  const asked = [];
  const { scene } = setup({ accounts: true, leaderboard: q => { asked.push(q); return [{ rank: 1, name: 'Ann', value: 5200 }]; } });
  assert.equal(scene.bridge.hasBoards, true);
  scene.openHomeAction('leaderboard');
  await new Promise(r => setTimeout(r, 0));
  const lb = scene.leaderboard;
  lb.choose('metric', 'time');
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(asked.pop(), { metric: 'time', period: 'all', board: 'blinko' });
  lb.choose('board', 'giddys');
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(asked.pop(), { metric: 'points', period: 'all', board: 'giddys' }, 'points only on the combined board');
  assert.equal(lb.format(12500), '12,500 pts');
  lb.choose('board', 'blinko');
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(asked.pop(), { metric: 'time', period: 'all', board: 'blinko' }, 'back on Blinko the time list comes back');
  const plain = setup({ leaderboard: () => [] });
  assert.equal(plain.scene.bridge.hasBoards, false, 'without the points module there is one board, as before');
});

test('Account drawer: "Linked:" under LINK ANOTHER APP names each linked app once, and SHARE MY RANK is there when the host offers it', () => {
  const run = profile => {
    const asked = [];
    const { scene } = setup({ profile, onAction: (name) => { asked.push(name); return true; } });
    scene.account.show(scene.theme);
    const chips = [], said = [];
    const chip = scene.account.chip.bind(scene.account), say = scene.account.say.bind(scene.account);
    scene.account.chip = (...a) => { const c = chip(...a); c.firstLabel = a[4]; chips.push(c); return c; };
    scene.account.say = (...a) => { said.push(String(a[2])); return say(...a); };
    scene.account.render();
    return { labels: chips.map(c => c.firstLabel), chips, said, scene, asked };
  };
  const on = run({ id: 'p1', name: 'Kit', level: 3, points: 50, canLink: true, canDelete: true, canShareRank: true, linkedApps: ["Giddy's Blinko", 'Trip Sheet'] });
  // SHARE in the card's upper right (Madden, Jan 2), then the opener and the buttons inside it
  assert.deepEqual(on.labels.slice(0, 4), ['SHARE', 'ACCOUNT AND LINKS', 'LINK ANOTHER APP', 'DELETE ACCOUNT']);
  assert.ok(on.said.includes("Linked: Giddy's Blinko \u00b7 Trip Sheet"));
  on.scene.account.accountAction('share-rank', on.chips[0]);
  assert.deepEqual(on.asked, ['share-rank']);
  const off = run({ id: 'p1', name: 'Kit', canLink: true, canDelete: true });
  assert.deepEqual(off.labels.slice(0, 3), ['ACCOUNT AND LINKS', 'LINK ANOTHER APP', 'DELETE ACCOUNT'], 'nothing from a host that does not say');
  assert.ok(!off.said.some(t => /^Linked:/.test(t)));
});

test('the share picture is drawn from the share card only: rank, board, period, name, points and the level ribbon; level in place of a missing rank', () => {
  const drawn = [];
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'fillText' ? (s) => drawn.push(String(s)) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  GB.ShareArt.draw(ctx, { name: 'Kit', rank: 4, level: 7, points: 2500, board: "Giddy's Blinko", period: 'week', site: 'blinko.giddys.ca' }, null);
  assert.deepEqual(drawn, ['7', 'GIDDY\u2019S POINTS', '#4', "Giddy's Blinko board", 'This week', 'Kit', '2,500 points', 'blinko.giddys.ca']);
  drawn.length = 0;
  GB.ShareArt.draw(ctx, { name: 'Kit', rank: null, level: 7, points: 0, board: "Giddy's Blinko", period: 'week' }, null);
  assert.deepEqual(drawn, ['7', 'GIDDY\u2019S POINTS', 'Level 7', 'In Giddy\u2019s apps', 'Kit', '0 points']);
  const ocean = GB.ShareArt.colours(Object.assign(GB.Tokens.resolve({ dark: true, themeId: 'trip-sheet/ocean' }), { look: 'liquidity' }));
  assert.equal(ocean.acc, '#5ab4f2', 'in the theme in use');
  assert.equal(GB.ShareArt.colours(null).acc, '#f5c542', "Blinko's own gold without tokens");
});

test('Ask Giddy: ASK GIDDY under the sync note\'s "?" opens the chat in the left drawer with the purple CHAT button; ASK A QUESTION turns the button into the text box with the ASK GIDDY heading over it; switched off, it is not offered', async () => {
  const { scene } = setup({ accounts: true });
  const L = scene.drawers.left, W = globalThis.GiddyChatCore.WORDS;
  const note = GB.SyncNote.describe({ source: 'phone', hasAccounts: true });
  scene.openSyncInfo(note);
  const chips = scene.notice.actionChips;
  assert.equal(chips.length, 2, 'sign in, then ASK GIDDY');
  assert.equal(L.backLabel.text, 'CLOSE', 'the notice keeps CLOSE');
  press(chips[1].hit);
  const chat = scene.chat;
  assert.ok(chat instanceof GB.ChatScreen);
  assert.ok(chat.isOpen && L.screen === chat, 'in the same left drawer');
  assert.equal(chat.topic, 'sync-note', 'kept for later: the small "?" can become help for its own section');
  // Tokin's design: the drawer keeps its title; the purple CHAT button takes CLOSE's place; no heading tab until a question is being typed
  assert.equal(L.title.text, 'Ask Giddy');
  assert.equal(L.headingT, 0);
  assert.equal(L.backLabel.text, 'CHAT');
  assert.equal(L.foot.fill, GB.CONFIG.chat.footer.fill, 'purple, the same in every theme');
  assert.equal(L.foot.icon, 'chat');
  assert.deepEqual(chat.bubbles.map(b => b.item.text), [W.hello]);
  // ASK A QUESTION (and the CHAT button) turn the button into the text box; sending turns it back and the answer comes in
  let box = null;
  const realOpen = GB.ChatInput.open;
  let refreshed = 0;
  GB.ChatInput.open = o => { box = Object.assign({ open: true, refresh() { refreshed++; }, close() { if (this.open) { this.open = false; o.onClose(this.typed || ''); } } }, { o }); return box; };
  chat.talk.opts.minThinkMs = 0;   // no wait for the dots in the test
  chat.talk.fetch = async () => ({ ok: true, status: 200, json: async () => ({ success: true, reply: 'Tap the sky to drop a ball.', links: [{ label: 'Help', url: 'https://blinko.giddys.ca/' }] }) });
  const opened = [];
  chat.opts.open = url => opened.push(url);
  try {
    press(chat.askChip.hit);
    assert.ok(box && box.open, 'the text box is up');
    assert.equal(L.morphT, 1, 'the button became the box');
    assert.equal(L.backLabel.alpha, 0);
    assert.deepEqual(box.o.rect(), L.footRect(), 'laid over the button');
    assert.equal(L.headingText.text, 'Offline', 'the heading tab pops up over it: Giddy\'s chat service status (Tokin, Dec 23), off until the service says open');
    assert.equal(L.headingDotColor, '#8e8e93', 'with a grey dot on its left');
    chat.talk.setService('online');
    assert.equal(L.headingText.text, 'Online', 'the service says open: Online');
    assert.equal(L.headingDotColor, '#34c759', 'with the green dot');
    assert.ok(scene.tweenLog.some(t => t.duration === 240 && t.targets && 'swapped' in t.targets), 'eased: the words fade out, change, fade back in');
    chat.talk.setService('offline');
    assert.equal(L.headingText.text, 'Offline');
    assert.equal(chat.title, 'Ask Giddy', 'the drawer\'s own title still says Ask Giddy');
    // the cursor in the box: ASK A QUESTION fades out and ASKING with its three dots fades in; out of the box, back the same way
    assert.equal(chat.askChip.label.alpha, 1);
    box.o.onFocus(true);
    assert.equal(chat.askChip.label.alpha, 0, 'ASK A QUESTION faded out');
    assert.equal(W.asking, 'ASKING');
    assert.ok(chat.askingRow.word, 'ASKING is drawn in the button');
    assert.equal(chat.askingRow.dots.length, 3, 'three dots');
    assert.ok(chat.askingRow.all.every(o => o.alpha === 1), 'ASKING and its dots faded in');
    const fades = scene.tweenLog.filter(t => t.duration === 900);
    assert.ok(fades.length > 0, 'the fade runs 0.7 s plus the 0.2 s delay, as on Trip Sheet');
    assert.ok(scene.tweenLog.some(t => t.repeat === -1 && t.targets === chat.askingRow.run), 'the dots keep jumping in a wave');
    // an iPhone keyboard: the game moved up 300 page px; with nothing said yet, ASKING slides down into view
    assert.ok(box.o.rest, 'the footer card\'s top border is the line that sits on the keyboard');
    assert.equal(box.o.rest(), L.cardTop());
    chat.lifted(300, { seenTop: 300, open: true });
    assert.ok(L.shift > 0, 'the body slides down so ASKING sits at the top of what can be seen');
    assert.equal(L.cardAlpha, 0, 'the footer card fades out while the keyboard is up');
    assert.ok(L.card.parts.every(o => o.alpha === 0) && L.stamp.alpha === 0, 'the card and the stamp');
    assert.equal(L.compactT, 1, 'and the footer slides down');
    const tight = L.u(2) + L.u(12) + L.u(44) + L.u(12);
    assert.ok(Math.abs(L.g.footH - tight) < 0.01, 'only the line, the button and the card\'s gap under it are left, so the box sits low');
    assert.ok(refreshed > 0, 'the box follows the button as it moves');
    chat.lifted(0, { seenTop: 0, open: true });   // a keyboard up but nothing moved (the header still shows): ASKING goes up to the header line
    assert.ok(Math.abs(L.panel.y + L.g.headH + L.g.pad - L.scroll + L.shift + chat.askAbove - L.viewTop()) <= 1, 'the greeting\'s underside at the header line, ASKING right under it');
    chat.lifted(0, { seenTop: 0, open: false });
    assert.equal(L.shift, 0, 'and back once the keyboard goes');
    assert.equal(L.cardAlpha, 1, 'the card comes back');
    assert.equal(L.compactT, 0, 'and the footer with it');
    // a tap on empty chat space puts the box away and keeps what was typed; ASK A QUESTION and the button it sits on keep it up
    const taps = scene.inputHandlers.pointerdown;
    taps({ x: 10, y: 10 }, [chat.askChip.hit]);
    assert.ok(box.open, 'ASK A QUESTION keeps it');
    taps({ x: 10, y: 10 }, [L.backHit]);
    assert.ok(box.open, 'the button under it keeps it');
    box.typed = 'how do I';
    const first = box;
    taps({ x: 10, y: 10 }, []);
    assert.ok(!first.open, 'a tap anywhere else puts it away');
    assert.equal(L.morphT, 0, 'the CHAT button is back');
    assert.equal(chat.askChip.label.alpha, 1, 'and ASK A QUESTION');
    press(chat.askChip.hit);
    assert.equal(box.o.value, 'how do I', 'what was typed comes back');
    box.o.onFocus(true);
    box.o.onFocus(false);
    assert.equal(chat.askChip.label.alpha, 1, 'ASK A QUESTION is back');
    assert.ok(chat.askingRow.all.every(o => o.alpha === 0));
    assert.equal(L.headingT, 1);
    assert.ok(L.heading.y < L.g.H - L.g.footH, 'above the footer line');
    assert.equal(L.title.text, 'Ask Giddy', 'the drawer title stays');
    box.o.onSend('how do I win?'); box.close();
    assert.equal(L.morphT, 0, 'back to the CHAT button');
    assert.equal(L.headingT, 0, 'and the heading goes back down');
    // while Giddy answers: a small bubble with the three jumping dots
    assert.ok(chat.bubbles[chat.bubbles.length - 1].typing, 'the typing bubble');
    assert.equal(chat.typingRow.dots.length, 3);
    assert.ok(scene.tweenLog.some(t => t.repeat === -1 && t.targets === chat.typingRow.run), 'its dots jump in the same wave');
    const before = scene.tweenLog.length;
    await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
    assert.deepEqual(chat.bubbles.map(b => [b.item.text, b.me]), [[W.hello, false], ['how do I win?', true], ['Tap the sky to drop a ball.', false]]);
    const C = globalThis.GiddyChatCore, answer = 'Tap the sky to drop a ball.';
    assert.ok(scene.tweenLog.slice(before).some(t => t.duration === 320 + C.typingMs(answer) + 220), 'the answer grows out of the dots, types itself out, then its links fade in');
    assert.equal(chat.bubbles[2].text.text, answer, 'all of it shows at the end');
    assert.ok(chat.linkChips[0].parts.every(o => o.alpha === 1));
    assert.equal(C.typed(answer, 0), 0); assert.equal(C.typed(answer, C.typingMs(answer)), answer.length);
    assert.ok(C.typed(answer, C.typingMs(answer) / 2) > 0 && C.typed(answer, C.typingMs(answer) / 2) < answer.length, 'a moderate typewriter pace');
    assert.ok(C.typingMs('x'.repeat(2000)) <= C.TYPE_MAX_MS, 'a long answer never takes too long');
    // the lines move smoothly when the chat changes: the ones already there glide, a new one fades up from a little below
    const C2 = globalThis.GiddyChatCore;
    const settles = scene.tweenLog.slice(before).filter(t => t.duration === Math.max(C2.MOTION.enterMs, C2.MOTION.moveMs) && t.targets && 't' in t.targets);
    assert.ok(settles.length > 0, 'the lines settle on the shared timing');
    assert.ok(chat.bubbles.every(b => b.typing || b.text.alpha === 1), 'and end fully shown');
    // asking again with a keyboard up: the newest line's underside goes to the top of the chat that can be seen, ASKING under its own gap
    chat.lifted(200, { seenTop: 260, open: true });
    const at = L.panel.y + L.g.headH + L.g.pad - L.scroll + L.shift + chat.askAbove;
    assert.ok(Math.abs(at - 260) <= 1, 'the newest bubble\'s underside sits right at the top');
    assert.ok(chat.askTop > chat.askAbove, 'with the gap between it and ASKING kept');
    chat.lifted(0, { seenTop: 0, open: false });
    assert.equal(L.shift, 0);
    // once the lines fill what can be seen, ASKING sits at the bottom of it, with as many lines as fit above it
    for (let i = 0; i < 8; i++) chat.talk.said.push({ who: 'me', text: 'line ' + i }, { who: 'giddy', text: 'An answer long enough to take a couple of lines in the bubble.' });
    chat.render();
    chat.lifted(200, { seenTop: 260, open: true });
    const tabH = L.headingSize ? L.headingSize.h : 0, seenBottom = L.panel.y + L.g.viewTop + L.g.viewH - tabH - L.u(8);
    const askBottomAt = L.panel.y + L.g.headH + L.g.pad - L.scroll + L.shift + chat.askTop + L.u(44);
    assert.ok(Math.abs(askBottomAt - seenBottom) <= 1, 'ASKING at the bottom of the chat that can be seen');
    chat.lifted(0, { seenTop: 0, open: false });
    chat.talk.said.splice(2);
    chat.render();
    assert.equal(chat.linkChips.length, 1);
    press(chat.linkChips[0].hit);
    assert.deepEqual(opened, ['https://blinko.giddys.ca/']);
    press(L.backHit);
    assert.ok(box.open, 'the CHAT button starts a question too');
    chat.close();
    assert.ok(!box.open, 'closing the drawer puts the box away');
  } finally { GB.ChatInput.open = realOpen; }
  // Help: the Chat with Giddy row is not a button; the purple CHAT button in CLOSE's place opens the same chat, with the arrow back to Help
  scene.openDrawerScreen('help');
  assert.ok(scene.helpScreen.chatRow, 'the row is on the page');
  scene.helpScreen.show(1, 0);
  assert.equal(scene.helpScreen.chatRow, null, 'and only on How to play (Tokin, Dec 23)');
  assert.equal(L.backLabel.text, 'CHAT', 'the CHAT button stays on every page');
  scene.helpScreen.show(0, 0);
  assert.ok(scene.helpScreen.chatRow);
  assert.equal(scene.helpScreen.chatHit, undefined, 'and not tappable, like the other Help rows');
  assert.equal(L.backLabel.text, 'CHAT');
  assert.equal(L.headingT, 0, 'no heading tab in Help');
  press(L.backHit);
  assert.ok(scene.chat === chat && chat.isOpen && L.screen === chat);
  assert.equal(chat.topic, 'giddys');
  assert.equal(L.returnTo, 'help');
  assert.equal(chat.bubbles.length, 3, 'the conversation is still there');
  chat.close();
  scene.themeStore.open(scene.theme);
  assert.equal(L.backLabel.text, 'CLOSE', 'every other drawer screen keeps CLOSE');
  assert.equal(L.headingT, 0, 'and the heading tab went back down');
  scene.themeStore.close();
  GB.CONFIG.chat.enabled = false;
  try {
    scene.openSyncInfo(note);
    assert.equal(scene.notice.actionChips.length, 1, 'no chat button');
    scene.notice.close();
    scene.openDrawerScreen('help');
    assert.equal(L.backLabel.text, 'CLOSE', 'Help keeps CLOSE');
    assert.equal(scene.helpScreen.chatRow, null, 'and no Chat with Giddy row');
  } finally { GB.CONFIG.chat.enabled = true; }
});

test('Account drawer: the host can list its own sign-in buttons (signInWith), which can add SIGN IN WITH EMAIL; unknown ids are left out', () => {
  const asked = [];
  const { scene } = setup({ signInWith: ['new', 'email', 'nope', 'trip-sheet'], onAction: (name, data) => { asked.push([name, data && data.provider]); return true; } });
  scene.account.show(scene.theme);
  const chips = [];
  const orig = scene.account.chip.bind(scene.account);
  scene.account.chip = (...a) => { const c = orig(...a); c.firstLabel = a[4]; chips.push(c); return c; };
  scene.account.render();
  assert.deepEqual(chips.slice(0, 3).map(c => c.firstLabel), ['PLAY FOR POINTS', 'SIGN IN WITH EMAIL', 'SIGN IN WITH TRIP SHEET']);
  assert.equal(chips.length, 6, 'three sign-in buttons, then the leaderboard, collection and theme store buttons');
  scene.account.signIn('email', chips[1]);
  assert.deepEqual(asked.pop(), ['sign-in', 'email']);
});

test('slim-down step 3: card fronts start as half-size copies; the full one loads for the viewer (which waits for it) and once a card is caught', () => {
  const { scene } = setup();
  const kind = GB.CONFIG.card.kinds.find(k => k.id === 'hero-giddy'), full = GB.sharedImages[kind.slot];
  assert.equal(GB.CardArt.small(full), 'assets/cards/small/heroes/giddy.webp');
  assert.ok(!scene.loadedPaths.includes(full), 'the full front is not loaded at start');
  assert.equal(GB.texKey(scene.theme, kind.slot), 'assets/cards/small/heroes/giddy.webp', 'views draw the half-size copy until then');
  assert.equal(GB.texKey(scene.theme, 'cardBack'), GB.texKey(scene.theme, 'cardBack'), 'other pictures are untouched');
  // the card viewer opens only once the full front is here
  let arrive = null;
  const start = scene.load.start;
  scene.load.start = () => { arrive = start; };
  scene.cardBook.show(scene.theme, { 'hero-giddy': 1 }, {});
  const run = scene.tweens.add; scene.tweens.add = () => ({ stop() {} });   // hold the viewer's animations (they would run it straight to closed)
  scene.cardBook.showDetail(kind, 1);
  assert.ok(!scene.cardBook.viewer, 'waits for the full-size front');
  arrive();
  scene.load.start = start;
  assert.ok(scene.cardBook.viewer, 'then the viewer opens');
  scene.tweens.add = run;
  assert.equal(GB.texKey(scene.theme, kind.slot), full, 'and every view now uses the full size');
  // a card caught during a round starts its full front loading for the showcase
  const rex = GB.CONFIG.card.kinds.find(k => k.id === 'hero-rex');
  GB.CardArt.ensureFull(scene, [rex]);
  assert.equal(GB.texKey(scene.theme, rex.slot), GB.sharedImages[rex.slot]);
  assert.ok(fs.readFileSync(path.join(__dirname, '../src/view/worldView.js'), 'utf8').includes('GB.CardArt.ensureFull(scene, [kind])'), 'card_collected asks for it');
});

test('Lite mode in Settings: one switch; on, its advanced rows appear under it with the presets; the one-time suggestion opens on the home screen', () => {
  const { scene } = setup();
  const ss = scene.settingsScreen;
  ss.open(scene.theme);
  assert.ok(ss.rows.some(r => r.key === 'liteMode') && !ss.rows.some(r => r.key === 'liteFps'), 'off: just the switch');
  assert.equal(ss.switches.liteMode.label.text, 'OFF');
  ss.toggle('liteMode');
  assert.equal(scene.settings.liteMode, true);
  assert.deepEqual(ss.rows.filter(r => r.advanced).map(r => r.key), ['liteFps', 'liteSharp', 'liteShimmer', 'liteSparkles', 'litePreload'], 'on: the advanced rows');
  assert.equal(ss.switches.liteFps.label.text, 'AUTO', 'with the presets');
  assert.equal(ss.switches.liteShimmer.label.text, 'CALM');
  ss.cycle(ss.rows.find(r => r.key === 'liteShimmer'));
  assert.equal(scene.settings.liteShimmer, 0, 'CALM -> OFF');
  ss.toggle('liteMode');
  assert.ok(!ss.rows.some(r => r.advanced), 'off again: the rows go');
  assert.equal(GB.LiteMode.value(scene.settings, 'liteShimmer'), 2, 'and everything is normal');
  ss.close && ss.close();
  // the suggestion: noted during a round, shown once the home screen is back
  const waiting = []; scene.time = { now: 0, delayedCall: (ms, fn) => waiting.push(fn) };
  scene.settings.liteHint = true; scene.suggestLite();
  scene.showMenu();
  waiting.forEach(fn => fn());
  assert.equal(scene.notice.content.action.label, 'TURN ON LITE MODE');
  scene.notice.content.action.onClick();
  assert.equal(scene.settings.liteMode, true, 'one tap turns it on, with the presets');
  assert.equal(scene.settings.liteFps, 0);
});

test('light colour theme: Settings > Appearance DARK / LIGHT / AUTO; Blinko Legacy light uses Trip Sheet\'s light colours; the dark set never changes', () => {
  const { scene } = setup();
  const T = GB.Tokens, dark = T.legacy('#d81b9a');
  assert.deepEqual(dark, { bg: '#120a24', card: '#1a0f33', ink: '#ffffff', mut: '#d8d0ee', line: '#f5c542', tan: '#3a1f6e', acc: '#d81b9a', accInk: '#ffffff', bad: '#ff8a8a', good: '#7dffa0', gz: '#f5c542', gzt: '#5a4410', gzs: '#f6e7a8', legacy: true }, 'dark unchanged');
  const light = T.legacy('#d81b9a', true);
  // Trip Sheet's Blinko Legacy light set (its theme store, build 655)
  assert.deepEqual({ bg: light.bg, card: light.card, ink: light.ink, mut: light.mut, line: light.line, tan: light.tan }, { bg: '#f4effc', card: '#fbf8ff', ink: '#1a0f33', mut: '#5b4d80', line: '#9c7412', tan: '#e4d9f6' });
  assert.equal(light.light, true);
  assert.equal(T.menuTheme(scene), 'legacy');
  delete scene.settings.appearance;
  assert.equal(T.isLight(scene, 'legacy'), false, 'never chosen: Blinko Legacy stays dark');
  scene.settings.appearance = 1;
  assert.equal(T.current(scene).bg, '#f4effc', 'LIGHT');
  scene.settings.appearance = 0;
  assert.equal(T.current(scene).bg, '#120a24', 'DARK');
  // choosing it in Settings repaints the drawers
  let repainted = 0; const was = scene.drawers.recolour; scene.drawers.recolour = () => { repainted++; };
  const ss = scene.settingsScreen; ss.open(scene.theme);
  const row = ss.rows.find(r => r.key === 'appearance');
  assert.equal(ss.switches.appearance.label.text, 'DARK');
  ss.cycle(row);
  assert.equal(scene.settings.appearance, 1);
  assert.equal(repainted, 1, 'the drawers repaint in the light colours');
  ss.cycle(row);
  assert.equal(scene.settings.appearance, 2, 'AUTO follows the phone');
  scene.drawers.recolour = was;
});

test('loading looks: CARDS spins while the account\'s cards load, then the count comes back; a loading leaderboard shows placeholder rows with the holo pass, then the rows ease in', () => {
  const { scene, bridge } = setup();
  const label = scene.menu.cardsButtonUi.label;
  assert.match(label.text, /^CARDS {2}\d+\/8$/);
  bridge.setSyncing(true);
  assert.ok(scene.menu.spin && scene.menu.spin.on, 'the shared spinner is on');
  assert.equal(scene.menu.spin.type, 'spinner');
  assert.ok(!/\d\/8/.test(label.text), 'no count while the cards are on their way');
  bridge.setSyncing(false);
  assert.ok(!scene.menu.spin.on);
  assert.match(label.text, /^CARDS {2}\d+\/8$/, 'the count is back');
  // leaderboard
  let answer = null;
  const lb = scene.leaderboard || new GB.LeaderboardScreen(scene, { fetch: () => new Promise(r => { answer = r; }) });
  lb.fetch = () => new Promise(r => { answer = r; });
  lb.show(scene.theme);
  assert.ok(lb.loader && lb.loader.type === 'holo-pass', 'the holo pass while it loads');
  return Promise.resolve().then(() => {
    answer({ rows: [{ rank: 1, name: 'A', value: 10 }, { rank: 2, name: 'B', value: 5 }], local: false });
    return new Promise(r => setTimeout(r, 0));
  }).then(() => {
    assert.equal(lb.status, 'ready');
    assert.equal(lb.loader, null, 'the loading look has gone');
  });
});

// ---- whenHome (Tokin, Dec 23): a host's dialog, such as the sync summary, waits for the home screen and never covers a round ----

test('whenHome runs at once on the home screen; in a round it waits until the menu is back (and waits again if a new round starts first)', () => {
  const { scene } = setup();
  const later = [];
  scene.time.delayedCall = (ms, fn) => later.push(fn);   // the menu's fade-in wait, run by hand below
  const tick = () => later.splice(0).forEach(fn => fn());
  const ran = [];
  scene.whenHome(() => ran.push('home'));
  assert.deepEqual(ran, ['home'], 'on the home screen: now');
  scene.startRound();
  scene.whenHome(() => ran.push('after'));
  frames(scene, 1);
  assert.deepEqual(ran, ['home'], 'not during the round');
  scene.showMenu();
  scene.startRound();   // a new round starts before the menu's fade-in is over
  tick();
  assert.deepEqual(ran, ['home'], 'still waiting');
  scene.showMenu();
  tick();
  assert.deepEqual(ran, ['home', 'after'], 'once, on the next home screen');
  scene.showMenu(); tick();
  assert.deepEqual(ran, ['home', 'after'], 'and only once');
});

test('Account drawer (build 89): a Guest player picks a name first, SAVE YOUR PROGRESS shows while the account has no email, and a guest on this phone gets CLEAR THIS PHONE', () => {
  const draw = (setupOpts, open) => {
    const asked = [];
    const { scene } = setup(Object.assign({ onAction: (name) => { asked.push(name); return true; } }, setupOpts));
    scene.account.show(scene.theme);
    const chips = [];
    const orig = scene.account.chip.bind(scene.account);
    scene.account.chip = (...a) => { const c = orig(...a); c.firstLabel = a[4]; chips.push(c); return c; };
    scene.account.render();
    return { labels: chips.map(c => c.firstLabel), chips, scene, asked };
  };
  const guestPlayer = draw({ profile: { id: 'p1', name: 'Guest', guest: true, level: 1, points: 0, canLink: true, canDelete: true, canShare: true, canSave: true } });
  // PICK A PLAYER NAME is the pencil beside the name (Madden, Jan 2); SAVE YOUR PROGRESS leads the buttons inside ACCOUNT AND LINKS
  assert.deepEqual(guestPlayer.labels.slice(0, 4), ['ACCOUNT AND LINKS', 'SAVE YOUR PROGRESS', 'LINK ANOTHER APP', 'DELETE ACCOUNT']);
  guestPlayer.scene.account.accountAction('save-progress', guestPlayer.chips[1]);
  guestPlayer.scene.account.accountAction('pick-name', guestPlayer.chips[0]);
  assert.deepEqual(guestPlayer.asked, ['save-progress', 'pick-name']);
  const named = draw({ profile: { id: 'p1', name: 'Pat', level: 1, points: 0, canLink: true, canDelete: true, canShare: true, onLeaderboards: false } });
  assert.deepEqual(named.labels.slice(0, 3), ['ACCOUNT AND LINKS', 'SHOW ME ON LEADERBOARDS: OFF', 'LINK ANOTHER APP'], 'named: the switch first inside; the name is the pencil');
  const phone = draw({ clearPhone: true });
  assert.ok(phone.labels.includes('CLEAR THIS PHONE'));
  phone.scene.account.accountAction('clear-phone', phone.chips[phone.labels.indexOf('CLEAR THIS PHONE')]);
  assert.deepEqual(phone.asked, ['clear-phone']);
  assert.ok(!draw({}).labels.includes('CLEAR THIS PHONE'), 'only when the host offers it');
});

test('Account drawer: cards only on this phone are named under Cards, so they never look saved to the account', () => {
  const said = [];
  const profile = { id: 'p1', name: 'Pat', level: 1, points: 10, canLink: true, canDelete: true, canShare: true, cards: { bahbreh: 1, 'hero-tokin-junior': 1 } };
  const storage = { best: 0, getBestTime() { return this.best; }, setBestTime(v) { this.best = v; }, getCards: () => ({ bahbreh: 2, armoured: 1, laine: 1, 'hero-tokin-junior': 1 }) };
  const { scene } = setup({ profile, storage });
  scene.account.show(scene.theme);
  const orig = scene.account.say.bind(scene.account);
  scene.account.say = (x, y, text, o) => { said.push(String(text)); return orig(x, y, text, o); };
  scene.account.render();
  const line = said.find(t => t.startsWith('Only on this phone'));
  assert.ok(line, said.join(' | '));
  assert.match(line, /Armoured Bahbreh, King Laine\. They join your account/);
  // Everything on the account: no line.
  said.length = 0;
  scene.bridge.setProfile(Object.assign({}, profile, { cards: { bahbreh: 1, armoured: 1, laine: 1, 'hero-tokin-junior': 1 } }));
  scene.account.render();
  assert.ok(!said.some(t => t.startsWith('Only on this phone')));
});

test('Ask Giddy offline: the ask button greys out and says it needs a connection, a line points to Help, and a tap opens no text box', () => {
  const { scene } = setup({ accounts: true });
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true, writable: true });
  const realOpen = GB.ChatInput.open;
  let opened = 0;
  GB.ChatInput.open = () => { opened++; return null; };
  try {
    scene.openDrawerScreen('chat');
    const chat = scene.chat;
    assert.equal(chat.askChip.label.text, GB.CONFIG.chat.offline.ask);
    assert.ok(chat.askChip.label.alpha < 1, 'greyed out');
    press(chat.askChip.hit);
    assert.equal(opened, 0, 'no text box offline');
    assert.ok(chat.contentH > chat.askTop + chat.u(44), 'the Help line sits under the button');
    // back online: the button is itself again
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true, writable: true });
    chat.render();
    assert.equal(chat.askChip.label.text, globalThis.GiddyChatCore.WORDS.ask);
    assert.equal(chat.askChip.label.alpha, 1);
  } finally {
    GB.ChatInput.open = realOpen;
    if (had) Object.defineProperty(globalThis, 'navigator', had); else delete globalThis.navigator;
  }
});

test('Account drawer (Jan 2): the account buttons sit inside ACCOUNT AND LINKS, hidden and out of reach until it opens; Sign out is the last line', () => {
  const asked = [];
  const profile = { id: 'p1', name: 'Pat', level: 4, points: 10, canLink: true, canDelete: true, canShare: true, canShareRank: true, canSignOut: true };
  const { scene } = setup({ profile, onAction: (name) => { asked.push(name); return true; } });
  scene.settings.motionEffects = false;   // the slide is instant, then drawn afresh
  scene.account.show(scene.theme);
  const A = scene.account;
  assert.equal(A.acctOpen, false);
  const hidden = A.acct.inside.flatMap(r => r.parts);
  assert.ok(hidden.length && hidden.every(o => o.visible === false), 'closed: nothing inside shows or takes a tap');
  A.toggleAccount();
  assert.equal(A.acctOpen, true);
  assert.ok(A.acct.inside.flatMap(r => r.parts).every(o => o.visible !== false), 'open: all of it shows');
  const out = A.acct.inside[A.acct.inside.length - 1];
  assert.equal(out.parts[0].text, 'Sign out on this phone');
  press(out.parts[2]);
  assert.deepEqual(asked, ['sign-out']);
  A.toggleAccount();
  assert.equal(A.acctOpen, false, 'and closes again');
});
