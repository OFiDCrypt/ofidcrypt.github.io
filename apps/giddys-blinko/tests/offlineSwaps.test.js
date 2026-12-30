'use strict';
// Card swaps, step 2 (offline; src/swapTerms.js, src/swapKeys.js, src/offlineSwaps.js, Dec 30): two phones with no signal agree by scanning
// each other's codes, each signs the same terms, and either sends the whole agreement once it has signal. The engine checks the signatures
// with Node's crypto (its src/cardSwaps.js verifySig), so these tests check the phone's signatures the same way.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const nodeCrypto = require('node:crypto');

const root = path.join(__dirname, '..');
const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.GBlinko = { CONFIG: { card: { kinds: [{ id: 'laine', name: 'King Laine' }, { id: 'bahbreh', name: 'Bahbreh' }] } } };
['src/swapTerms.js', 'src/swapKeys.js', 'src/cardSwaps.js', 'src/offlineSwaps.js'].forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;
const ALT = '\u0000alt';

test('the terms text is the engine\u2019s, byte for byte', () => {
  // the same fixture as the engine's test/card-swaps.test.js ("the terms text is plain, fixed ...")
  const t = { id: 'sw_x', a: { player: 'p_a', card: 'laine', copy: 1 }, b: { player: 'p_b', card: 'bahbreh', copy: 4 }, until: 1798560000000 };
  assert.equal(GB.SwapTerms.text(t), 'giddys-card-swap/1\nswap:sw_x\na:p_a:laine#1\nb:p_b:bahbreh#4\nuntil:1798560000000');
  assert.throws(() => GB.SwapTerms.text(Object.assign({}, t, { a: { player: 'p_a', card: 'la:ine', copy: 1 } })));
});

