'use strict';
// Card swaps, steps 2 and 3 (offline and nearby; src/swapTerms.js, src/swapKeys.js, src/offlineSwaps.js, Dec 30): two phones with no signal
// agree by scanning each other's codes or over the shared cabin-link link (Bluetooth, or Wi-Fi riding along with the codes), each signs the same terms, and either sends the whole agreement once it has signal. The engine checks the signatures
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
['vendor/cabin-link/codes.js', 'vendor/cabin-link/link.js', 'src/swapTerms.js', 'src/swapKeys.js', 'src/cardSwaps.js', 'src/offlineSwaps.js'].forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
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
  await A.keys.ready('p_madden00001'); const regA = store.get('giddys-blinko-swap-keys');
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

/** The engine's rule for swap keys (its src/cardSwaps.js POST /v1/me/swap-keys): a key signs for one account; another account gets 409. */
function keyServer() {
  const owner = new Map(); let n = 0;
  const as = player => async (m, p, body) => {
    const o = owner.get(body.publicKey);
    if (o && o !== player) throw Object.assign(new Error('key_taken'), { status: 409, code: 'key_taken' });
    if (!o) owner.set(body.publicKey, player);
    return { key: { id: 'sk_' + (++n) } };
  };
  return { as, owner };
}

test('two accounts on one phone each get a key of their own, so the second one is set up too (Madden, Dec 31: BkinoKing)', async () => {
  store.clear();
  const server = keyServer(), phoneStore = (() => { const v = new Map(); return { get: async k => v.get(k) || null, set: async (k, x) => { v.set(k, x); } }; })();
  let who = 'p_tiffany0001';
  const keys = GB.SwapKeys.create({ request: (m, p, b) => server.as(who)(m, p, b), store: phoneStore });
  assert.equal(await keys.ready('p_tiffany0001'), true);
  who = 'p_bkinoking01';
  assert.equal(await keys.ready('p_bkinoking01'), true, 'the second account is set up (before the fix the engine refused it: key_taken)');
  assert.equal(keys.registeredFor('p_tiffany0001'), true); assert.equal(keys.registeredFor('p_bkinoking01'), true);
  const kT = await keys.publicKey('p_tiffany0001'), kB = await keys.publicKey('p_bkinoking01');
  assert.notEqual(kT, kB, 'never one key for two accounts');
  assert.equal(server.owner.get(kT), 'p_tiffany0001'); assert.equal(server.owner.get(kB), 'p_bkinoking01');
  assert.equal(await GB.SwapKeys.verify(kB, 'swap terms', await keys.sign('swap terms', 'p_bkinoking01')), true);
  assert.equal(await GB.SwapKeys.verify(kT, 'swap terms', await keys.sign('swap terms', 'p_bkinoking01')), false, 'each account signs with its own key');
  // switching back to the first account: already set up, nothing sent
  who = 'p_tiffany0001'; const before = server.owner.size;
  assert.equal(await keys.ready('p_tiffany0001'), true); assert.equal(server.owner.size, before);
});

test('a phone set up by builds 139-149 keeps its first account\u2019s key, and a second account that was refused now gets its own', async () => {
  store.clear();
  const server = keyServer(), v = new Map(), phoneStore = { get: async k => v.get(k) || null, set: async (k, x) => { v.set(k, x); } };
  // the old build: one pair ('pair') registered for Madden's main account, recorded in the old one-key record
  const old = GB.SwapKeys.create({ request: server.as('p_madden00001'), store: phoneStore });
  const firstKey = await old.publicKey();
  await server.as('p_madden00001')('POST', '/v1/me/swap-keys', { publicKey: firstKey });
  store.set('giddys-blinko-swap-key', JSON.stringify({ player: 'p_madden00001', keyId: 'sk_old', spki: firstKey }));
  // the new build on the same phone
  let who = 'p_madden00001';
  const keys = GB.SwapKeys.create({ request: (m, p, b) => server.as(who)(m, p, b), store: phoneStore });
  assert.equal(keys.registeredFor('p_madden00001'), true, 'still set up with no signal');
  assert.equal(await keys.publicKey('p_madden00001'), firstKey, 'the same key as before');
  assert.equal(keys.registeredFor('p_bkinoking01'), false);
  who = 'p_bkinoking01';
  assert.equal(await keys.ready('p_bkinoking01'), true);
  assert.notEqual(await keys.publicKey('p_bkinoking01'), firstKey);
  assert.equal(keys.registeredFor('p_bkinoking01'), true);
  assert.equal(await keys.publicKey('p_madden00001'), firstKey, 'the first account is untouched');
});

