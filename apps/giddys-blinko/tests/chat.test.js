'use strict';
// Ask Giddy's shared core (src/chat/chatCore.js) and the website's sheet (liquidity/chat/chat.js) against a fake chat server and a tiny stand-in
// page: no network, no browser. The game's drawer (src/view/chatScreen.js) is tested with the scene (scene.test.js).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src/chat/chatCore.js'), 'utf8'), { filename: 'src/chat/chatCore.js' });
const C = globalThis.GiddyChatCore;
const SITE_SHEET = path.join(__dirname, '..', '..', '..', 'liquidity', 'chat', 'chat.js');   // the website's file (only on branches that carry the site)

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
const texts = page => page.all.filter(e => /gq-b/.test(e.className) && shown(page, e)).map(e => e.textContent);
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

test('the website\'s sheet: comes up out of the lower nav, in by the nav\'s corner radius, with the grab line; locks scrolling; draws the conversation; goes back the same way', { skip: !fs.existsSync(SITE_SHEET) && 'the site file is not on this branch' }, async () => {
  // The site's file is an ES module in a folder Node reads as CommonJS: import its text (the core it imports for its side effect is loaded above).
  const code = fs.readFileSync(SITE_SHEET, 'utf8').replace(/^import "[^"]*chatCore\.js";$/m, '');
  const { mount } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const page = fakePage(), s = fakeServer(), listeners = {};
  const win = { innerHeight: 800, getComputedStyle: () => ({ borderTopLeftRadius: '18px' }), addEventListener: (t, f) => { listeners[t] = f; }, removeEventListener: t => { delete listeners[t]; } };
  const nav = { getBoundingClientRect: () => ({ top: 740, width: 400 }) };
  const chat = mount({ anchor: nav, page: '/wallet.html', document: page, window: win, fetch: s.fetch, storage: memory() });
  assert.equal(chat.isOpen(), false);
  chat.open();
  assert.equal(chat.isOpen(), true);
  const wrap = page.body.children.find(e => e.className === 'gq-wrap');
  assert.ok(wrap.classList.contains('gq-on'), 'slid up');
  assert.equal(wrap.style.bottom, '60px', 'ends at the top edge of the nav');
  const sheet = wrap.children[0];
  assert.equal(sheet.style.width, '364px', 'the nav\'s width less its corner radius on each side');
  assert.equal(sheet.children[0].className, 'gq-grab');
  assert.ok(listeners.resize, 'kept in place when the window changes');
  assert.equal(page.body.style.overflow, 'hidden');
  assert.deepEqual(texts(page), [C.WORDS.hello]);
  await chat.send('how do I win?');
  assert.equal(s.calls[0].url, C.DEFAULT_URL, 'team 2\'s address unless the page gives its own');
  assert.deepEqual(texts(page), [C.WORDS.hello, 'how do I win?', 'Tap the sky to drop a ball.']);
  const link = page.all.find(e => e.tagName === 'A' && shown(page, e));
  assert.deepEqual([link.href, link.target, link.rel], ['https://GiddysBlinko.com/', '_blank', 'noopener noreferrer']);
  chat.close();
  assert.equal(chat.isOpen(), false);
  assert.ok(!wrap.classList.contains('gq-on'), 'slides back down');
  assert.notEqual(page.body.style.overflow, 'hidden');
  assert.ok(!listeners.resize);
  await new Promise(r => setTimeout(r, 420));
  assert.ok(!page.body.children.includes(wrap), 'gone once it is down');
  chat.open();
  assert.equal(texts(page).length, 3, 'opens again where it was');
  chat.close();
});
