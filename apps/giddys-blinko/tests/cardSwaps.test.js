'use strict';
// Card swaps, step 1 (src/cardSwaps.js, Dec 29): SWAP under a card offers it with a code or answers another player's code, shows both cards,
// and sends this phone's yes with the hash of the terms it showed. The points engine (its src/cardSwaps.js) decides; nothing moves on the phone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
globalThis.GBlinko = {};
vm.runInThisContext(fs.readFileSync(path.join(root, 'src/cardSwaps.js'), 'utf8'), { filename: 'src/cardSwaps.js' });
const GB = globalThis.GBlinko;
const ALT = '\u0000alt';

const sideOf = (name, card, copy) => ({ name, gives: { card, copy, name: card === 'laine' ? 'King Laine' : 'Bahbreh', image: null } });
/** A pretend engine for one swap: the other phone joins after `joinAfter` looks, and says yes after `yesAfter` more. */
function fakeEngine({ joinAfter = 1, yesAfter = 1, copies = [{ card: 'laine', copy: 4 }, { card: 'laine', copy: 9 }] } = {}) {
  const calls = []; let looks = 0, status = 'open', mine = false, theirs = false;
  const swap = () => ({ id: 'sw_1', status, code: status === 'open' ? 'ABC234' : undefined, you: Object.assign(sideOf('Madden', 'laine', 9), { confirmed: mine }),
    them: status === 'open' ? null : Object.assign(sideOf('Tiffany', 'bahbreh', 2), { confirmed: theirs }), termsHash: status === 'open' ? undefined : 'f'.repeat(64) });
  const request = async (method, p, body) => {
    calls.push([method, p, body]);
    if (p.startsWith('/v1/me/cards/copies')) return { copies };
    if (p === '/v1/swaps') { status = 'open'; return { swap: swap() }; }
    if (p === '/v1/swaps/join') { status = 'ready'; return { swap: swap() }; }
    if (p === '/v1/swaps/sw_1') { looks++; if (status === 'open' && looks >= joinAfter) status = 'ready'; if (mine && looks >= joinAfter + yesAfter) { theirs = true; status = 'done'; } return { swap: swap() }; }
    if (p === '/v1/swaps/sw_1/confirm') { mine = true; return { swap: swap() }; }
    if (p === '/v1/swaps/sw_1/cancel') { status = 'cancelled'; return { swap: swap() }; }
    throw new Error('unexpected ' + p);
  };
  return { request, calls };
}
function fakeUi(answers) {
  const seen = [];
  const ui = {
    confirm: async s => { seen.push(['confirm', s]); return answers.confirm; },
    prompt: async s => { seen.push(['prompt', s]); return answers.prompt; },
    swap: async s => { seen.push(['swap', s]); return answers.swap; },
    show: async s => { seen.push(['show', s]); return true; },
    waiting: s => { seen.push(['waiting', s]); let res; const closed = new Promise(r => { res = r; }); if (answers.cancelWait) res(true); return { closed, close: () => res(false) }; },
  };
  return { ui, seen };
}
const features = on => ({ on: id => (id === 'card-swaps' ? on : false) });
const quick = () => Promise.resolve();

test('offer: the newest copy is given, the code waits, both cards show, the yes names the terms, the account reloads', async () => {
  const eng = fakeEngine(), { ui, seen } = fakeUi({ confirm: true, swap: true });
  let reloaded = 0;
  const s = GB.CardSwaps.create({ request: eng.request, ui, refreshMe: async () => { reloaded++; }, features: features(true), altPicked: ALT, wait: quick });
  await s.start({ card: 'laine', name: 'King Laine' });
  assert.deepEqual(eng.calls.find(c => c[1] === '/v1/swaps')[2], { give: { card: 'laine', copy: 9 } }, 'copy 9, so the lower number stays');
  const wait = seen.find(x => x[0] === 'waiting')[1];
  assert.equal(wait.big, 'ABC234'); assert.equal(wait.cancel, 'CANCEL SWAP');
  const rev = seen.find(x => x[0] === 'swap')[1];
  assert.equal(rev.give.name, 'King Laine'); assert.equal(rev.get.name, 'Bahbreh');
  assert.equal(rev.give.copy, 'Copy No. 9, under the sticker'); assert.equal(rev.get.copy, 'Copy No. 2, under the sticker');
  assert.deepEqual(eng.calls.find(c => c[1] === '/v1/swaps/sw_1/confirm')[2], { terms: 'f'.repeat(64) });
  assert.equal(reloaded, 1);
  const last = seen[seen.length - 1][1];
  assert.equal(last.title, 'Swapped'); assert.match(last.body, /Bahbreh from Tiffany/);
});