test('a first key that the server says belongs to another account: this account makes a fresh key instead of staying not set up', async () => {
  store.clear();
  const server = keyServer(), v = new Map(), phoneStore = { get: async k => v.get(k) || null, set: async (k, x) => { v.set(k, x); } };
  const keys = GB.SwapKeys.create({ request: (m, p, b) => server.as('p_bkinoking01')(m, p, b), store: phoneStore });
  const firstKey = await keys.publicKey();   // made on this phone, registered for someone else, record lost (cleared site data, say)
  server.owner.set(firstKey, 'p_someoneelse');
  assert.equal(await keys.ready('p_bkinoking01'), true);
  assert.notEqual(await keys.publicKey('p_bkinoking01'), firstKey);
  assert.equal(keys.registeredFor('p_bkinoking01'), true);
  // with no signal, nothing is recorded, and it tries again next time
  const off = GB.SwapKeys.create({ request: async () => { throw Object.assign(new Error('offline'), { status: 0, code: 'network' }); }, store: phoneStore });
  await assert.rejects(off.ready('p_new0000001'));
  assert.equal(off.registeredFor('p_new0000001'), false);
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

test('the scripts load in order, and the QR maker, codes and link are the shared cabin-link copies', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), at = f => html.indexOf(f);
  ['vendor/cabin-link/qr.js', 'vendor/cabin-link/codes.js', 'vendor/cabin-link/link.js', 'vendor/cabin-link/scan.js', 'src/swapTerms.js', 'src/swapKeys.js', 'src/offlineSwaps.js', 'src/cardSwaps.js'].forEach((f, i, all) => { assert.ok(at(f) > 0, f); if (i) assert.ok(at(all[i - 1]) < at(f), f); });
  assert.ok(at('src/cardSwaps.js') < at('src/engineHost.js'));
});

test('both review screens show the same match code, and the card book line waits for signal', async () => {
  store.clear();
  const aToB = wireOf(), bToA = wireOf();
  const A = phone('Madden', 'p_madden00001', [{ card: 'laine', copy: 3 }], { out: aToB, inp: bToA }, { confirm: true });
  const B = phone('Tiffany', 'p_tiffany0001', [{ card: 'bahbreh', copy: 2 }], { out: bToA, inp: aToB }, { confirm: ALT });
  A.keys.registeredFor = id => id === 'p_madden00001'; B.keys.registeredFor = id => id === 'p_tiffany0001';
  assert.equal(GB.OfflineSwaps.pendingLine(), null, 'nothing waits yet');
  const aDone = A.offline.start({ card: 'laine', name: 'King Laine' });
  await new Promise(r => setTimeout(r, 20));
  await Promise.all([aDone, B.offline.start({ card: 'bahbreh', name: 'Bahbreh' })]);
  const code = s => /Match code ([A-Z2-9]{4})\./.exec(s.body)[1];
  const revA = A.seen.find(x => x[0] === 'swap')[1], revB = B.seen.find(x => x[0] === 'swap')[1];
  assert.equal(code(revA), code(revB));
  assert.match(revA.body, /Tiffany/); assert.match(revB.body, /Madden/);
  // (one localStorage stands for both phones here, so the line is Tiffany's phone's, which saved last)
  assert.equal(GB.OfflineSwaps.pendingLine(), 'Swap waiting for signal: King Laine from Madden', 'never shown as yours before the server says so');
});

