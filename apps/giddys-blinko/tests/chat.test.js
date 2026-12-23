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
  const talk = new C.Conversation({ minThinkMs: 0, url: 'https://chat.test/api/chat', fetch: s.fetch, storage: memory(), onChange: items => seen.push(items.map(i => i.text)) });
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
    const talk = new C.Conversation({ minThinkMs: 0, url: 'https://chat.test/api/chat', fetch: fakeServer(mode).fetch, storage: memory() });
    assert.equal((await talk.send('hello')).text, C.WORDS.off, mode);
  }
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } });
  try {
    const talk = new C.Conversation({ minThinkMs: 0, url: 'https://chat.test/api/chat', fetch: fakeServer('down').fetch, storage: memory() });
    assert.equal((await talk.send('hello')).text, C.WORDS.failed, 'offline: try again');
  } finally { Object.defineProperty(globalThis, 'navigator', was); }
  const off = new C.Conversation({ minThinkMs: 0, enabled: false, fetch: fakeServer().fetch, storage: memory() });
  assert.equal((await off.send('hello')).text, C.WORDS.off);
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'src/config.js'), 'utf8').includes(`url: '${C.DEFAULT_URL}'`), 'the game asks the same address the site does');
});

test('every reply comes in the same way: the dots show for a moment first, and a "not switched on yet" line is typed out like an answer (at set)', async () => {
  const off = new C.Conversation({ minThinkMs: 60, url: 'https://chat.test/api/chat', fetch: fakeServer('off').fetch, storage: memory() });
  const t0 = Date.now(), item = await off.send('hello');
  assert.ok(Date.now() - t0 >= 50, 'the dots had their moment, though the route said no straight away');
  assert.equal(item.text, C.WORDS.off);
  assert.equal(typeof item.at, 'number', 'so a panel types it out');
  const ok = new C.Conversation({ minThinkMs: 0, url: 'https://chat.test/api/chat', fetch: fakeServer().fetch, storage: memory() });
  assert.equal(typeof (await ok.send('how do I win?')).at, 'number');
  assert.equal((await ok.send('x'.repeat(501))).at, undefined, 'a too-long note is not a reply: it shows at once');
});

test('watchKeyboard: an iPhone keyboard over the text box says how far to lift the panel; Android (the page shrinks) and a computer stay at 0', () => {
  const vv = { offsetTop: 0, height: 800, on: {}, addEventListener(t, f) { this.on[t] = f; }, removeEventListener(t) { delete this.on[t]; } };
  const lifts = [], views = [];
  const keys = C.watchKeyboard({ bottom: () => 780, onLift: (px, v) => { lifts.push(px); views.push(v); }, win: { visualViewport: vv, innerHeight: 800 } });
  assert.equal(keys.lift, 0, 'nothing covered yet');
  vv.height = 460; vv.on.resize();   // the keyboard comes up over the lower part of the page
  assert.equal(keys.lift, 780 + 8 - 460, 'lifted until the box sits 8 px above the keyboard');
  vv.offsetTop = 40; vv.on.scroll();   // iOS also scrolls what can be seen
  assert.equal(keys.lift, 780 + 8 - 500);
  keys.stop();
  assert.equal(keys.lift, 0, 'stop brings it back down');
  assert.deepEqual(lifts, [0, 328, 288, 0]);
  assert.deepEqual(views[1], { top: 0, keyboard: 340, open: true }, 'how much the keyboard covers');
  assert.deepEqual(views[2], { top: 40, keyboard: 340, open: true }, 'and how far the browser scrolled what can be seen');
  // an installed app whose page shrinks with the keyboard: nothing covered, but the keyboard is still seen as up (the screen is much taller)
  const vv2 = { offsetTop: 0, height: 800, on: {}, addEventListener(t, f) { this.on[t] = f; }, removeEventListener(t) { delete this.on[t]; } };
  const seen2 = [];
  const win2 = { visualViewport: vv2, innerHeight: 800, screen: { height: 840 } };
  const k2 = C.watchKeyboard({ bottom: () => 400, onLift: (px, v) => seen2.push([px, v.open]), win: win2 });
  vv2.height = 470; win2.innerHeight = 470; vv2.on.resize();
  assert.deepEqual(seen2, [[0, false], [0, true]], 'no lift, keyboard up');
  k2.stop();
  assert.equal(vv.on.resize, undefined, 'and stops listening');
  const none = C.watchKeyboard({ bottom: () => 780, onLift: () => assert.fail('no lift without visualViewport'), win: {} });
  assert.equal(none.lift, 0); none.stop();
});

