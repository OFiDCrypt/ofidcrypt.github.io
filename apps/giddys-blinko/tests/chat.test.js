'use strict';
// Ask Giddy's shared core (src/chat/chatCore.js) against a fake chat server: no network, no browser. The game's drawer (src/view/chatScreen.js) is
// tested with the scene (scene.test.js); the website draws its own panel on the same core.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src/chat/chatCore.js'), 'utf8'), { filename: 'src/chat/chatCore.js' });
const C = globalThis.GiddyChatCore;

/** A chat server: answers with a reply and links, or as the switched-off route does. */
function fakeServer(mode) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    if (mode === 'down') throw new TypeError('Failed to fetch');
    if (mode === 'off') return { ok: false, status: 404, json: async () => ({ error: 'not found' }) };
    if (mode === 'broken') return { ok: false, status: 500, json: async () => ({ success: false }) };
    return { ok: true, status: 200, json: async () => ({ success: true, reply: 'Tap the sky to drop a ball.', links: [{ label: 'Help', url: 'https://GiddysBlinko.com/' }, { label: 'bad', url: 'javascript:alert(1)' }] }) };
  };
  return { calls, fetch };
}

const memory = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };

test('ask(): sends the message and this visit\'s id, keeps only https links, and refuses empty or over-long messages', async () => {
  const s = fakeServer();
  const r = await C.ask({ url: 'https://chat.test/api/chat', enabled: true, fetch: s.fetch, message: '  how do I win?  ', sessionId: 'abcDEF123' });
  assert.deepEqual(s.calls[0].body, { message: 'how do I win?', sessionId: 'abcDEF123' });
  assert.equal(s.calls[0].init.method, 'POST');
  assert.equal(r.reply, 'Tap the sky to drop a ball.');
  assert.deepEqual(r.links, [{ label: 'Help', url: 'https://GiddysBlinko.com/' }], 'a javascript: link never shows');
  await assert.rejects(C.ask({ url: 'u', enabled: true, fetch: s.fetch, message: '   ' }), e => e.code === 'empty');
  await assert.rejects(C.ask({ url: 'u', enabled: true, fetch: s.fetch, message: 'x'.repeat(501) }), e => e.code === 'too_long');
  assert.equal(s.calls.length, 1, 'neither reached the server');
  assert.deepEqual(await C.ask({ url: 'u', enabled: false, fetch: s.fetch, message: 'hi' }), { off: true }, 'switched off in the config: no call');
  assert.deepEqual(await C.ask({ url: 'u', enabled: true, fetch: fakeServer('off').fetch, message: 'hi' }), { off: true }, 'the route is not switched on');
  await assert.rejects(C.ask({ url: 'u', enabled: true, fetch: fakeServer('broken').fetch, message: 'hi' }));
});

test('the visit id is made once, kept in sessionStorage, and only letters, digits, _ and -', () => {
  const m = memory();
  const a = C.sessionId(m), b = C.sessionId(m);
  assert.equal(a, b);
  assert.match(a, /^[A-Za-z0-9_-]{8,64}$/);
  assert.notEqual(C.sessionId(memory()), a, 'a new visit, a new id');
});

test('the conversation: greets first, shows the question and a thinking line while it waits, then the answer; one question at a time', async () => {
  const s = fakeServer(), seen = [];
  const talk = new C.Conversation({ url: 'https://chat.test/api/chat', fetch: s.fetch, storage: memory(), onChange: items => seen.push(items.map(i => i.text)) });
  assert.deepEqual(talk.items.map(i => i.text), [C.WORDS.hello]);
  const going = talk.send('how do I win?');
  assert.equal(await talk.send('second'), null, 'a second question waits for the first');
  assert.deepEqual(seen[0], [C.WORDS.hello, 'how do I win?', C.WORDS.thinking]);
  const item = await going;
  assert.equal(item.text, 'Tap the sky to drop a ball.');
  assert.deepEqual(talk.items.map(i => i.text), [C.WORDS.hello, 'how do I win?', 'Tap the sky to drop a ball.'], 'the thinking line is gone');
  assert.deepEqual(talk.items[2].links, [{ label: 'Help', url: 'https://GiddysBlinko.com/' }]);
  assert.equal(await talk.send('   '), null, 'nothing to send');
  assert.equal((await talk.send('x'.repeat(501))).text, C.WORDS.tooLong);
  assert.equal(s.calls.length, 1);
});

test('the conversation says kindly that chat is not switched on yet, when the route is off or does not answer, and that it failed when offline', async () => {
  for (const mode of ['off', 'down']) {
    const talk = new C.Conversation({ url: 'https://chat.test/api/chat', fetch: fakeServer(mode).fetch, storage: memory() });
    assert.equal((await talk.send('hello')).text, C.WORDS.off, mode);
  }
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } });
  try {
    const talk = new C.Conversation({ url: 'https://chat.test/api/chat', fetch: fakeServer('down').fetch, storage: memory() });
    assert.equal((await talk.send('hello')).text, C.WORDS.failed, 'offline: try again');
  } finally { Object.defineProperty(globalThis, 'navigator', was); }
  const off = new C.Conversation({ enabled: false, fetch: fakeServer().fetch, storage: memory() });
  assert.equal((await off.send('hello')).text, C.WORDS.off);
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'src/config.js'), 'utf8').includes(`url: '${C.DEFAULT_URL}'`), 'the game asks the same address the site does');
});