test('a phone key signs in the form the engine checks (P-256, 64 raw bytes), and a wrong text or key fails', async () => {
  const k = GB.SwapKeys.create({ request: async () => ({ key: { id: 'sk_1' } }) });
  const spki = await k.publicKey(), sig = await k.sign('hello');
  const pub = nodeCrypto.createPublicKey({ key: Buffer.from(spki, 'base64url'), format: 'der', type: 'spki' });
  assert.equal(pub.asymmetricKeyDetails.namedCurve, 'prime256v1');
  assert.ok(nodeCrypto.verify('sha256', Buffer.from('hello'), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')), 'the engine accepts it');
  assert.equal(await GB.SwapKeys.verify(spki, 'hello', sig), true);
  assert.equal(await GB.SwapKeys.verify(spki, 'hellO', sig), false);
  const other = GB.SwapKeys.create({ request: async () => ({}) });
  assert.equal(await GB.SwapKeys.verify(await other.publicKey(), 'hello', sig), false);
});

/** One phone: its own key, account, copies, outbox and a scripted ui. The two phones pass codes through `wire`. */
function phone(name, id, copies, link, script) {
  const keys = GB.SwapKeys.create({ request: async () => ({ key: { id: 'sk_' + id } }) });
  const seen = [], sent = [];
  const ui = {
    confirm: async s => { seen.push(['confirm', s]); return script.confirm; },
    swap: async s => { seen.push(['swap', s]); return script.swap !== false; },
    show: async s => { seen.push(['show', s]); return true; },
    qr: async s => { seen.push(['qr', s]); link.out.push(s.copyText); return true; },
    scan: async s => { seen.push(['scan', s]); return link.inp.take(); },
  };
  const request = async (m, p, body) => { sent.push(body); if (script.online) return script.online(body); throw Object.assign(new Error('offline'), { status: 0 }); };
  const offline = GB.OfflineSwaps.create({ request, ui, keys, me: () => ({ id, name }), copies: () => copies, refreshMe: async () => {}, whenHome: fn => fn(), altPicked: ALT });
  return { keys, offline, seen, sent, script };
}
/** Codes from one phone's screen to the other's camera, in order. */
function wireOf() { const q = []; return { push: c => q.push(c), take: async () => { for (let i = 0; i < 400 && !q.length; i++) await new Promise(r => setTimeout(r, 5)); return q.shift() || null; } }; }

test('two phones, no signal: offer, answer, finish; both hold the same agreement and either can send it', async () => {
  store.clear();
  const aToB = wireOf(), bToA = wireOf();
  const A = phone('Madden', 'p_madden00001', [{ card: 'laine', copy: 3 }, { card: 'laine', copy: 7 }], { out: aToB, inp: bToA }, { confirm: true });
  const B = phone('Tiffany', 'p_tiffany0001', [{ card: 'bahbreh', copy: 2 }], { out: bToA, inp: aToB }, { confirm: ALT });
  // both phones registered their keys earlier, online
  await A.keys.ready('p_madden00001'); const regA = store.get('giddys-blinko-swap-key');
  // (one localStorage stands for two phones here: mark both as registered for their own account)
  A.keys.registeredFor = id => id === 'p_madden00001'; B.keys.registeredFor = id => id === 'p_tiffany0001';
  assert.ok(regA);

  // A shows the offer; B scans it, signs and shows the answer; A scans the answer, checks it, signs and shows the finish; B scans it.
  // The two flows interleave like two people: run A until it waits on the answer, while B answers.
  const aDone = A.offline.start({ card: 'laine', name: 'King Laine' });
  await new Promise(r => setTimeout(r, 20));
  const bDone = B.offline.start({ card: 'bahbreh', name: 'Bahbreh' });
  await Promise.all([aDone, bDone]);

  const offerOnA = A.seen.find(x => x[0] === 'qr')[1].copyText;
  const offer = GB.OfflineSwaps.unpack(offerOnA, 'o');
  assert.equal(offer.a.copy, 7, 'the newest copy is offered'); assert.equal(offer.a.name, 'Madden');
  const revA = A.seen.find(x => x[0] === 'swap')[1], revB = B.seen.find(x => x[0] === 'swap')[1];
  assert.equal(revA.give.name, 'King Laine'); assert.equal(revA.get.name, 'Bahbreh');
  assert.equal(revB.give.name, 'Bahbreh'); assert.equal(revB.get.name, 'King Laine');

  // the agreement both phones would send (the shared localStorage holds one outbox; both phones wrote the same id)
  const box = JSON.parse(store.get('giddys-blinko-swap-outbox'));
  assert.equal(box.length, 1);
  const ag = box[0];
  assert.equal(ag.a.player, 'p_madden00001'); assert.equal(ag.b.player, 'p_tiffany0001'); assert.ok(ag.until > Date.now());
  const text = GB.SwapTerms.text(ag);
  assert.equal(await GB.SwapKeys.verify(offer.a.key, text, ag.sigA), true, 'A\u2019s yes is on these exact terms');
  const answer = GB.OfflineSwaps.unpack(B.seen.find(x => x[0] === 'qr')[1].copyText, 'a');
  assert.equal(await GB.SwapKeys.verify(answer.b.key, text, ag.sigB), true, 'B\u2019s yes is on these exact terms');
  assert.equal(A.seen[A.seen.length - 1][1].title, 'Swap saved');
  assert.equal(B.seen[B.seen.length - 1][1].title, 'Swap saved');
  assert.ok(A.sent.length >= 1, 'it tried to send at once (no signal, so it waits)');
});

test('back online: the outbox sends, the result is said once, and a card that changed hands moves nothing', async () => {
  store.clear();
  const ag = { id: 'swo_abcdefabcdef', a: { player: 'p_a0000000', card: 'laine', copy: 1 }, b: { player: 'p_b0000000', card: 'bahbreh', copy: 2 }, until: Date.now() + 1000, sigA: 'x', sigB: 'y', me: 'a', them: 'Tiffany', got: 'bahbreh' };
  store.set('giddys-blinko-swap-outbox', JSON.stringify([ag, Object.assign({}, ag, { id: 'swo_000000000000', them: 'Sam' })]));
  const said = [];
  const ui = { show: async s => { said.push(s); return true; } };
  let calls = 0;
  const request = async (m, p, body) => { calls++; return { swap: { status: body.id === ag.id ? 'done' : 'cancelled', reason: 'card_gone' } }; };
  const off = GB.OfflineSwaps.create({ request, ui, keys: {}, me: () => null, copies: () => [], refreshMe: async () => {}, whenHome: fn => fn(), altPicked: ALT });
  await off.sync();
  assert.equal(calls, 2);
  assert.deepEqual(said.map(s => s.title), ['Swap went through', 'Swap didn\u2019t go through']);
  assert.match(said[0].body, /Bahbreh from Tiffany/);
  assert.equal(off.waiting(), 0);
  // no signal: it stays for next time
  store.set('giddys-blinko-swap-outbox', JSON.stringify([ag]));
  const off2 = GB.OfflineSwaps.create({ request: async () => { throw Object.assign(new Error('x'), { status: 0 }); }, ui, keys: {}, me: () => null, copies: () => [], refreshMe: async () => {}, whenHome: fn => fn(), altPicked: ALT });
  await off2.sync();
  assert.equal(off2.waiting(), 1);
});

test('not set up yet (never online with swaps on), or a wrong code: plain words, nothing saved', async () => {
  store.clear();
  const wire = wireOf(), none = wireOf();
  const A = phone('Madden', 'p_madden00001', [{ card: 'laine', copy: 3 }], { out: none, inp: none }, { confirm: true });
  await A.offline.start({ card: 'laine', name: 'King Laine' });
  assert.equal(A.seen[0][1].title, 'Offline swaps aren\u2019t set up yet');
  const B = phone('Tiffany', 'p_tiffany0001', [{ card: 'bahbreh', copy: 2 }], { out: none, inp: wire }, { confirm: ALT });
  B.keys.registeredFor = () => true;
  wire.push('hello'); wire.push('GBSW1:nope');
  await B.offline.start({ card: 'bahbreh', name: 'Bahbreh' });
  assert.equal(B.seen.filter(x => x[0] === 'show' && x[1].title === 'That isn\u2019t the right code').length, 2);
  assert.equal(store.get('giddys-blinko-swap-outbox') || null, null);
});

test('the scripts load in order, and the QR maker is the shared one from Trip Sheet', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), at = f => html.indexOf(f);
  ['vendor/qr/qr.js', 'src/swapTerms.js', 'src/swapKeys.js', 'src/offlineSwaps.js', 'src/cardSwaps.js'].forEach((f, i, all) => { assert.ok(at(f) > 0, f); if (i) assert.ok(at(all[i - 1]) < at(f), f); });
  assert.ok(at('src/cardSwaps.js') < at('src/engineHost.js'));
  assert.match(fs.readFileSync(path.join(root, 'vendor/qr/qr.js'), 'utf8'), /Copied byte for byte from Trip Sheet/);
});
