'use strict';
// Card gifts (src/cardGifts.js, Dec 25): a gift the points engine says is waiting opens over the home screen with its card and message;
// COLLECT asks the engine to add it, LATER leaves it for the next start. No network, no Phaser: a fake request and fake dialogs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
['src/config.js', 'src/core/math.js', 'src/core/color.js', 'src/core/tokens.js', 'src/view/sound.js', 'src/view/cardPeel.js', 'src/giftRevealSound.js', 'src/giftReveal.js', 'src/cardGifts.js', 'src/engineHost.js'].forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;
GB.CONFIG.gifts = { reveal: false };   // the plain window here; the reveal's own tests switch it on
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };

const GIFT = { id: 'g1', card: 'hero-giddy', name: 'Giddy', message: 'Merry Christmas!\nLove, Giddy', award: false, image: 'https://media.giddys.ca/giddys/collectibles/heroes/giddy.webp' };
function setup({ answers = [], reply } = {}) {
  const calls = [], shown = [], applied = [];
  const ui = {
    gift: async s => { shown.push(Object.assign({ kind: 'gift' }, s)); return answers.length ? answers.shift() : true; },
    confirm: async s => { shown.push(Object.assign({ kind: 'confirm' }, s)); return answers.length ? answers.shift() : true; },
    show: async s => { shown.push(Object.assign({ kind: 'show' }, s)); return true; },
  };
  const request = async (method, p, body) => { calls.push([method, p, body]); if (reply) return reply(p); return { collected: { card: 'hero-giddy', name: 'Giddy' }, me: { profile: { id: 'pl1' } } }; };
  const gifts = GB.CardGifts.create({ request, ui, whenHome: fn => fn(), apply: m => applied.push(m) });
  return { gifts, calls, shown, applied };
}

test('a waiting gift opens with the card from the game\'s own files and the message; COLLECT adds it and shows the account again', async () => {
  const t = setup();
  assert.equal(t.gifts.take({ gifts: [GIFT] }), 1);
  await settle();
  const w = t.shown[0];
  assert.equal(w.kind, 'gift'); assert.equal(w.title, 'A GIFT FOR YOU'); assert.equal(w.lead, 'From Giddy\u2019s');
  assert.equal(w.imageUrl, 'assets/cards/heroes/giddy.webp', 'the local picture, which works offline and in the store apps');
  assert.equal(w.name, 'Giddy'); assert.equal(w.body, 'Merry Christmas!\nLove, Giddy'); assert.equal(w.ok, 'COLLECT'); assert.equal(w.cancel, 'LATER');
  assert.deepEqual(t.calls, [['POST', '/v1/me/gifts/g1/collect', {}]]);
  assert.equal(t.applied.length, 1, 'the account as the engine has it now');
  assert.deepEqual(t.shown[1], { kind: 'show', title: 'In your collection', body: 'Giddy is in your Collection now.' });
});

test('the Golden Giddy uses its Originals picture, and a test copy says it is on its way to the award wallet', async () => {
  const t = setup({ reply: () => ({ collected: { card: 'golden-giddy', name: 'Golden Giddy', award: 'a1', edition: 3, of: 10 }, me: { profile: {} } }) });
  t.gifts.take({ gifts: [{ id: 'g2', card: 'golden-giddy', name: 'Golden Giddy', message: 'For you', award: true }] });
  await settle();
  assert.equal(t.shown[0].imageUrl, 'assets/cards/originals/golden-giddy.webp');
  assert.match(t.shown[1].body, /Golden Giddy No\. 3 of 10 is on its way to your award wallet/);
});

test('LATER leaves it waiting: nothing is sent, and it does not open again until the next start', async () => {
  const t = setup({ answers: [false] });
  t.gifts.take({ gifts: [GIFT] }); await settle();
  assert.equal(t.calls.length, 0);
  assert.equal(t.gifts.take({ gifts: [GIFT] }), 0, 'the next account refresh does not ask again');
  const fresh = setup();   // a new start of Blinko
  assert.equal(fresh.gifts.take({ gifts: [GIFT] }), 1);
});

test('two gifts open one after the other, never on top of each other', async () => {
  let open = 0, most = 0;
  const shown = [];
  const ui = { gift: async s => { open++; most = Math.max(most, open); shown.push(s.name); await new Promise(r => setTimeout(r, 5)); open--; return true; }, show: async () => true, confirm: async () => true };
  const gifts = GB.CardGifts.create({ request: async () => ({ collected: {} }), ui, whenHome: fn => fn(), apply: () => {} });
  gifts.take({ gifts: [GIFT, Object.assign({}, GIFT, { id: 'g3', card: 'laine', name: 'King Laine' })] });
  await new Promise(r => setTimeout(r, 60));
  assert.deepEqual(shown, ['Giddy', 'King Laine']); assert.equal(most, 1);
});