test('service light: a GET of the chat route\'s /config says online only when it answers open: true; never a question, so no message is spent', async () => {
  const Core = globalThis.GiddyChatCore, calls = [];
  const answer = (status, body) => async (url, init) => { calls.push({ url, method: (init && init.method) || 'GET' }); return { ok: status === 200, status, json: async () => body }; };
  const url = 'https://example.test/api/chat';
  assert.equal(await Core.serviceStatus({ url, enabled: true, fetch: answer(200, { success: true, open: true }) }), 'online');
  assert.deepEqual(calls[0], { url: 'https://example.test/api/chat/config', method: 'GET' });
  assert.equal(await Core.serviceStatus({ url, enabled: true, fetch: answer(200, { success: true, open: false }) }), 'offline');
  assert.equal(await Core.serviceStatus({ url, enabled: true, fetch: answer(404, {}) }), 'offline', 'route not deployed yet');
  assert.equal(await Core.serviceStatus({ url, enabled: true, fetch: async () => { throw new Error('no network'); } }), 'offline');
  assert.equal(await Core.serviceStatus({ url, enabled: false, fetch: answer(200, { open: true }) }), 'offline', 'switched off in the game');
  assert.ok(calls.every(c => c.method === 'GET'), 'no POST');
  const seen = [];
  const talk = new Core.Conversation({ url, fetch: answer(200, { open: true }), storage: null, onService: s => seen.push(s) });
  assert.equal(talk.service, 'offline', 'grey until it says otherwise');
  await talk.checkService();
  assert.equal(talk.service, 'online');
  assert.deepEqual(seen, ['online'], 'told once, on the change');
});

test('each question carries the app\'s place when the panel gives one (Blinko: "blinko"), and none when it does not', async () => {
  const s = fakeServer();
  await C.ask({ url: 'u', enabled: true, fetch: s.fetch, message: 'hi', sessionId: 'abcDEF123', place: 'blinko' });
  assert.deepEqual(s.calls[0].body, { message: 'hi', sessionId: 'abcDEF123', place: 'blinko' });
  const talk = new C.Conversation({ minThinkMs: 0, url: 'u', place: 'blinko', fetch: s.fetch, storage: memory() });
  await talk.send('and you?');
  assert.equal(s.calls[1].body.place, 'blinko');
  const cfg = fs.readFileSync(path.join(__dirname, '..', 'src/config.js'), 'utf8');
  assert.match(cfg, /chat: \{[^}]*place: 'blinko'/, 'the game supplies its place in CONFIG.chat');
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'src/chat/chatCore.js'), 'utf8'), /'blinko'/, 'the shared core never assumes an app');
});

test('at a limit the chat shows the server\'s own "resting" words (or a kind default), never "not switched on", and the dot stays as it was', async () => {
  const limited = body => async () => ({ ok: false, status: 429, json: async () => body });
  const words = 'Giddy is resting for today and back tomorrow.';
  assert.deepEqual(await C.ask({ url: 'u', enabled: true, fetch: limited({ success: false, error: { code: 'daily_limit', message: words } }), message: 'hi' }), { limit: true, kind: 'daily', text: words });
  const ok200 = async () => ({ ok: true, status: 200, json: async () => ({ success: false, limited: true, reply: words }) });
  assert.equal((await C.ask({ url: 'u', enabled: true, fetch: ok200, message: 'hi' })).text, words, 'a limit said in a 200 answer too');

  const talk = new C.Conversation({ minThinkMs: 0, url: 'u', fetch: limited({ success: false, error: 'Too many questions', message: words, code: 'daily_limit' }), storage: memory() });
  talk.setService('online');
  const item = await talk.send('hello');
  assert.equal(item.text, words);
  assert.equal(item.note, true);
  assert.equal(talk.service, 'online', 'the service is on, just resting');
  const bare = new C.Conversation({ minThinkMs: 0, url: 'u', fetch: limited({ success: false, code: 'daily_limit' }), storage: memory() });
  assert.equal((await bare.send('hello')).text, C.WORDS.resting, 'no words from the server: the kind default');
  assert.notEqual(C.WORDS.resting, C.WORDS.off);
});

