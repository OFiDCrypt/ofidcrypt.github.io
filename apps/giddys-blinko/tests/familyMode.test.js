'use strict';
// The family version (Dec 30, Google Play's Families policy; Madden: "Build the preview", "Add both"): src/familyMode.js and what it
// changes, Giddy Drop (plinko/js/drop.js), Ask Giddy's REPORT (src/chat/chatCore.js), DELETE SOME DATA (src/dataChoices.js), and crash
// reports and usage counts (src/appReports.js). The website never turns the family version on.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const load = f => vm.runInThisContext(read(f), { filename: f });

globalThis.GBlinko = {};
load('src/config.js');
['src/familyMode.js', 'src/cardSwaps.js', 'src/chat/chatCore.js', 'src/dataChoices.js', 'src/appReports.js'].forEach(load);
const GB = globalThis.GBlinko;
const Drop = require('../plinko/js/drop.js');

// mobile/ is the same on redesign and play-testing (Dec 31), so the family build's checks run on both branches.

test('the website never turns the family version on; only the store apps\' build does, before the game starts', () => {
  assert.equal(GB.Family.on(), false);
  assert.doesNotMatch(read('index.html'), /<script src="[^"]*family-build\.js"/);
  assert.match(read('mobile/native/family-build.js'), /GB\.Family\.turnOn\(\)/);
  const b = read('mobile/build-www.js');
  assert.match(b, /family \? \['family-build\.js'\]/);
  assert.match(b, /BLINKO_FAMILY !== '0'/);
});

test('turnOn: Ask Giddy\'s family place, no Originals, and plain star coins', () => {
  const coin = GB.sharedImages.coinCadg;
  GB.Family.turnOn();
  try {
    assert.equal(GB.Family.on(), true);
    assert.equal(GB.CONFIG.chat.place, 'blinko-family');
    assert.ok(GB.CONFIG.card.walletKinds.length, 'Golden Giddy\'s slot stays: the themes name it (the game checks every slot)');
    assert.notEqual(GB.sharedImages.coinCadg, coin);
    for (const k of ['coinCadg', 'coinGiddy']) assert.ok(fs.existsSync(path.join(root, GB.sharedImages[k])), `${k} file is there`);
    assert.ok(GB.CONFIG.coin.kinds.every(k => /^(Gold|Silver) coin$/.test(k.name)), 'players read Gold coin and Silver coin');
  } finally { GB.Family._reset(); }
});

test('strip: no wallets, NFT cards or award wallet in the account, and only gifts of the game\'s own cards', () => {
  const me = { profile: { id: 'p1' }, wallets: [{ address: 'x' }], walletCards: ['golden-giddy'], realCards: [], awardWallet: 'y', awardCards: [{ card: 'golden-giddy' }],
    gifts: [{ id: 'g1', card: 'bahbreh' }, { id: 'g2', card: 'golden-giddy' }, { id: 'g3', card: 'laine', nft: true }] };
  assert.equal(GB.Family.strip(me), me, 'off: unchanged');
  GB.Family.turnOn();
  try {
    const s = GB.Family.strip(me);
    ['wallets', 'walletCards', 'realCards', 'awardWallet', 'awardCards'].forEach(f => assert.ok(!(f in s), f));
    assert.deepEqual(s.gifts.map(g => g.id), ['g1']);
    assert.ok(me.wallets, 'the original is not changed');
  } finally { GB.Family._reset(); }
});

test('card swaps: no player names and a safety line in the family version', () => {
  assert.equal(GB.CardSwaps.themOf({ name: 'Tiffany' }), 'Tiffany');
  GB.Family.turnOn();
  try {
    assert.equal(GB.CardSwaps.themOf({ name: 'Tiffany' }), 'the other player');
    assert.match(GB.CardSwaps.startWords('King Laine').body, /people you know in real life/);
    assert.doesNotMatch(read('src/offlineSwaps.js'), /name: who\.name/, 'the offline swap messages carry no name');
  } finally { GB.Family._reset(); }
});