/** Two phones in one room: a stand-in for the CabinBle plug-in (found, connect, incoming), carrying text between in-memory pipes. */
function roomOf() {
  const phones = {};
  const pipePair = () => {
    const ends = [0, 1].map(() => ({ texts: [], closers: [], open: true }));
    const mk = (me, other) => ({ via: 'ble', maxChunk: 0,
      send: t => { if (!me.open) throw new Error('closed'); setTimeout(() => other.texts.forEach(fn => fn(t)), 1); },
      onText: fn => me.texts.push(fn), onClose: fn => me.closers.push(fn),
      close: () => { [me, other].forEach(e => { if (e.open) { e.open = false; e.closers.forEach(fn => fn()); } }); } });
    return [mk(ends[0], ends[1]), mk(ends[1], ends[0])];
  };
  return name => ({
    plugin: () => ({}),
    available: async () => ({ available: true }),
    nearby: async (me, onFound, onIncoming) => {
      phones[name] = { name: me.name, onIncoming };
      setTimeout(() => Object.keys(phones).forEach(n => { if (n !== name) onFound({ id: n, name: phones[n].name, rssi: -50 }); }), 5);
      return { connect: async id => { const [mine, theirs] = pipePair(); phones[id].onIncoming(theirs); return mine; }, stop: async () => {} };
    },
  });
}
/** A phone for the nearby swap: taps FIND NEARBY and IT MATCHES; `tapper` picks the other phone from the list. */
function nearbyPhone(name, id, copies, ble, tapper) {
  const keys = GB.SwapKeys.create({ request: async () => ({ key: { id: 'sk_' + id } }) });
  keys.registeredFor = x => x === id;
  const seen = [];
  const ui = {
    confirm: async s => { seen.push(['confirm', s]); return true; },
    swap: async s => { seen.push(['swap', s]); return true; },
    show: async s => { seen.push(['show', s]); return true; },
    qr: async s => { seen.push(['qr', s]); return true; },
    scan: async s => { seen.push(['scan', s]); return null; },
    waiting: s => { seen.push(['waiting', s]); return { closed: new Promise(() => {}), close() {} }; },
    pick: s => {
      seen.push(['pick', s]);
      let pickIt, closeIt; const chosen = new Promise(r => { pickIt = r; closeIt = () => r(null); });
      return { chosen, close: () => closeIt(), update: items => { if (tapper && items.length) pickIt(items[0].id); } };
    },
  };
  const link = Object.assign({}, globalThis.CabinLink, { ble });
  const offline = GB.OfflineSwaps.create({ request: async () => { throw Object.assign(new Error('offline'), { status: 0 }); }, ui, keys, me: () => ({ id, name }), copies: () => copies, refreshMe: async () => {}, whenHome: fn => fn(), altPicked: ALT, link });
  return { offline, seen };
}

test('nearby by Bluetooth: no scanning, the same match code on both phones, and the same agreement as with codes', async () => {
  store.clear();
  const room = roomOf();
  const A = nearbyPhone('Madden', 'p_madden00001', [{ card: 'laine', copy: 3 }], room('A'), true);   // Madden taps Tiffany's name: Madden's phone offers
  const B = nearbyPhone('Tiffany', 'p_tiffany0001', [{ card: 'bahbreh', copy: 2 }], room('B'), false);
  const bDone = B.offline.start({ card: 'bahbreh', name: 'Bahbreh' });
  await new Promise(r => setTimeout(r, 10));
  await Promise.all([A.offline.start({ card: 'laine', name: 'King Laine' }), bDone]);
  [A, B].forEach(P => { assert.equal(P.seen.filter(x => x[0] === 'qr' || x[0] === 'scan').length, 0, 'no codes shown or scanned'); });
  const linkedA = A.seen.find(x => x[0] === 'confirm' && /^Linked with/.test(x[1].title))[1], linkedB = B.seen.find(x => x[0] === 'confirm' && /^Linked with/.test(x[1].title))[1];
  assert.equal(linkedA.title, 'Linked with Tiffany'); assert.equal(linkedB.title, 'Linked with Madden');
  assert.equal(linkedA.big, linkedB.big, 'the same match code on both screens');
  assert.match(A.seen.find(x => x[0] === 'swap')[1].body, new RegExp('Match code ' + linkedA.big));
  assert.equal(A.seen[A.seen.length - 1][1].title, 'Swap saved'); assert.equal(B.seen[B.seen.length - 1][1].title, 'Swap saved');
  const box = JSON.parse(store.get('giddys-blinko-swap-outbox'));
  assert.equal(box.length, 1);
  const ag = box[0], text = GB.SwapTerms.text(ag);
  assert.equal(ag.a.player, 'p_madden00001'); assert.equal(ag.b.player, 'p_tiffany0001');
  assert.ok(ag.sigA && ag.sigB && text, 'both yeses saved on one agreement (the signatures are checked in the codes test above)');
});