test('team 2\'s 429 answers: daily_limit shows its message, busy says one at a time, no code (6 a minute) says slow down; none says "off"', async () => {
  const limited = body => async () => ({ ok: false, status: 429, json: async () => body });
  const daily = { success: false, error: 'Daily limit reached', message: 'Giddy has answered 50 questions for you today. Back tomorrow!', code: 'daily_limit' };
  assert.deepEqual(await C.ask({ url: 'u', enabled: true, fetch: limited(daily), message: 'hi' }), { limit: true, kind: 'daily', text: daily.message });
  assert.deepEqual(await C.ask({ url: 'u', enabled: true, fetch: limited({ success: false, error: 'Busy', message: 'One at a time', code: 'busy' }), message: 'hi' }), { limit: true, kind: 'busy', text: null });
  assert.deepEqual(await C.ask({ url: 'u', enabled: true, fetch: limited({ success: false, error: 'Too many requests', message: 'Slow down' }), message: 'hi' }), { limit: true, kind: 'pace', text: null });
  for (const [body, want] of [[daily, daily.message], [{ success: false, code: 'busy' }, C.WORDS.busy], [{ success: false, error: 'Too many requests' }, C.WORDS.slowDown]]) {
    const talk = new C.Conversation({ minThinkMs: 0, url: 'u', fetch: limited(body), storage: memory() });
    talk.setService('online');
    const item = await talk.send('hello');
    assert.equal(item.text, want);
    assert.notEqual(item.text, C.WORDS.off);
    assert.equal(talk.service, 'online');
  }
});

test('the Online dot follows the server\'s status check: open true is Online, open false or no answer is Offline', async () => {
  const say = body => async () => ({ ok: true, status: 200, json: async () => body });
  assert.equal(await C.serviceStatus({ url: 'https://x/api/chat', enabled: true, fetch: say({ success: true, open: true }) }), 'online');
  assert.equal(await C.serviceStatus({ url: 'https://x/api/chat', enabled: true, fetch: say({ success: true, open: false }) }), 'offline');
  let asked = null;
  await C.serviceStatus({ url: 'https://x/api/chat/', enabled: true, fetch: async u => { asked = u; return { ok: true, status: 200, json: async () => ({ open: true }) }; } });
  assert.equal(asked, 'https://x/api/chat/config', 'a GET of /config: no question, nothing counted against a limit');
});

/** A server whose /config says what turnstile wants, and whose questions answer in turn from `answers` (status, body). */
function guardedServer(turnstile, answers) {
  const posts = [];
  const fetch = async (url, init) => {
    if (/\/config$/.test(url)) return { ok: true, status: 200, json: async () => ({ success: true, open: true, turnstile }) };
    posts.push(JSON.parse(init.body));
    const [status, body] = answers.shift() || [200, { success: true, reply: 'Hi there.' }];
    return { ok: status === 200, status, json: async () => body };
  };
  return { posts, fetch };
}
/** A stand-in for the human-check plug-in: numbered tokens, counts resets. */
function fakeGuard(fail) {
  const g = { made: 0, resets: 0, asked: [] };
  g.token = async need => { g.asked.push(need); if (fail) throw new Error('no token'); return `tok-${++g.made}`; };
  g.reset = () => { g.resets++; };
  return g;
}

test('human check off (required false or no turnstile): no token, the plug-in is never asked, the question goes as before', async () => {
  for (const turnstile of [{ required: false, siteKey: 'k', action: 'ask-giddy' }, undefined]) {
    const s = guardedServer(turnstile, []), g = fakeGuard();
    const talk = new C.Conversation({ minThinkMs: 0, url: 'https://x/api/chat', place: 'blinko', fetch: s.fetch, storage: memory(), turnstile: g });
    await talk.checkService();
    assert.equal((await talk.send('hi')).text, 'Hi there.');
    assert.equal(g.asked.length, 0);
    assert.equal('turnstileToken' in s.posts[0], false);
  }
});

test('human check on: one fresh token per question as turnstileToken, action ask-giddy, reset after each answer', async () => {
  const s = guardedServer({ required: true, siteKey: 'site-key', action: 'ask-giddy' }, []), g = fakeGuard();
  const talk = new C.Conversation({ minThinkMs: 0, url: 'https://x/api/chat', place: 'blinko', fetch: s.fetch, storage: memory(), turnstile: g });
  await talk.send('one');   // no check yet: the config is read first, quietly
  await talk.send('two');
  assert.deepEqual(s.posts.map(p => [p.message, p.place, p.turnstileToken]), [['one', 'blinko', 'tok-1'], ['two', 'blinko', 'tok-2']]);
  assert.deepEqual(g.asked[0], { siteKey: 'site-key', action: 'ask-giddy' });
  assert.equal(g.resets, 2);
});