test('nearby swaps: the Android app has no Bluetooth plug-in or permissions, so the QR codes and Wi-Fi link are the way', () => {
  const man = read('mobile/android/app/src/main/AndroidManifest.xml');
  assert.doesNotMatch(man, /BLUETOOTH|LOCATION/);
  assert.doesNotMatch(read('mobile/android/app/src/main/java/ca/giddys/blinko/MainActivity.java'), /registerPlugin\(CabinBle/);
});

test('Ask Giddy REPORT sends that answer and the question before it, and nothing else', async () => {
  const sent = [];
  const fetch = async (url, init) => { sent.push({ url, body: init.body && JSON.parse(init.body) }); return { ok: true, json: async () => ({ success: true }) }; };
  const talk = new globalThis.GiddyChatCore.Conversation({ url: 'https://api.giddys.ca/api/chat', place: 'blinko-family', fetch, storage: { getItem: () => 'sess12345', setItem() {} } });
  talk.said.push({ who: 'me', text: 'how do I win?' }, { who: 'giddy', text: 'Catch 30 balls!' });
  assert.equal(await talk.report(talk.said[1]), true);
  assert.equal(sent[0].url, 'https://api.giddys.ca/api/chat/report');
  assert.deepEqual(Object.keys(sent[0].body).sort(), ['answer', 'place', 'question', 'sessionId']);
  assert.equal(sent[0].body.question, 'how do I win?'); assert.equal(sent[0].body.answer, 'Catch 30 balls!');
  assert.equal(talk.said[1].reported, true);
  assert.equal(await talk.report(talk.said[1]), false, 'once only');
  assert.equal(await talk.report(talk.said[0]), false, 'never the player\'s own line');
});

test('Giddy Drop: a timing game, the same tap at the same moment always gives the same result, and nothing is won', () => {
  const play = (waitSteps) => { const s = Drop.fresh(); for (let i = 0; i < waitSteps; i++) Drop.step(s, 1 / 60); s.drop = { x: Drop.W / 2, y: Drop.BALL_Y, vy: 0 }; for (let i = 0; i < 200 && !s.result; i++) Drop.step(s, 1 / 60); return s.result; };
  for (let i = 0; i < 300; i += 37) assert.equal(play(i), play(i), 'same moment, same result');
  const results = new Set(Array.from({ length: 300 }, (_, i) => play(i)));
  assert.deepEqual([...results].sort(), ['caught', 'missed'], 'when the player taps decides it');
  // what a player reads: the page's text (no tags or comments) and the words the canvas draws (fillText) or the end panel sets (textContent)
  const html = read('plinko/drop.html').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ');
  const js = read('plinko/js/drop.js'), shown = [...js.matchAll(/(?:fillText\(|textContent = )([^;]+)/g)].map(m => m[1]).join(' ');
  assert.doesNotMatch(html + shown, /\b(prize|odds|win a|coins?|points|cards?)\b/i, 'no prizes, odds, coins, points or cards on the page');
  assert.match(shown, /nothing is won or lost/);
  assert.match(read('src/plinkoBonus.js'), /frame\.src = drop\s*\?\s*'plinko\/drop\.html'/);
});

test('DELETE SOME DATA: the choices, the email one only with an email sign-in, and one part sent at a time', async () => {
  const calls = [], shown = [];
  const ui = { pick: ({ items }) => ({ chosen: Promise.resolve(ui.next), items: (ui.items = items) }), confirm: async () => true, show: async s => shown.push(s) };
  const request = async (method, p, body) => { calls.push([method, p, body]); return { me: { profile: { id: 'p1' } } }; };
  let applied = 0;
  const dc = GB.DataChoices.create({ request, ui, apply: () => { applied++; }, profile: () => ({ emailSignedIn: false }) });
  ui.next = 'name';
  await dc.open();
  assert.ok(!ui.items.some(i => i.id === 'email'), 'no email sign-in: no email choice');
  assert.deepEqual(calls[0], ['POST', '/v1/me/data/remove', { part: 'name' }]);
  assert.equal(applied, 1);
  const withEmail = GB.DataChoices.create({ request, ui, profile: () => ({ emailSignedIn: true }) });
  ui.next = 'email'; await withEmail.open();
  assert.deepEqual(calls[1][2], { part: 'email' });
  ui.next = 'other'; await withEmail.open();
  assert.equal(calls.length, 2, 'SOMETHING ELSE only explains');
  assert.match(shown.at(-1).body, /hello@giddys\.ca/);
  const page = read('delete-account.html');
  assert.ok(page.includes('id="some-data"'));
  for (const words of ['name and leaderboard place', 'email sign-in', 'ideas and levels', 'crash reports', 'ask giddy chat']) assert.ok(page.toLowerCase().includes(words), `the delete page lists ${words}`);
});

test('MY EMAIL SIGN-IN (Jan 1): a fresh code first, the engine checks it, then the sign-in service deletes the email unless Trip Sheet uses it', async () => {
  const run = async ({ forget, engineError, proof = true }) => {
    const calls = [], shown = [], steps = [];
    const ui = { pick: () => ({ chosen: Promise.resolve('email') }), confirm: async () => true, show: async s => shown.push(s) };
    const request = async (method, p, body) => { calls.push(body); if (engineError) throw engineError; return {}; };
    const emailProof = async () => (proof ? { token: 'tok', forget: async () => { steps.push('forget'); if (forget instanceof Error) throw forget; return forget; }, done: () => steps.push('done') } : null);
    await GB.DataChoices.create({ request, ui, profile: () => ({ emailSignedIn: true }), emailProof }).open();
    return { calls, shown, steps };
  };
  let r = await run({ forget: { deleted: true } });
  assert.deepEqual(r.calls, [{ part: 'email', token: 'tok' }]);
  assert.deepEqual(r.steps, ['forget', 'done']);
  assert.match(r.shown[0].body, /deleted from our sign-in service too/);
  r = await run({ forget: { deleted: false, keptFor: ['trip-sheet'] } });
  assert.match(r.shown[0].body, /stays in our sign-in service because you use it for Trip Sheet/);
  r = await run({ forget: new Error('offline') });
  assert.match(r.shown[0].body, /hello@giddys\.ca/);
  r = await run({ engineError: Object.assign(new Error('x'), { status: 409, code: 'other_email' }) });
  assert.deepEqual(r.steps, ['done'], 'the wrong email: the sign-in service is left alone');
  assert.match(r.shown[0].body, /isn\u2019t the one on this account/);
  r = await run({ proof: false });
  assert.equal(r.calls.length, 0, 'no code, nothing removed');
});

test('the family version has no world builder crane (it would open the full website); the website keeps it', () => {
  const src = read('src/scenes/gameScene.js');
  const start = src.indexOf('builderLink() {'), body = src.slice(start, src.indexOf('\n    }\n', start) + 6);
  assert.match(body, /if \(GB\.Family && GB\.Family\.on\(\)\) return null;/);
  // the crane's button is made only when builderLink() answers (onBuilder: this.builderLink() ? ... : null)
  assert.match(src, /onBuilder: this\.builderLink\(\) \? \(\) => this\.openBuilder\(\) : null/);
  const link = new Function('GB', 'globalThis', `return (${body.replace('builderLink()', 'function ()')});`);
  const fakeGlobal = { open() {}, Capacitor: { isNativePlatform: () => true } };
  const G = { CONFIG: { builder: { enabled: true, appUrl: 'https://blinko.giddys.ca/builder/' } }, Family: { on: () => false } };
  assert.equal(link(G, fakeGlobal).call({}), 'https://blinko.giddys.ca/builder/', 'full app: the crane opens the website builder');
  G.Family.on = () => true;
  assert.equal(link(G, fakeGlobal).call({}), null, 'family: no crane');
});

test('crash reports and usage counts: the store apps only, the phone read from the web view, counts kept until sent', async () => {
  const calls = [];
  const api = { request: async (m, p, b, o) => { calls.push([m, p, b, o]); return {}; } };
  GB.AppReports.use(api, { client: 'web' });
  assert.equal(GB.AppReports.on(), false, 'the website sends nothing');
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A; wv) AppleWebKit/537.36' }, configurable: true });
  try {
    assert.deepEqual(GB.AppReports.phone(), { os: 'Android 14', device: 'Pixel 7' });
    GB.AppReports.use(api, { client: 'android', element: { addEventListener() {} } });
    GB.AppReports.count('round-played'); GB.AppReports.count('round-played'); GB.AppReports.count('Not An Event');
    await GB.AppReports.flush();
    const usage = calls.find(c => c[1] === '/v1/app/usage');
    assert.equal(usage[2].counts['round-played'], 2); assert.equal(usage[2].counts['app-opened'], 1);
    assert.ok(!('Not An Event' in usage[2].counts));
    assert.deepEqual(usage[3], { auth: false }, 'usage goes with no sign-in');
    GB.AppReports.crash(new Error('boom'), 'main.js:1'); GB.AppReports.crash(new Error('boom'), 'main.js:1');
    const crashes = calls.filter(c => c[1] === '/v1/app/crash');
    assert.equal(crashes.length, 1, 'each message once');
    assert.equal(crashes[0][2].device, 'Pixel 7'); assert.match(crashes[0][2].version, /^1\.0\.\d+$/);
  } finally {
    GB.AppReports._reset();
    if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator;
  }
});
