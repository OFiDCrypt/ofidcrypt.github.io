'use strict';
// The family version's parent check and PARENT SETTINGS (src/parentControls.js; Google Play's Families policy, team 2's check of build 166;
// Tokin, Jan 2 2027, "Build with those picks": the PIN on the phone only, scrambled; forgot PIN = clear Blinko's storage; Ask Giddy starts
// off, leaderboards and card swaps on). The website (family version off) is unchanged.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
globalThis.GBlinko = {};
['src/config.js', 'src/core/math.js', 'src/core/color.js', 'src/core/tokens.js', 'src/familyMode.js', 'src/parentControls.js', 'src/engineHost.js']
  .forEach(f => vm.runInThisContext(read(f), { filename: f }));
const GB = globalThis.GBlinko;
const P = GB.Parent;
const ALT = '\u0000alt';

/** A phone's storage and a dialog stand-in that answers prompts from a list and records every window. */
function phone(answers) {
  const raw = {};
  const storage = { getItem: k => (k in raw ? raw[k] : null), setItem: (k, v) => { raw[k] = String(v); } };
  const shown = [], picks = [];
  const ui = {
    prompt: async s => { shown.push(s); return answers.length ? answers.shift() : null; },
    show: async s => { shown.push(s); return true; },
    confirm: async s => { shown.push(s); return false; },
    pick: s => { shown.push(s); return { chosen: Promise.resolve(picks.length ? picks.shift() : null) }; },
  };
  return { raw, storage, ui, shown, picks, answers };
}

function family(p) {
  GB.Family._reset(); P._reset();
  GB.Family.turnOn();
  P.use({ storage: p.storage, ui: p.ui, alt: ALT });
}

const thisYear = new Date().getFullYear();

test('the website never uses it: every feature allowed, the check passes, no Settings row', async () => {
  GB.Family._reset(); P._reset();
  assert.equal(P.on(), false);
  ['leaderboards', 'card-swaps', 'ask-giddy'].forEach(f => assert.equal(P.allows(f), true, f));
  assert.equal(await P.check(), true);
  assert.deepEqual(P.rows(), []);
  assert.match(read('index.html'), /<script src="src\/parentControls\.js"><\/script>/);
});

test('family version: Ask Giddy starts off, leaderboards and card swaps start on; PARENT SETTINGS sits in Settings', () => {
  const p = phone([]);
  family(p);
  assert.equal(P.allows('ask-giddy'), false);
  assert.equal(P.allows('leaderboards'), true);
  assert.equal(P.allows('card-swaps'), true);
  assert.deepEqual(P.rows().map(r => [r.key, r.action, r.button]), [['parentSettings', 'parent-settings', 'OPEN']]);
});

test('first check: an empty birth-year box, no age named; an adult sets a 4-digit PIN typed twice, kept only as a salted hash', async () => {
  const p = phone([String(thisYear - 40), '2468', '2468']);
  family(p);
  assert.equal(await P.check(), true);
  const first = p.shown[0];
  assert.equal(first.title, 'Ask a parent or guardian');
  assert.equal(first.value, undefined, 'no year filled in');
  assert.doesNotMatch(first.body, /\b1[38]\b|older|age/i, 'no required age is named');
  assert.equal(p.shown[1].secret, true, 'the PIN is typed as dots');
  const saved = JSON.parse(p.raw['giddys-blinko.parent.v1']);
  assert.match(saved.hash, /^[0-9a-f]{64}$/);
  assert.match(saved.salt, /^[0-9a-f]{32}$/);
  assert.ok(!JSON.stringify(saved).includes('2468'), 'the PIN itself is never kept');
  // next time: the PIN only
  p.answers.push('2468');
  p.shown.length = 0;
  assert.equal(await P.check(), true);
  assert.deepEqual(p.shown.map(s => s.title), ['Parent PIN']);
});

test('a younger year: "A parent or guardian needs to do this step." and no other year for 24 hours', async () => {
  const p = phone([String(thisYear - 9)]);
  family(p);
  assert.equal(await P.check(), false);
  assert.equal(p.shown.pop().body, 'A parent or guardian needs to do this step.');
  p.answers.push(String(thisYear - 40));
  p.shown.length = 0;
  assert.equal(await P.check(), false);
  assert.deepEqual(p.shown.map(s => s.title), ['Ask a parent or guardian'], 'no year box, only the message');
  assert.equal(p.answers.length, 1, 'the adult year was never asked for');
  const saved = JSON.parse(p.raw['giddys-blinko.parent.v1']);
  assert.ok(saved.youngUntil - Date.now() > 23.9 * 3600e3 && saved.youngUntil - Date.now() <= 24 * 3600e3);
});