test('check_failed: a new token and one more try; twice, or check_unavailable, or no token, or no plug-in: "try again shortly", never "off"', async () => {
  const on = { required: true, siteKey: 'k', action: 'ask-giddy' };
  const failed = [403, { success: false, error: 'Check failed', code: 'check_failed' }];
  let s = guardedServer(on, [failed]), g = fakeGuard();
  let talk = new C.Conversation({ minThinkMs: 0, url: 'u', fetch: s.fetch, storage: memory(), turnstile: g });
  assert.equal((await talk.send('hi')).text, 'Hi there.', 'the second try, with a new token, gets the answer');
  assert.deepEqual(s.posts.map(p => p.turnstileToken), ['tok-1', 'tok-2']);
  const cases = [
    [guardedServer(on, [failed, failed]), fakeGuard()],
    [guardedServer(on, [[503, { success: false, error: 'Check unavailable', code: 'check_unavailable' }]]), fakeGuard()],
    [guardedServer(on, []), fakeGuard(true)],
  ];
  for (const [srv, guard] of cases) {
    talk = new C.Conversation({ minThinkMs: 0, url: 'u', fetch: srv.fetch, storage: memory(), turnstile: guard });
    talk.setService('online');
    const item = await talk.send('hi');
    assert.equal(item.text, C.WORDS.tryShortly);
    assert.equal(talk.service, 'online');
  }
  assert.ok(cases[0][0].posts.length === 2, 'one more try only');
  // no plug-in in this page (the site's panel adds the token in its own fetch): the question goes as it is, a refused check is "try again shortly"
  const own = guardedServer(on, []);
  talk = new C.Conversation({ minThinkMs: 0, url: 'u', fetch: own.fetch, storage: memory(), turnstile: {} });
  assert.equal((await talk.send('hi')).text, 'Hi there.');
  assert.equal('turnstileToken' in own.posts[0], false, 'left to the panel\'s own fetch');
  const refused = guardedServer(on, [failed]);
  talk = new C.Conversation({ minThinkMs: 0, url: 'u', fetch: refused.fetch, storage: memory(), turnstile: {} });
  assert.equal((await talk.send('hi')).text, C.WORDS.tryShortly);
  assert.equal(refused.posts.length, 1);
  s = guardedServer(on, [[403, { success: false, error: 'Wrong address', code: 'wrong_address' }]]);
  talk = new C.Conversation({ minThinkMs: 0, url: 'u', fetch: s.fetch, storage: memory(), turnstile: fakeGuard() });
  assert.equal((await talk.send('hi')).text, C.WORDS.failed, 'the chat moved: the address is CONFIG.chat.url');
});

test('the human-check plug-in loads Cloudflare\'s script only when a token is asked for, renders once, and resets per question', async () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src/chat/turnstile.js'), 'utf8');
  const added = [], calls = [];
  const fakeTs = {
    render: (el, o) => { calls.push(['render', o.sitekey, o.action, o.execution, o.appearance]); fakeTs.cb = o.callback; return 'w1'; },
    execute: () => { calls.push(['execute']); setTimeout(() => fakeTs.cb('token-' + calls.length), 0); },
    reset: () => calls.push(['reset']), remove: () => calls.push(['remove']),
  };
  const sandbox = { setTimeout, clearTimeout, document: {
    createElement: () => { const el = { style: {}, setAttribute() {} }; return el; },
    head: { appendChild: s => { added.push(s.src); sandbox.turnstile = fakeTs; s.onload(); } },
    body: { appendChild() {} },
  } };
  vm.runInNewContext(src.replace('typeof globalThis !== \'undefined\' ? globalThis : this', 'sandbox'), { sandbox });
  const T = sandbox.GiddyTurnstile;
  assert.equal(added.length, 0, 'nothing loads until a token is needed');
  const a = await T.token({ siteKey: 'k', action: 'ask-giddy' });
  T.reset();
  const b = await T.token({ siteKey: 'k', action: 'ask-giddy' });
  assert.equal(added.length, 1);
  assert.match(added[0], /^https:\/\/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js\?render=explicit$/);
  assert.notEqual(a, b, 'a fresh token each question');
  assert.deepEqual(calls[0], ['render', 'k', 'ask-giddy', 'execute', 'interaction-only']);
  assert.equal(calls.filter(c => c[0] === 'render').length, 1);
  await assert.rejects(T.token({ siteKey: '' }));
});
