// Ask Giddy's kept chats (liquidity/chat/chat-history.js, Madden Jan 2, 2027): only a signed-in account keeps chats; a tab carries its
// chat to the next page; a new visit offers the newest kept chat once; notes are never kept; a full chat starts a new one.
// The file is a browser module in a CommonJS package, so the test loads a copy of it as .mjs. No DOM is needed: it only talks to the
// page's points session (a stand-in here) and sessionStorage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const src = readFileSync(new URL('../liquidity/chat/chat-history.js', import.meta.url), 'utf8');
const dir = mkdtempSync(join(tmpdir(), 'askg-'));
writeFileSync(join(dir, 'chat-history.mjs'), src);
const { createChatKeeper } = await import(join(dir, 'chat-history.mjs'));

function tabStore() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), map: m };
}

/** A stand-in engine behind LiquiditySiteSession.call: /v1/me/chats as src/chatLogs.js answers it. */
function engine({ signedIn = true } = {}) {
  const chats = new Map(); let n = 0; const calls = [];
  const full = new Set();
  const session = {
    signedIn: () => signedIn,
    onChange() {},
    card: null,
    async call(method, path, body) {
      calls.push(`${method} ${path}`);
      if (!signedIn) return { status: 403, body: { error: { code: 'sign_in_needed' } } };
      const id = (/\/v1\/me\/chats\/([^/]+)/.exec(path) || [])[1];
      if (method === 'GET' && path === '/v1/me/chats') return { status: 200, body: { chats: [...chats.values()].reverse().map(({ said, ...c }) => c) } };
      if (method === 'GET' && id) return chats.has(id) ? { status: 200, body: { chat: chats.get(id) } } : { status: 404, body: { error: { code: 'unknown_chat' } } };
      if (method === 'POST' && path === '/v1/me/chats') {
        const c = {
          id: `c_${++n}`,
          place: body.place,
          session: body.session || null,
          title: body.lines[0].text,
          said: body.lines.slice(),
          lines: body.lines.length,
          updatedAt: new Date().toISOString(),
        };
        chats.set(c.id, c); return { status: 201, body: { chat: c } };
      }
      if (method === 'POST' && id && path.endsWith('/lines')) {
        if (full.has(id)) return { status: 409, body: { error: { code: 'chat_full' } } };
        chats.get(id).said.push(...body.lines); return { status: 200, body: { chat: chats.get(id) } };
      }
      if (method === 'POST' && id && path.endsWith('/email')) return body.email === 'me@example.com' ? { status: 200, body: { sent: true } } : {
        status: 400,
        body: { error: { code: 'wrong_email' } },
      };
      if (method === 'DELETE') { if (id) chats.delete(id); else chats.clear(); return { status: 200, body: { removed: 1 } }; }
      return { status: 404, body: { error: { code: 'not_found' } } };
    },
  };
  return { session, chats, calls, full };
}

function page(e, tab = tabStore()) {
  globalThis.sessionStorage = tab;
  globalThis.GiddysShopPoints = undefined;
  globalThis.LiquiditySiteSession = e.session;
  return { keeper: createChatKeeper({ place: 'site' }), tab };
}

const answer = (text) => ({ who: 'giddy', text, at: 1000 });

test('a guest keeps nothing and asks the engine nothing', async () => {
  const e = engine({ signedIn: false });
  const { keeper } = page(e);
  assert.equal(await keeper.resume(), null);
  await keeper.save('hi', answer('Hello!'));
  assert.equal(e.calls.length, 0);
  assert.equal(keeper.offer, null);
});

test('a signed-in tab keeps its chat and the next page of the visit shows it again', async () => {
  const e = engine();
  const one = page(e);
  one.tab.setItem('giddy-chat.session', 'sess_abcdefgh');
  assert.equal(await one.keeper.resume(), null);
  await one.keeper.save('How do I win?', answer('Catch the cards!'));
  await one.keeper.save('Thanks', answer('Any time'));
  assert.equal(e.chats.size, 1, 'one chat for the visit');
  const kept = [...e.chats.values()][0];
  assert.equal(kept.session, 'sess_abcdefgh'); assert.equal(kept.said.length, 4);
  const next = page(e, one.tab);   // the next page of the same tab
  assert.deepEqual((await next.keeper.resume()).map((l) => l.text), ['How do I win?', 'Catch the cards!', 'Thanks', 'Any time']);
});

test("Giddy's notes (resting, offline, errors) are never kept", async () => {
  const e = engine();
  const { keeper } = page(e);
  await keeper.save('hi', { who: 'giddy', text: 'Giddy is resting for today.', note: true });
  await keeper.save('hi', null);
  assert.equal(e.chats.size, 0);
});

test('a new visit offers the newest kept chat once; Restore makes it this tab\u2019s chat and picks up its server session', async () => {
  const e = engine();
  const first = page(e);
  await first.keeper.save('Old question', answer('Old answer'));
  const visit = page(e);   // a new tab: nothing carried over
  assert.equal(await visit.keeper.resume(), null);
  assert.equal(visit.keeper.offer.title, 'Old question');
  const lines = await visit.keeper.use(visit.keeper.offer.id);
  assert.deepEqual(lines.map((l) => l.text), ['Old question', 'Old answer']);
  assert.equal(visit.keeper.offer, null);
  assert.equal(visit.tab.getItem('giddy-chat.offered'), '1');
  const again = page(e, visit.tab);
  assert.equal((await again.keeper.resume()).length, 2, 'the restored chat carries on to the next page');
});

test('Start fresh is asked once a visit; the next answer starts a new chat', async () => {
  const e = engine();
  await page(e).keeper.save('Old', answer('Old answer'));
  const visit = page(e);
  await visit.keeper.resume();
  visit.keeper.answered();
  await visit.keeper.save('New', answer('New answer'));
  assert.equal(e.chats.size, 2);
  const next = page(e, visit.tab);
  assert.equal((await next.keeper.resume())[0].text, 'New');
});

test('a full chat goes on in a new one; a deleted chat is forgotten by the tab', async () => {
  const e = engine();
  const { keeper, tab } = page(e);
  await keeper.save('q1', answer('a1'));
  e.full.add(keeper.current());
  await keeper.save('q2', answer('a2'));
  assert.equal(e.chats.size, 2); assert.equal(keeper.current(), 'c_2');
  await keeper.remove('c_2');
  assert.equal(keeper.current(), null); assert.equal(tab.getItem('giddy-chat.current'), null);
});

test('the transcript: a wrong address is said in plain words', async () => {
  const e = engine();
  const { keeper } = page(e);
  await keeper.save('q', answer('a'));
  await keeper.email(keeper.current(), ' me@example.com ');
  await assert.rejects(keeper.email(keeper.current(), 'other@example.com'), (err) => err.code === 'wrong_email' && /isn't the email you sign in with/.test(err.message));
});

test('in the Shop app the keeper uses the app\u2019s session and counts only an email sign-in', async () => {
  const e = engine();
  globalThis.sessionStorage = tabStore();
  globalThis.LiquiditySiteSession = undefined;
  let me = { apps: [{ provider: 'player-key' }] };
  globalThis.GiddysShopPoints = { call: e.session.call, me: () => me, subscribe() {} };
  const keeper = createChatKeeper({ place: 'site' });
  assert.equal(keeper.account().signedIn, false);
  assert.equal(keeper.signInCard, null);
  me = { apps: [{ provider: 'player-key' }, { provider: 'account' }] };
  assert.equal(keeper.account().signedIn, true);
  await keeper.save('q', answer('a'));
  assert.equal(e.chats.size, 1);
});