test('no connection, a gift taken back, or one not ready: a plain line, and the collection is untouched', async () => {
  for (const [err, title] of [[{ status: 0 }, 'Not collected yet'], [{ status: 409, code: 'gift_cancelled' }, 'Gift not available'], [{ status: 409, code: 'gift_not_ready' }, 'Not ready yet']]) {
    const t = setup({ reply: () => { throw Object.assign(new Error('x'), err); } });
    t.gifts.take({ gifts: [GIFT] }); await settle();
    assert.equal(t.shown[1].title, title); assert.equal(t.applied.length, 0);
  }
});

test('a host without the gift window still asks with a plain dialog; an account with no gifts opens nothing', async () => {
  const calls = [], asked = [];
  const ui = { confirm: async s => { asked.push(s); return true; }, show: async () => true };
  const gifts = GB.CardGifts.create({ request: async (m, p) => { calls.push(p); return {}; }, ui, whenHome: fn => fn(), apply: () => {} });
  assert.equal(gifts.take({ profile: {} }), 0);
  gifts.take({ gifts: [GIFT] }); await settle();
  assert.equal(asked[0].title, 'A GIFT FOR YOU: GIDDY'); assert.equal(asked[0].ok, 'COLLECT');
  assert.deepEqual(calls, ['/v1/me/gifts/g1/collect']);
});

test('index.html loads the gift window before the engine host', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.indexOf('src/cardGifts.js') > 0 && html.indexOf('src/cardGifts.js') < html.indexOf('src/engineHost.js'));
});

test('in the game: the engine host opens a waiting gift once the account arrives, and collecting it reads the account again', async () => {
  GB.CONFIG.engine.accountsUrl = '';   // no email sign-in offer in this test
  const calls = [];
  let waiting = [GIFT];
  const me = () => ({ profile: { id: 'pl1', name: 'discocar', level: 1, points: 0, onLeaderboards: false }, apps: [{ app: 'blinko' }], games: { blinko: { cards: {} } }, ...(waiting.length ? { gifts: waiting } : {}) });
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const fetch = async (url, init) => {
    const route = `${init.method} ${new URL(url).pathname}`; calls.push(route);
    if (route === 'POST /v1/auth/player-key') return reply(200, { accessToken: 'a', refreshToken: 'r', expiresIn: 900, me: me() });
    if (route === 'POST /v1/me/gifts/g1/collect') { waiting = []; return reply(200, { collected: { card: 'hero-giddy', name: 'Giddy' }, me: me() }); }
    if (route === 'GET /v1/me') return reply(200, me());
    if (route === 'POST /v1/rounds') return reply(200, { tickets: [] });
    return reply(200, {});
  };
  const store = { m: { 'giddys-blinko.engine.v1': JSON.stringify({ playerKey: 'k1' }) }, getItem(k) { return k in this.m ? this.m[k] : null; }, setItem(k, v) { this.m[k] = String(v); } };
  const shown = [];
  const ui = { gift: async s => { shown.push(['gift', s.name]); return true; }, confirm: async s => { shown.push(['confirm', s.title]); return false; }, show: async s => { shown.push(['show', s.title]); return true; } };
  const homes = [];
  const game = { setProfile() {}, setUnlocked() {}, setCharacterPrices() {}, setThemes() {}, whenHome: fn => { homes.push(fn); } };
  const host = GB.EngineHost.create({ url: 'https://engine.example', fetch, storage: store, ui, setTimeout: () => 0 });
  host.attach(game);
  await settle();
  assert.ok(homes.length >= 1, 'it waits for the home screen');
  homes.splice(0).forEach(fn => fn()); await settle();
  assert.deepEqual(shown.filter(x => x[0] !== 'confirm'), [['gift', 'Giddy'], ['show', 'In your collection']]);
  assert.ok(calls.includes('POST /v1/me/gifts/g1/collect'));
  await host.api.refreshMe(); homes.splice(0).forEach(fn => fn()); await settle();
  assert.equal(shown.filter(x => x[0] === 'gift').length, 1, 'once only');
});

test('the reveal\'s timeline runs in order, and with no page to draw on it hands back to the plain window', async () => {
  const P = GB.GiftReveal.PLAN, order = ['spotLeft', 'spotRight', 'panDown', 'flicker', 'turn', 'panLogo', 'panBottom', 'panPicture', 'zoomOut', 'end'];
  order.slice(1).forEach((k, i) => assert.ok(P[k].at >= P[order[i]].at + P[order[i]].ms * 0.3, `${k} after ${order[i]}`));
  assert.ok(P.end.at <= 8000, 'the whole build-up stays within 8 seconds');
  for (const k of ['panLogo', 'panPicture']) assert.ok(P[k].ms >= 800, `${k} is a slow glide (half speed, Dec 26)`);
  assert.ok(GB.GiftReveal.CALM.end.at <= 1000, 'the calm version is short');
  assert.equal(await GB.GiftReveal.show({ name: 'Giddy' }), null);
  assert.equal(GB.GiftReveal.GLOW.original, '#f5c242');
});