test('PINs that differ save nothing; 5 wrong PINs mean a 15-minute wait; FORGOT THE PIN? says how to reset', async () => {
  const p = phone([String(thisYear - 40), '1111', '2222']);
  family(p);
  assert.equal(await P.check(), false);
  assert.equal(p.shown.pop().title, 'The PINs didn\u2019t match');
  assert.equal(JSON.parse(p.raw['giddys-blinko.parent.v1'] || '{}').hash, undefined);
  p.answers.push(String(thisYear - 40), '1357', '1357');
  assert.equal(await P.check(), true);
  for (let i = 0; i < 5; i++) { p.answers.push('0000'); assert.equal(await P.check(), false); }
  assert.match(p.shown.pop().body, /15-minute wait|Wait 15 minutes/);
  p.answers.push('1357');
  p.shown.length = 0;
  assert.equal(await P.check(), false, 'even the right PIN waits');
  assert.equal(p.shown[0].title, 'Wait a little');
  p.answers.length = 0;
  const saved = JSON.parse(p.raw['giddys-blinko.parent.v1']);
  saved.lockUntil = Date.now() - 1; p.raw['giddys-blinko.parent.v1'] = JSON.stringify(saved);
  P.use({ storage: p.storage });
  p.answers.push(ALT);
  p.shown.length = 0;
  assert.equal(await P.check(), false);
  assert.match(p.shown.pop().body, /Clear Giddy\u2019s Blinko\u2019s storage in the phone\u2019s Settings/);
});

test('PARENT SETTINGS: through the check, each tap turns one switch, kept on the phone; onChange hears it', async () => {
  const p = phone([String(thisYear - 40), '4321', '4321']);
  const heard = [];
  family(p);
  P.use({ onChange: (f, on) => heard.push([f, on]) });
  p.picks.push('ask-giddy', 'card-swaps');
  assert.equal(await P.settings(), true);
  assert.equal(P.allows('ask-giddy'), true);
  assert.equal(P.allows('card-swaps'), false);
  assert.deepEqual(heard, [['ask-giddy', true], ['card-swaps', false]]);
  const list = p.shown.filter(s => s.items).pop();
  assert.deepEqual(list.items.map(i => i.label), ['LEADERBOARDS: ON', 'CARD SWAPS: OFF', 'ASK GIDDY: ON']);
  assert.deepEqual(JSON.parse(p.raw['giddys-blinko.parent.v1']).switches, { 'ask-giddy': true, 'card-swaps': false });
});

test('each switch reaches its buttons: swaps, Ask Giddy, the leaderboard switch and SHARE, with "A parent has turned this off."', () => {
  assert.match(read('src/view/cardViewer.js'), /GB\.Parent\.allows\('card-swaps'\)/);
  assert.match(read('src/scenes/gameScene.js'), /GB\.Parent && !GB\.Parent\.allows\('ask-giddy'\)\) return null/);
  assert.match(read('src/view/helpScreen.js'), /Ask Giddy: \$\{GB\.Parent\.WORDS\.off\}/);
  assert.match(read('src/view/accountScreen.js'), /Leaderboards: \$\{GB\.Parent\.WORDS\.off\}/);
  const host = read('src/engineHost.js');
  assert.match(host, /profile\.canShareRank = parentAllows\('leaderboards'\)/);
  assert.match(host, /name === 'card-swap'\) \{ if \(swaps && parentAllows\('card-swaps'\)\)/);
  assert.match(host, /feature === 'leaderboards' && !on && me && me\.profile && me\.profile\.onLeaderboards === true\) saveBoardChoice\(\{ onLeaderboards: false \}/);
  assert.equal(P.WORDS.off, 'A parent has turned this off.');
});

test('email sign-in in the family version: the parent check first; a child\u2019s year never reaches the email box', async () => {
  const fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });
  const p = phone([String(thisYear - 8)]);
  GB.Family._reset(); P._reset(); GB.Family.turnOn();
  const host = GB.EngineHost.create({ fetch, storage: p.storage, ui: p.ui, accountsUrl: 'https://accounts.example', setTimeout: () => {} });
  host.options.onAction('sign-in', { provider: 'email' });
  for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
  assert.equal(p.shown[0].title, 'Ask a parent or guardian');
  assert.match(p.shown[0].body, /A parent or guardian signs in with their own email\./);
  assert.ok(!p.shown.some(s => s.title === 'Sign in with email'), 'no email box without an adult');
  // an adult: the email box comes next
  p.shown.length = 0;
  const q = phone([String(thisYear - 40), '9753', '9753', null]);
  P._reset();
  const host2 = GB.EngineHost.create({ fetch, storage: q.storage, ui: q.ui, accountsUrl: 'https://accounts.example', setTimeout: () => {} });
  host2.options.onAction('save-progress');
  for (let i = 0; i < 100 && !q.shown.some(s => s.title === 'Sign in with email'); i++) await new Promise(r => setTimeout(r, 20));   // the PIN's hash takes a moment
  assert.deepEqual(q.shown.map(s => s.title).slice(0, 4), ['Ask a parent or guardian', 'Set a parent PIN', 'Type the PIN again', 'Sign in with email']);
  GB.Family._reset(); P._reset();
});
