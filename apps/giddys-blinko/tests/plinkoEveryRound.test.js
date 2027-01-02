'use strict';
// Plinko after every round for testers, prizes that count, and the world builder button (Madden, Dec 29: "make Plinko full screen and apply
// it after every round for now for testing"; "Up to three cards could be collected if there's three drops"; "make sure the build preview
// button is there as well ... enable that for testers"). The engine decides and pays (points-engine src/plinko.js); the game asks and shows.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

function load(extra = {}) {
  const store = {};
  const ctx = vm.createContext({ URLSearchParams, location: { search: '' }, setTimeout: () => 0, Date, JSON, Promise,
    localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } }, ...extra });
  ctx.globalThis = ctx;
  ['src/config.js', 'src/gameFeatures.js', 'src/plinkoBonus.js'].forEach(f => vm.runInContext(read(f), ctx, { filename: f }));
  return ctx.GBlinko;
}
const fakeApi = ({ signedIn = true, on = [], everyone = {}, outbox = [] } = {}) => {
  const calls = [];
  return { calls, me: () => (signedIn ? { profile: { id: 'p_1' } } : null), state: () => ({ outbox }), flush: () => { outbox.length = 0; },
    request: async (method, p, body, o) => { calls.push([method, p, o && o.auth]);
      if (p === '/v1/me/features') return { on, tester: on.includes('plinko-every-round') };
      if (p === '/v1/features') return { features: everyone };
      if (/\/plinko$/.test(p)) return { counted: true, drops: [] };
      throw new Error('unexpected ' + p); } };
};

test('the switches: a signed-in player reads their own, a guest reads only what is on for everyone; unknown until read', async () => {
  const GB = load();
  assert.equal(GB.GameFeatures.on('builder'), null, 'never read: callers keep their default');
  const api = fakeApi({ on: ['plinko-bonus', 'builder', 'plinko-every-round'] });
  let changed = 0; GB.GameFeatures.onChange(() => changed++);
  GB.GameFeatures.use(api); await GB.GameFeatures.refresh();
  assert.equal(GB.GameFeatures.on('builder'), true); assert.equal(GB.GameFeatures.tester(), true); assert.equal(changed, 1);
  const guest = load(); guest.GameFeatures.use(fakeApi({ signedIn: false, everyone: { 'plinko-bonus': 'everyone', builder: 'testers' } }));
  await guest.GameFeatures.refresh();
  assert.equal(guest.GameFeatures.on('plinko-bonus'), true); assert.equal(guest.GameFeatures.on('builder'), false);
});

test('every counted round gets Plinko when the switch is on for the player; practice rounds and everyone else keep 1 in 39', async () => {
  const GB = load();
  GB.GameFeatures.use(fakeApi({ on: ['plinko-bonus', 'plinko-every-round'] })); await GB.GameFeatures.refresh();
  GB.PlinkoBonus.useEngine(fakeApi());
  let hits = 0;
  for (let s = 1; s <= 200; s++) if (GB.PlinkoBonus.roll(s, { roundId: 'rd_' + s })) hits++;
  assert.equal(hits, 200, 'every counted round');
  assert.equal(GB.PlinkoBonus.counts('rd_1'), true); assert.equal(GB.PlinkoBonus.counts(null), false, 'a practice round never counts');
  let practice = 0; for (let s = 1; s <= 3900; s++) if (GB.PlinkoBonus.roll(s * 2654435761 >>> 0)) practice++;
  assert.ok(practice > 50 && practice < 160, `practice rounds keep the 1 in 39 bonus (${practice} of 3900)`);

  const other = load();
  other.GameFeatures.use(fakeApi({ on: ['plinko-bonus'] })); await other.GameFeatures.refresh(); other.PlinkoBonus.useEngine(fakeApi());
  let n = 0; for (let s = 1; s <= 3900; s++) if (other.PlinkoBonus.roll(s * 2654435761 >>> 0, { roundId: 'rd_' + s })) n++;
  assert.ok(n > 50 && n < 160, `not a tester: 1 in 39 as before (${n} of 3900)`);
  assert.equal(other.PlinkoBonus.counts('rd_1'), false);

  const off = load();
  off.GameFeatures.use(fakeApi({ on: [] })); await off.GameFeatures.refresh();
  for (let s = 1; s <= 500; s++) assert.equal(off.PlinkoBonus.roll(s, { roundId: 'x' }), false, 'plinko-bonus switched off for them: none');
});

