// Checks the admin site's System status, Trivia setup, Control panel and Card gifts server functions, and the trivia import reader, with stand-ins for
// Cloudflare Access and every outside service (nothing is fetched for real).
// Run: node cloudflare/admin-status-trivia.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

// The repo's package.json says CommonJS, but Pages Functions are ES modules: copy them as .mjs, with Access stood in.
const root = mkdtempSync(join(tmpdir(), 'admin-'));
const copy = (from, to, edit = s => s) => { const p = join(root, to); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, edit(readFileSync(new URL(`../${from}`, import.meta.url), 'utf8'))); };
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', s => s.replace(/import \{ accessCheck, adminSiteOf \} from .*;/, "const adminSiteOf = (h) => ({ 'admin.giddys.ca': 'giddys', 'admin.ofidcrypt.com': 'ofidcrypt' })[h] || null; const accessCheck = async (req) => (req.headers.get('x-test-signed-in') ? { ok: true } : { ok: false, status: 401 });"));
copy('assets/js/site/servers.js', 'assets/js/site/servers.mjs');   // the server addresses status-checks.js reads
copy('cloudflare/functions-lib/status-checks.js', 'lib/status-checks.mjs', s => s.replace("'../../assets/js/site/servers.js'", "'../assets/js/site/servers.mjs'"));
copy('functions/admin/api/status.js', 'fn/status.mjs', s => s.replace(/'\.\.\/\.\.\/\.\.\/cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'"));
copy('functions/admin/api/trivia/[[path]].js', 'fn/trivia/trivia.mjs', s => s.replace(/'\.\.\/\.\.\/\.\.\/\.\.\/cloudflare\/functions-lib\/(.+?)\.js'/g, "'../../lib/$1.mjs'"));
copy('functions/admin/api/gifts/[[path]].js', 'fn/gifts/gifts.mjs', s => s.replace(/'\.\.\/\.\.\/\.\.\/\.\.\/cloudflare\/functions-lib\/(.+?)\.js'/g, "'../../lib/$1.mjs'"));
copy('functions/admin/api/players/[[path]].js', 'fn/players/players.mjs', s => s.replace(/'\.\.\/\.\.\/\.\.\/\.\.\/cloudflare\/functions-lib\/(.+?)\.js'/g, "'../../lib/$1.mjs'"));
copy('functions/admin/api/control/[[path]].js', 'fn/control/control.mjs', s => s.replace(/'\.\.\/\.\.\/\.\.\/\.\.\/cloudflare\/functions-lib\/(.+?)\.js'/g, "'../../lib/$1.mjs'"));
const status = await import(join(root, 'fn/status.mjs'));
const control = await import(join(root, 'fn/control/control.mjs'));
const trivia = await import(join(root, 'fn/trivia/trivia.mjs'));
const gifts = await import(join(root, 'fn/gifts/gifts.mjs'));
const players = await import(join(root, 'fn/players/players.mjs'));
const { GROUPS } = await import(join(root, 'lib/status-checks.mjs'));

const ADMIN = 'https://admin.giddys.ca';
const req = (path, { method = 'GET', body, signedIn = true, page } = {}) => new Request(ADMIN + path, { method, body, headers: { ...(signedIn ? { 'x-test-signed-in': '1' } : {}), ...(page ? { [page]: '1', Origin: ADMIN } : {}), 'Content-Type': 'application/json' } });

// ---- trivia: only signed in, only the four routes, changes only from the page, the sign-in passed on to the engine ----
{
  const seen = [];
  globalThis.fetch = async (url, opts) => { seen.push({ url: String(url), method: opts.method, access: opts.headers['X-Panel-Access'], body: opts.body }); return new Response(JSON.stringify({ ok: true }), { status: 200 }); };
  const env = { ENGINE_URL: 'https://engine.example/' };
  assert.equal((await trivia.onRequest({ request: req('/admin/api/trivia', { signedIn: false }), env, params: {} })).status, 401);
  assert.equal((await trivia.onRequest({ request: req('/admin/api/trivia'), env, params: {} })).status, 200);
  assert.equal(seen[0].url, 'https://engine.example/v1/panel/trivia');
  assert.equal((await trivia.onRequest({ request: req('/admin/api/trivia/bank', { method: 'POST', body: '{"quizzes":[]}' }), env, params: { path: ['bank'] } })).status, 403, 'not from the page');
  assert.equal((await trivia.onRequest({ request: req('/admin/api/trivia/bank', { method: 'POST', body: '{"quizzes":[]}', page: 'X-Trivia-Panel' }), env, params: { path: ['bank'] } })).status, 200);
  assert.equal(seen[1].url, 'https://engine.example/v1/panel/trivia/bank'); assert.equal(seen[1].body, '{"quizzes":[]}');
  assert.equal((await trivia.onRequest({ request: req('/admin/api/trivia/keys', { method: 'POST', body: '{}', page: 'X-Trivia-Panel' }), env, params: { path: ['keys'] } })).status, 404);
  assert.equal((await trivia.onRequest({ request: new Request('https://giddys.ca/admin/api/trivia', { headers: { 'x-test-signed-in': '1' } }), env, params: {} })).status, 404, 'admin host only');
  assert.equal((await trivia.onRequest({ request: req('/admin/api/trivia/settings', { method: 'PATCH', body: 'nope', page: 'X-Trivia-Panel' }), env, params: { path: ['settings'] } })).status, 400);
}

// ---- control panel (moved onto the shared helpers): same four routes, same checks ----
{
  const seen = [];
  globalThis.fetch = async (url, opts) => { seen.push({ url: String(url), method: opts.method, body: opts.body }); return new Response('{"ok":true}', { status: 200 }); };
  const env = { ENGINE_URL: 'https://engine.example' };
  assert.equal((await control.onRequest({ request: req('/admin/api/control', { signedIn: false }), env, params: {} })).status, 401);
  assert.equal((await control.onRequest({ request: req('/admin/api/control'), env, params: {} })).status, 200);
  assert.equal(seen[0].url, 'https://engine.example/v1/panel');
  assert.equal((await control.onRequest({ request: req('/admin/api/control/switches', { method: 'PATCH', body: '{"testOneIn":3}' }), env, params: { path: ['switches'] } })).status, 403);
  assert.equal((await control.onRequest({ request: req('/admin/api/control/switches', { method: 'PATCH', body: '{"testOneIn":3}', page: 'X-Control-Panel' }), env, params: { path: ['switches'] } })).status, 200);
  assert.equal(seen[1].url, 'https://engine.example/v1/panel/switches');
  assert.equal((await control.onRequest({ request: req('/admin/api/control/testers/p_abcdefgh1234', { method: 'DELETE', page: 'X-Control-Panel' }), env, params: { path: ['testers', 'p_abcdefgh1234'] } })).status, 200);
  assert.equal((await control.onRequest({ request: req('/admin/api/control/testers/bad', { method: 'DELETE', page: 'X-Control-Panel' }), env, params: { path: ['testers', 'bad'] } })).status, 404);
  assert.equal((await control.onRequest({ request: req('/admin/api/control/switches', { method: 'PATCH', body: 'x'.repeat(5000), page: 'X-Control-Panel' }), env, params: { path: ['switches'] } })).status, 413);
}

// ---- card gifts: only signed in, only the four routes, changes only from the page, the search passed on safely ----
{
  const seen = [];
  globalThis.fetch = async (url, opts) => { seen.push({ url: String(url), method: opts.method, body: opts.body }); return new Response('{"ok":true}', { status: 200 }); };
  const env = { ENGINE_URL: 'https://engine.example' };
  const GIFT = '1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b';
  assert.equal((await gifts.onRequest({ request: req('/admin/api/gifts', { signedIn: false }), env, params: {} })).status, 401);
  assert.equal((await gifts.onRequest({ request: req('/admin/api/gifts'), env, params: {} })).status, 200);
  assert.equal(seen[0].url, 'https://engine.example/v1/panel/gifts');
  assert.equal((await gifts.onRequest({ request: req('/admin/api/gifts/players?find=disco'), env, params: { path: ['players'] } })).status, 404, 'players come from /admin/api/players');
  const body = '{"playerId":"p_abcdefgh1234","card":"hero-giddy","message":"Hi"}';
  assert.equal((await gifts.onRequest({ request: req('/admin/api/gifts', { method: 'POST', body }), env, params: {} })).status, 403, 'not from the page');
  assert.equal((await gifts.onRequest({ request: req('/admin/api/gifts', { method: 'POST', body, page: 'X-Gifts-Panel' }), env, params: {} })).status, 200);
  assert.equal(seen[1].url, 'https://engine.example/v1/panel/gifts'); assert.equal(seen[1].body, body);
  assert.equal((await gifts.onRequest({ request: req('/admin/api/gifts', { method: 'POST', body: 'x'.repeat(5000), page: 'X-Gifts-Panel' }), env, params: {} })).status, 413);
  assert.equal((await gifts.onRequest({ request: req(`/admin/api/gifts/${GIFT}`, { method: 'DELETE', page: 'X-Gifts-Panel' }), env, params: { path: [GIFT] } })).status, 200);
  assert.equal(seen[2].url, `https://engine.example/v1/panel/gifts/${GIFT}`); assert.equal(seen[2].method, 'DELETE');
  assert.equal((await gifts.onRequest({ request: req('/admin/api/gifts/..%2Fswitches', { method: 'DELETE', page: 'X-Gifts-Panel' }), env, params: { path: ['../switches'] } })).status, 404, 'only a gift id');
  assert.equal((await gifts.onRequest({ request: req(`/admin/api/gifts/${GIFT}`, { method: 'PATCH', body: '{}', page: 'X-Gifts-Panel' }), env, params: { path: [GIFT] } })).status, 404, 'no other changes');
  assert.equal((await gifts.onRequest({ request: new Request('https://giddys.ca/admin/api/gifts', { headers: { 'x-test-signed-in': '1' } }), env, params: {} })).status, 404, 'admin host only');
  assert.equal(seen.length, 3, 'nothing refused reached the engine');
}

// ---- players: read only, the search and page passed on and nothing else ----
{
  const seen = [];
  globalThis.fetch = async (url, opts) => { seen.push({ url: String(url), method: opts.method }); return new Response('{"players":[]}', { status: 200 }); };
  const env = { ENGINE_URL: 'https://engine.example' };
  assert.equal((await players.onRequest({ request: req('/admin/api/players', { signedIn: false }), env, params: {} })).status, 401);
  assert.equal((await players.onRequest({ request: req('/admin/api/players'), env, params: {} })).status, 200);
  assert.equal(seen[0].url, 'https://engine.example/v1/panel/players');
  await players.onRequest({ request: req('/admin/api/players?find=disc&page=2&x=1'), env, params: {} });
  assert.equal(seen[1].url, 'https://engine.example/v1/panel/players?find=disc&page=2', 'only find and page go on');
  await players.onRequest({ request: req('/admin/api/players?find=d&page=-3'), env, params: {} });
  assert.equal(seen[2].url, 'https://engine.example/v1/panel/players', 'one letter and a bad page: the first page of everyone');
  assert.equal((await players.onRequest({ request: req('/admin/api/players', { method: 'POST', body: '{}', page: 'X-Players-Panel' }), env, params: {} })).status, 404, 'read only');
  assert.equal((await players.onRequest({ request: req('/admin/api/players/p_abcdefgh1234'), env, params: { path: ['p_abcdefgh1234'] } })).status, 404);
  assert.equal(seen.length, 3);
}

// ---- status: every check runs, keys needed are named, key values never leave ----
{
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.endsWith('/api/health')) return new Response(JSON.stringify({ status: 'ok', commit: 'abc1234def', uptimeSec: 7200, parts: { telegram: { polling: true }, trivia: { source: 'panel', questions: 52, points: true } } }));
    if (u.endsWith('/health')) return new Response(JSON.stringify({ ok: true, db: 'ok', version: '0.1.0' }));
    if (u.endsWith('/api/solana-health')) return new Response(JSON.stringify({ status: 'ok' }));
    if (u.includes('expb.fun')) return new Response('down', { status: 522 });
    if (u.includes('/cdn-cgi/access/certs')) return new Response('{"keys":[]}');
    return new Response('<html>', { status: 200 });
  };
  const env = { MEDIA: { list: async () => ({ objects: [{}] }) }, ACCESS_TEAM_DOMAIN: 'giddys.cloudflareaccess.com', CODEMAGIC_TOKEN: '' };
  const r = await status.onRequest({ request: req('/admin/api/status'), env });
  assert.equal(r.status, 200);
  const j = await r.json();
  const all = j.groups.flatMap(g => g.items);
  const find = n => all.find(x => x.name.startsWith(n));
  assert.equal(find('giddys.ca').state, 'up');
  assert.equal(find('expb.fun').state, 'down');
  assert.match(find("Giddy's bot").detail, /commit abc1234 · up 2 h · Telegram: polling · trivia from panel \(52 questions, points on\)/);
  assert.match(find('Points engine').detail, /database ok/);
  assert.equal(find('R2 giddys-media').state, 'up');
  assert.equal(find('Pages deploys').state, 'key');
  assert.equal(find('Codemagic').state, 'key');
  assert.equal(find('Deploys of every Railway service').state, 'key');
  assert.deepEqual(j.keys.map(k => [k.env, k.set]), [['CF_STATUS_TOKEN', false], ['RAILWAY_STATUS_TOKEN', false], ['CODEMAGIC_TOKEN', false]]);
  const withKey = await (await status.onRequest({ request: req('/admin/api/status'), env: { ...env, CODEMAGIC_TOKEN: 'secret-value-xyz' } })).text();
  assert.ok(!withKey.includes('secret-value-xyz'), 'a key value never reaches the page');
  assert.ok(GROUPS.flatMap(g => g.checks).length + 14 <= 50, 'under the 50 outside requests a Pages function may make');
  assert.equal((await status.onRequest({ request: req('/admin/api/status', { signedIn: false }), env })).status, 401);
}