test('Wi-Fi riding along with the codes: the finish comes over the link, so it takes two scans instead of three', async () => {
  store.clear();
  // a stand-in for WebRTC: host() and join() hand back two ends of one in-memory pipe once the answer is accepted
  let toA = null, toB = null;
  const wifi = {
    available: () => true,
    host: async () => ({ offer: { type: 'offer', sdp: 'v=0 offer' }, close() {}, accept: async d => { assert.equal(d.sdp, 'v=0 answer'); return toA; } }),
    join: async d => { assert.equal(d.sdp, 'v=0 offer'); return { answer: { type: 'answer', sdp: 'v=0 answer' }, close() {}, pipe: new Promise(r => { const t = setInterval(() => { if (toB) { clearInterval(t); r(toB); } }, 5); }) }; },
  };
  const ends = [{ texts: [], closers: [], open: true }, { texts: [], closers: [], open: true }];
  const mk = (me, other) => ({ via: 'wifi', maxChunk: 16000, send: t => setTimeout(() => other.texts.forEach(fn => fn(t)), 1), onText: fn => me.texts.push(fn), onClose: fn => me.closers.push(fn), close: () => { [me, other].forEach(e => { if (e.open) { e.open = false; e.closers.forEach(fn => fn()); } }); } });
  toA = mk(ends[0], ends[1]); toB = mk(ends[1], ends[0]);
  const link = Object.assign({}, globalThis.CabinLink, { wifi, ble: { plugin: () => null } });
  const mkPhone = (name, id, copies, out, inp, pick) => {
    const keys = GB.SwapKeys.create({ request: async () => ({}) }); keys.registeredFor = x => x === id;
    const seen = [];
    const ui = {
      confirm: async s => { seen.push(['confirm', s]); return pick; },
      swap: async s => { seen.push(['swap', s]); return true; },
      show: async s => { seen.push(['show', s]); return true; },
      // the answer screen stays up until the caller takes it down (the finish arrived over Wi-Fi), as a person waits for it
      qr: s => { seen.push(['qr', s]); out.push(s.copyText); if (!s.handle) return Promise.resolve(true); return new Promise(r => { s.handle.close = () => r(false); setTimeout(() => r(true), 3000); }); },
      scan: async s => { seen.push(['scan', s]); return inp.take(); },
    };
    return { seen, offline: GB.OfflineSwaps.create({ request: async () => { throw Object.assign(new Error('x'), { status: 0 }); }, ui, keys, me: () => ({ id, name }), copies: () => copies, refreshMe: async () => {}, whenHome: fn => fn(), altPicked: ALT, link }) };
  };
  const aToB = wireOf(), bToA = wireOf();
  const A = mkPhone('Madden', 'p_madden00001', [{ card: 'laine', copy: 3 }], aToB, bToA, true);
  const B = mkPhone('Tiffany', 'p_tiffany0001', [{ card: 'bahbreh', copy: 2 }], bToA, aToB, ALT);
  const aDone = A.offline.start({ card: 'laine', name: 'King Laine' });
  await new Promise(r => setTimeout(r, 20));
  await Promise.all([aDone, B.offline.start({ card: 'bahbreh', name: 'Bahbreh' })]);
  assert.ok(GB.OfflineSwaps.unpack(A.seen.find(x => x[0] === 'qr')[1].copyText, 'o').w, 'the offer carries the Wi-Fi description');
  assert.equal(A.seen.filter(x => x[0] === 'qr').length, 1, 'A showed one code (no third code)');
  assert.equal(B.seen.filter(x => x[0] === 'scan').length, 1, 'B scanned once');
  const box = JSON.parse(store.get('giddys-blinko-swap-outbox'));
  assert.equal(box.length, 1); assert.ok(box[0].sigA && box[0].sigB);
  assert.equal(B.seen[B.seen.length - 1][1].title, 'Swap saved');
});