test('with the reveal on, a gift plays it with the right back, rarity colour and NEW CARD! only for a card not owned yet', async () => {
  const seen = [];
  const real = GB.GiftReveal.show;
  GB.CONFIG.gifts = { reveal: true }; globalThis.document = {};
  GB.GiftReveal.show = async o => { seen.push(o); return true; };
  try {
    const ui = { show: async () => true, confirm: async () => true };
    const gifts = GB.CardGifts.create({ request: async () => ({ collected: {} }), ui, whenHome: fn => fn(), apply: () => {} });
    gifts.take({ games: { blinko: { cards: { 'hero-giddy': 2 } } }, gifts: [GIFT, { id: 'g9', card: 'golden-giddy', name: 'Golden Giddy', message: 'For you' }] });
    await settle();
    assert.deepEqual(seen.map(o => [o.name, o.rarity, o.isNew, o.back]), [['Giddy', 'rare', false, 'assets/cards/back.webp'], ['Golden Giddy', 'original', true, 'assets/cards/originals/originals-back.webp']]);
    assert.equal(seen[0].message, GIFT.message); assert.equal(seen[0].ok, 'COLLECT'); assert.equal(seen[1].holoY, 888);
  } finally { GB.GiftReveal.show = real; GB.CONFIG.gifts = { reveal: false }; delete globalThis.document; }
});

test('reveal sounds: every effect is a sound Blinko already has, in timeline order, and the voice lands "positive!" on the zoom out', () => {
  const P = GB.GiftReveal.PLAN, S = GB.GiftRevealSound;
  const list = S.cues(P, { rarity: 'original', isNew: true });
  const calls = [];
  const fake = new Proxy({}, { get: (_, k) => (...a) => calls.push([k, ...a]) });
  list.forEach(c => c.play(fake));
  const proto = GB.Sound.prototype;
  for (const [name] of calls) assert.equal(typeof proto[name], 'function', `${name} is a Blinko sound`);
  assert.deepEqual(list.map(c => c.at), list.map(c => c.at).slice().sort((a, b) => a - b), 'in time order');
  assert.deepEqual(calls.at(-1), ['cardFlare', 'rare', true], 'the fanfare, with applause for a new card');
  assert.equal(S.voiceAt(P) + S.VOICE.word, P.zoomOut.at);
  assert.equal(S.cues(P, { reduced: true }).length, 1, 'the calm version only has the fanfare');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.indexOf('src/giftRevealSound.js') < html.indexOf('src/giftReveal.js'));
  const voice = (fs.readFileSync(path.join(root, 'src/config.js'), 'utf8').match(/voice: '([^']+)'/) || [])[1];   // the tests turn CONFIG.gifts off, so read the file
  assert.ok(voice && fs.existsSync(path.join(root, voice)), 'the voice clip in config.js is in the app');
});

test('reveal peel hint: the live peel\'s own shape (view/cardPeel.js), the same number of points at every step, nothing printed shows at rest', () => {
  const R = GB.GiftReveal, n = s => s.flap.split(',').length;
  const rest = R.peelShapes(0), lifted = R.peelShapes(R.PEEL_HINT.lift);
  assert.equal(n(rest), n(lifted), 'one shape blends into the next');
  assert.match(rest.under, / 100\.00% /, 'the printed panel is hidden at rest');
  assert.ok(R.PEEL_HINT.lift < GB.CardPeel.GEOMETRY.FOLD, 'only a short lift, never peeled');
  const look = GB.CardGifts.revealLook({ card: 'golden-giddy' });
  assert.equal(look.peel, true); assert.ok(/golden-giddy-under/.test(look.under));
});

test('a collected award copy: the collection is refreshed once the award wallet has sent it, so the count shows it without a restart', async () => {
  const calls = [], applied = [];
  let landed = false;
  const request = async (method, p) => {
    calls.push(`${method} ${p}`);
    if (p.endsWith('/collect')) return { collected: { card: 'golden-giddy', name: 'Golden Giddy', award: 'a7', edition: 4, of: 10 }, me: { awardCards: [] } };
    const m = { awardCards: landed ? [{ id: 'a7', card: 'golden-giddy', edition: 4, of: 10 }] : [] };
    landed = true;   // not there at the first look, there at the second
    return { me: m };
  };
  const ui = { gift: async () => true, show: async () => true, confirm: async () => true };
  const gifts = GB.CardGifts.create({ request, ui, whenHome: fn => fn(), apply: m => applied.push(m), arrivalWaits: [5, 5, 5] });
  gifts.take({ gifts: [{ id: 'g7', card: 'golden-giddy', name: 'Golden Giddy', award: true }] });
  await new Promise(r => setTimeout(r, 60));
  assert.deepEqual(calls, ['POST /v1/me/gifts/g7/collect', 'GET /v1/me', 'GET /v1/me'], 'asked again until it landed, then stopped');
  assert.equal(applied.at(-1).awardCards[0].id, 'a7', 'the landed copy is applied to the collection');
});