// ---- the trivia import reader ----
{
  const src = readFileSync(new URL('../admin/trivia-import.js', import.meta.url), 'utf8');
  const ctx = {}; new Function('globalThis', src.replace(/typeof window !== 'undefined' \? window : globalThis/, 'globalThis'))(ctx);
  const { parse } = ctx.TriviaImport;
  const csv = parse('question,right,w1,w2,w3,note\nHow many catches win?, 30, 15, 50, 20, Catch 30.\n"Which coin, gold or silver, is CADG?",Gold,Silver,Bronze,Copper\nGIDDY is a stablecoin.,True\nBroken line,only two\n');
  assert.deepEqual(csv.questions.map(q => q.choices), [['30', '15', '50', '20'], ['Gold', 'Silver', 'Bronze', 'Copper'], ['True', 'False']]);
  assert.equal(csv.questions[1].q, 'Which coin, gold or silver, is CADG?');
  assert.equal(csv.skipped, 1);
  const bot = JSON.parse(readFileSync(new URL('../admin/trivia-import.js', import.meta.url), 'utf8').length ? '{"questions":[{"id":"bl001","q":"How many?","choices":["30","15","50","20"],"note":"n"}]}' : '{}');
  assert.equal(parse(JSON.stringify(bot)).questions.length, 1);
  assert.equal(parse(JSON.stringify({ quizzes: [{ questions: [{ q: 'A?', choices: ['False', 'True'] }] }] })).questions[0].choices[0], 'False');
  assert.match(parse('{bad').error, /mistake/);
}
console.log('admin status + trivia + control + gifts + players: all checks passed');
