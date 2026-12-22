'use strict';
// Ask Giddy (src/chat/giddyChat.js) against a fake chat server and a tiny stand-in page: no network, no browser.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src/chat/giddyChat.js'), 'utf8'), { filename: 'src/chat/giddyChat.js' });
const C = globalThis.GiddyChat;
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r)); };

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

/** Just enough of a page for the panel: elements with children, classes, styles and listeners. */
function fakePage() {
  const all = [];
  const make = tag => {
    const e = { tagName: tag.toUpperCase(), children: [], style: { setProperty(k, v) { this[k] = v; } }, attrs: {}, listeners: {}, className: '', textContent: '', value: '', parentNode: null,
      classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); } },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; }, removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; },
      setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }, focus() { page.activeElement = this; }, offsetWidth: 1 };
    all.push(e); return e;
  };
  const page = { all, activeElement: null, head: make('head'), body: make('body'), createElement: make, getElementById: id => all.find(e => e.id === id) || null };
  return page;
}
const shown = (page, e) => { for (let n = e; n; n = n.parentNode) if (n === page.body) return true; return false; };   // still on the page
const texts = page => page.all.filter(e => /gc-b/.test(e.className) && shown(page, e)).map(e => e.textContent);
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

test('the panel: opens over the page with scrolling locked, greets, shows the question and Giddy\'s answer as bubbles with links, and closes the same way', async () => {
  const page = fakePage(), s = fakeServer();
  const chat = C.create({ document: page, url: 'https://chat.test/api/chat', fetch: s.fetch, storage: memory(), colours: { acc: '#5ab4f2', card: '#102030' } });
  chat.open();
  assert.equal(chat.isOpen, true);
  assert.equal(page.body.style.overflow, 'hidden', 'the page behind does not scroll');
  const shade = page.body.children.find(e => e.className === 'gc-shade');
  assert.ok(shade && shade.classList.contains('gc-on'), 'faded in');
  assert.equal(shade.style['--gc-acc'], '#5ab4f2', 'in the theme the host passed');
  assert.ok(page.getElementById('giddy-chat-css'), 'its own styles, once');
  assert.deepEqual(texts(page), [C.WORDS.hello]);
  const item = await chat.send('how do I win?');
  assert.equal(item.text, 'Tap the sky to drop a ball.');
  assert.deepEqual(texts(page), [C.WORDS.hello, 'how do I win?', 'Tap the sky to drop a ball.'], 'the thinking bubble is gone');
  const link = page.all.find(e => e.tagName === 'A');
  assert.deepEqual([link.href, link.target, link.rel], ['https://GiddysBlinko.com/', '_blank', 'noopener noreferrer']);
  chat.close();
  assert.equal(chat.isOpen, false);
  assert.notEqual(page.body.style.overflow, 'hidden', 'scrolling back');
  assert.ok(!shade.classList.contains('gc-on'), 'fades out the way it came in');
  await new Promise(r => setTimeout(r, 420));
  assert.ok(!page.body.children.includes(shade), 'and goes once it has faded');
  chat.open();
  assert.equal(texts(page).length, 3, 'opens again where it was');
});

test('the panel says kindly that chat is not switched on yet, when the route is off or does not answer, and that it failed when offline', async () => {
  const page = fakePage();
  for (const mode of ['off', 'down']) {
    const chat = C.create({ document: page, url: 'https://chat.test/api/chat', fetch: fakeServer(mode).fetch, storage: memory() });
    chat.open();
    assert.equal((await chat.send('hello')).text, C.WORDS.off, mode);
    chat.close();
  }
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } });
  try {
    const chat = C.create({ document: page, url: 'https://chat.test/api/chat', fetch: fakeServer('down').fetch, storage: memory() });
    assert.equal((await chat.send('hello')).text, C.WORDS.failed, 'offline: try again');
  } finally { Object.defineProperty(globalThis, 'navigator', was); }
  const off = C.create({ document: page, enabled: false, fetch: fakeServer().fetch, storage: memory() });
  assert.equal((await off.send('hello')).text, C.WORDS.off);
});

test('mount(): the website\'s shape, the same panel with team 2\'s address unless the page gives its own', async () => {
  const page = fakePage();
  const server = fakeServer();
  const chat = C.mount({ page: 'wallet', document: page, fetch: server.fetch, storage: memory() });
  assert.equal(typeof chat.open, 'function');
  chat.open();
  await chat.send('hello');
  assert.equal(server.calls[0].url, C.DEFAULT_URL);
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'src/config.js'), 'utf8').includes(`url: '${C.DEFAULT_URL}'`), 'the game asks the same address');
  chat.close();
});