test('answer with a code: the code and this card go to the engine, then the same review', async () => {
  const eng = fakeEngine(), { ui, seen } = fakeUi({ confirm: ALT, prompt: ' abc234 ', swap: true });
  const s = GB.CardSwaps.create({ request: eng.request, ui, refreshMe: async () => {}, features: features(true), altPicked: ALT, wait: quick });
  await s.start({ card: 'laine', name: 'King Laine' });
  assert.deepEqual(eng.calls.find(c => c[1] === '/v1/swaps/join')[2], { code: 'abc234', give: { card: 'laine', copy: 9 } });
  assert.ok(seen.some(x => x[0] === 'swap'));
  assert.equal(seen[seen.length - 1][1].title, 'Swapped');
});

test('NOT NOW on the review cancels the swap for both; nothing is confirmed', async () => {
  const eng = fakeEngine(), { ui, seen } = fakeUi({ confirm: true, swap: false });
  const s = GB.CardSwaps.create({ request: eng.request, ui, refreshMe: async () => {}, features: features(true), altPicked: ALT, wait: quick });
  await s.start({ card: 'laine', name: 'King Laine' });
  assert.ok(eng.calls.some(c => c[1] === '/v1/swaps/sw_1/cancel'));
  assert.ok(!eng.calls.some(c => c[1].endsWith('/confirm')));
  assert.equal(seen[seen.length - 1][1].title, 'Swap cancelled');
});

test('CANCEL SWAP while the code shows cancels it on the engine', async () => {
  const eng = fakeEngine({ joinAfter: 99 }), { ui, seen } = fakeUi({ confirm: true, cancelWait: true });
  const s = GB.CardSwaps.create({ request: eng.request, ui, refreshMe: async () => {}, features: features(true), altPicked: ALT, wait: quick });
  await s.start({ card: 'laine', name: 'King Laine' });
  assert.ok(eng.calls.some(c => c[1] === '/v1/swaps/sw_1/cancel'));
  assert.equal(seen[seen.length - 1][1].title, 'Swap cancelled');
});

test('a card kept on this phone only, the switch off, and engine refusals all end in plain words', async () => {
  let eng = fakeEngine({ copies: [] }), f = fakeUi({ confirm: true });
  await GB.CardSwaps.create({ request: eng.request, ui: f.ui, refreshMe: async () => {}, features: features(true), altPicked: ALT, wait: quick }).start({ card: 'laine', name: 'King Laine' });
  assert.equal(f.seen[0][1].title, 'Not on your account yet');
  // switch off: nothing at all
  eng = fakeEngine(); f = fakeUi({ confirm: true });
  const off = GB.CardSwaps.create({ request: eng.request, ui: f.ui, refreshMe: async () => {}, features: features(false), altPicked: ALT, wait: quick });
  assert.equal(off.available(), false);
  await off.start({ card: 'laine', name: 'King Laine' });
  assert.equal(eng.calls.length, 0);
  // a wrong code
  f = fakeUi({ confirm: ALT, prompt: 'ZZZZZZ' });
  const err = Object.assign(new Error('x'), { status: 404, code: 'unknown_code' });
  const req = async (m, p) => { if (p.startsWith('/v1/me/cards/copies')) return { copies: [{ card: 'laine', copy: 1 }] }; throw err; };
  await GB.CardSwaps.create({ request: req, ui: f.ui, refreshMe: async () => {}, features: features(true), altPicked: ALT, wait: quick }).start({ card: 'laine', name: 'King Laine' });
  assert.equal(f.seen[f.seen.length - 1][1].title, 'Code not found');
});

test('the swap script loads before engineHost.js, and the viewer offers SWAP only with the switch on', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.indexOf('src/cardSwaps.js') > 0 && html.indexOf('src/cardSwaps.js') < html.indexOf('src/engineHost.js'));
  const viewer = fs.readFileSync(path.join(root, 'src/view/cardViewer.js'), 'utf8');
  assert.match(viewer, /GB\.GameFeatures\.on\('card-swaps'\) === true/);
  assert.match(viewer, /bridge\.action\('card-swap'/);
  const host = fs.readFileSync(path.join(root, 'src/engineHost.js'), 'utf8');
  assert.match(host, /name === 'card-swap'/);
});