test('the counted round asks the engine once, after the round itself has been sent', async () => {
  const GB = load({ setTimeout: (f) => { f(); return 0; } });
  const outbox = [{ roundId: 'rd_9' }], api = fakeApi({ outbox });
  GB.PlinkoBonus.useEngine(api);
  const plan = await GB.PlinkoBonus.prizesFor('rd_9');
  assert.deepEqual(api.calls.map(c => c[1]), ['/v1/rounds/rd_9/plinko']);
  assert.equal(plan.counted, true);
});

test('wiring: full screen board, the engine\'s cups and prizes, card reveals, the results panel, pause while a reveal plays', () => {
  const app = read('plinko/js/app.js'), css = read('plinko/plinko.css'), mod = read('src/plinkoBonus.js'), html = read('index.html'), main = read('src/main.js');
  assert.ok(html.indexOf('src/gameFeatures.js') < html.indexOf('src/plinkoBonus.js') && html.indexOf('src/plinkoBonus.js') < html.indexOf('src/main.js'));
  assert.match(main, /GameFeatures\.use\(engine\.api\)/); assert.match(main, /PlinkoBonus\.useEngine\(engine\.api\)/);
  assert.match(app, /const cup = plan \? plan\.drops\[n\]\.cup : (winTest \? winCup\(round\.cupRand\(\)\) : )?T\.pickCup/, 'counted: each ball goes to the engine\'s cup (the win test, 145, only when not counted)');
  assert.match(app, /if \(drop\.card\) up\(\{ card: \{ id: drop\.card\.id, copy: drop\.card\.copy \}/, 'a card won goes up for its reveal');
  assert.match(app, /if \(!paused\) for \(let i = 0; i < 3; i\+\+\) sim\.step\(\)/, 'the board holds still under a reveal');
  assert.match(app, /<h3>COINS<\/h3>/); assert.match(app, /<h3>POINTS<\/h3>/); assert.match(app, /<h3 class="pk-s-cardshead"><img class="pk-s-logo" src="\$\{ART\.cardsLogo\}" alt="Cards">/, 'the cards won: the holo Cards word heading'); assert.match(app, /pk-s-total/); assert.match(app, /cardsLogo: '\.\.\/assets\/cards\/book\/cards-word\.webp'/); assert.ok(require('fs').existsSync(require('path').join(__dirname, '..', 'assets/cards/book/cards-word.webp')));
  assert.match(css, /\.pk-bonus \.pk-canvas-wrap \{ position: fixed; inset: 0;/, 'the board fills the screen');
  assert.match(mod, /later: false/, 'the reveal has one button: the card is already in the collection');
  assert.match(mod, /root\.classList\.add\('gb-under'\)/, 'the reveal plays over the board');
  assert.match(read('src/giftReveal.js'), /if \(o\.later === false\) later\.style\.display = 'none';/);
});

test('the world builder button: a fifth circle under the trophy, same size and step, lit by the builder switch, web only', () => {
  const bar = read('src/view/menuTopBar.js'), scene = read('src/scenes/gameScene.js'), ui = read('src/view/ui.js');
  assert.match(bar, /this\.builder = onBuilder\s*\?\s*new GB\.IconButton\(scene, \{ x, y: y \+ step \* 4, icon: 'ui\/icon-crane', onClick: onBuilder, onRelease: true \}\)\s*:\s*null;/, 'the crane opens on release (iPhone, Dec 30)');
  assert.match(bar, /o\.setAlpha\(on \? 1 : 0\.42\)/);
  assert.match(ui, /generateTexture\('ui\/icon-crane', 96, 96\)/);
  assert.match(scene, /onBuilder: this\.builderLink\(\) \? \(\) => this\.openBuilder\(\) : null/);
  assert.match(scene, /GB\.GameFeatures\.on\('builder'\)\) \{ globalThis\.open\(this\.builderLink\(\), '_blank', 'noopener'\)/);
});
