// Checks the blog suggestions queue's server side (functions/admin/api/suggestions) with stand-ins for Cloudflare Access, the points
// engine and GitHub: the locks and the reviewer list, and that an approved idea becomes a draft post with the reader's words kept as
// plain text and without their name. Run: node cloudflare/blog-suggestions.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Pages Functions are ES modules; the repo's package.json says CommonJS, so copy them into a folder that says ESM.
const TMP = mkdtempSync(join(tmpdir(), 'blog-suggestions-'));
writeFileSync(join(TMP, 'package.json'), '{"type":"module"}');
for (const rel of ['functions/_middleware.js', 'cloudflare/page-homes.mjs', 'cloudflare/app-links.mjs', 'cloudflare/store-seo.mjs', 'functions/admin/api/suggestions/[[path]].js', 'cloudflare/functions-lib/admin-api.js', 'cloudflare/functions-lib/github.js', 'cloudflare/functions-lib/blog-posts.js', 'cloudflare/functions-lib/blog-drafts.js', 'blog/src/render.mjs', 'blog/src/banners.mjs', 'learn/src/markdown.mjs', 'learn/src/appbar.mjs', 'learn/src/assets.mjs', 'brands/ofidcrypt/footer.mjs', 'liquidity/share.mjs']) {
  mkdirSync(dirname(join(TMP, rel)), { recursive: true });
  writeFileSync(join(TMP, rel), readFileSync(join(ROOT, rel)));
}
const fn = await import(join(TMP, 'functions/admin/api/suggestions/[[path]].js'));
const { parsePost, body: render } = await import(join(TMP, 'blog/src/render.mjs'));

// ---------- Cloudflare Access stand-in ----------
const TEAM = 'giddys.cloudflareaccess.com';
const AUD = 'aud-suggestions-test';
const keys = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'k1', alg: 'RS256' };
const b64u = (bytes) => Buffer.from(bytes).toString('base64url');
async function token(email) {
  const head = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1' }));
  const claims = b64u(JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, exp: Math.floor(Date.now() / 1000) + 600, email }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, new TextEncoder().encode(`${head}.${claims}`));
  return `${head}.${claims}.${b64u(new Uint8Array(sig))}`;
}
const OWNER = await token('owner@example.com');
const HELPER = await token('helper@example.com');

// ---------- the points engine and GitHub stand-ins ----------
const ENGINE = 'https://engine.test';
const queue = new Map([['s_idea123', {
  id: 's_idea123', title: 'Emote cards: which one is rarest?', text: 'I love the **Cheeky** card [click](javascript:alert(1)) <script>x()</script>\n![x](https://evil.example/a.webp)',
  brand: 'giddys', link: 'https://giddys.ca/blinko', status: 'pending', author: 'Reader Name', ending: 'AB12', playerId: 'p_reader000001',
}]]);
const decided = [];
const files = new Map();
const commits = [];
const held = new Map();   // the engine's drafts waiting for approval (src/blogDrafts.js there)
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  if (url.host === TEAM) return reply(200, { keys: [jwk] });
  if (url.origin === ENGINE) {
    assert.equal(init.headers['X-Panel-Key'], 'panel-test-key', 'the engine call carries the panel key');
    const dm = url.pathname.match(/^\/v1\/panel\/blog-drafts\/([a-z0-9-]+)$/);
    if (dm) {
      if ((init.method || 'GET') === 'GET') return held.has(dm[1]) ? reply(200, { draft: held.get(dm[1]) }) : reply(404, { error: { message: 'no draft' } });
      const b = JSON.parse(init.body);
      held.set(dm[1], { slug: dm[1], title: b.title, meta: b.meta, md: b.md, source: b.source, status: 'waiting' });
      return reply(200, { draft: held.get(dm[1]) });
    }
    const m = url.pathname.match(/^\/v1\/panel\/suggestions(?:\/([^/]+))?(\/decide)?$/);
    if (!m) return reply(404, { error: { code: 'not_found' } });
    if (!m[1]) return reply(
      200,
      { suggestions: [...queue.values()].filter((s) => url.searchParams.get('status') === 'all' || s.status === url.searchParams.get('status')), counts: { pending: 1 } },
    );
    const s = queue.get(m[1]);
    if (!s) return reply(404, { error: { code: 'unknown_suggestion', message: 'no such suggestion' } });
    if (!m[2]) return reply(200, { suggestion: s });
    const b = JSON.parse(init.body);
    decided.push(b);
    if (s.status !== 'pending') return reply(409, { error: { code: 'not_waiting', message: `this suggestion is already ${s.status}` } });
    Object.assign(s, { status: b.decision, draftSlug: b.draftSlug || null, note: b.note || null });
    return reply(200, { suggestion: s, counts: {} });
  }
  if (url.host === 'api.github.com') {
    const m = url.pathname.match(/^\/repos\/OFiDCrypt\/ofidcrypt\.github\.io\/contents\/(.+)$/);
    const path = decodeURIComponent(m[1]);
    const f = files.get(path);
    if ((init.method || 'GET') === 'GET') return f ? reply(200, { content: Buffer.from(f).toString('base64'), sha: 'x' }) : reply(404, {});
    const b = JSON.parse(init.body);
    assert.equal(b.branch, 'redesign');
    if (f) return reply(422, { message: 'exists' });
    files.set(path, Buffer.from(b.content, 'base64').toString('utf8'));
    commits.push(b.message);
    return reply(201, { content: { sha: 'n' }, commit: { sha: 'c' } });
  }
  return realFetch(input, init);
};

const ENV = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ENGINE_URL: ENGINE, PANEL_KEY: 'panel-test-key', BLOG_GITHUB_TOKEN: 'gh' };
async function call(path, { method = 'GET', body, env = ENV, jwt = OWNER, page = true, host = 'admin.giddys.ca' } = {}) {
  const h = { 'Cf-Access-Jwt-Assertion': jwt };
  if (method !== 'GET' && page) Object.assign(h, { Origin: `https://${host}`, 'X-Suggestions-Panel': '1', 'Content-Type': 'application/json' });
  const request = new Request(`https://${host}/admin/api/suggestions/${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await fn.onRequest({ request, env, params: { path: path.split('?')[0].split('/').filter(Boolean) } });
  return { status: res.status, data: await res.json() };
}

// ---------- locks ----------
assert.equal((await call('', { host: 'giddys.ca' })).status, 404, 'only on admin.giddys.ca');
assert.equal((await call('', { jwt: '' })).status, 403, 'needs the Access sign-in');
assert.equal((await call('s_idea123/approve', { method: 'POST', body: {}, page: false })).status, 403, 'changes only from the page');
assert.equal((await call('', { env: { ...ENV, BLOG_REVIEWERS: 'owner@example.com' }, jwt: HELPER })).status, 403, 'BLOG_REVIEWERS keeps others out, reading too');
assert.equal((await call('', { env: { ...ENV, BLOG_REVIEWERS: 'Owner@Example.com, x@y.z' } })).status, 200, 'an appointed reviewer gets in');
assert.equal((await call('')).status, 200, 'no list: anyone the admin site lets in');
assert.equal((await call('../etc')).status, 404);
assert.equal(fn.reviewers({}), null);

// ---------- the queue ----------
const q = await call('?status=pending');
assert.deepEqual(q.data.suggestions.map((s) => s.id), ['s_idea123']);

// ---------- approve: a draft post, the reader's words as plain text, no name ----------
const ok = await call('s_idea123/approve', { method: 'POST', body: { title: 'Which emote card is the rarest?', slug: 'which-emote-card-is-the-rarest' } });
assert.equal(ok.status, 200, JSON.stringify(ok.data));
assert.equal(ok.data.draft.slug, 'which-emote-card-is-the-rarest');
const d = held.get('which-emote-card-is-the-rarest');
assert.ok(d, 'the draft waits in the engine');
assert.ok(!files.has('blog/content/which-emote-card-is-the-rarest.md'), 'not in the public repo');
assert.equal(commits.length, 0, 'no commit');
assert.equal(d.source, 'suggestion');
const post = { meta: d.meta, md: d.md };
const text = JSON.stringify(d);
assert.equal(post.meta.published, 'false', 'saved as a draft');
assert.equal(post.meta.suggestion, 's_idea123');
assert.equal(post.meta.brands, 'giddys');
assert.doesNotMatch(text, /Reader Name/, "the reader's name stays out of the draft");
const html = render(post.md).html;
assert.doesNotMatch(html, /<a |<script|<img|<strong>|href=|src=/, 'no link, picture, bold or script from what the reader typed');
assert.match(html, /\*\*Cheeky\*\*/, 'their marks are shown as typed');
assert.match(html, /&lt;script&gt;/);
assert.match(post.md, /Link the reader sent \(check it before linking\): https:\/\/giddys\.ca\/blinko/);
assert.deepEqual(decided.at(-1), { decision: 'approved', draftSlug: 'which-emote-card-is-the-rarest' });
// decided once
assert.equal((await call('s_idea123/approve', { method: 'POST', body: {} })).status, 409);

// a second press after the engine missed the first answer: the draft is found, not made twice
queue.set('s_again99', { ...queue.get('s_idea123'), id: 's_again99', status: 'pending' });
held.set('again', { slug: 'again', title: 'Again', meta: { title: 'Again', suggestion: 's_again99' }, md: 'Hi', source: 'suggestion', status: 'waiting' });
const again = await call('s_again99/approve', { method: 'POST', body: { slug: 'again' } });
assert.equal(again.status, 200); assert.equal(held.get('again').md, 'Hi', 'the draft is not made twice');
// another suggestion's draft at that address, or a post in the repo: refused
queue.set('s_clash999', { ...queue.get('s_idea123'), id: 's_clash999', status: 'pending' });
assert.equal((await call('s_clash999/approve', { method: 'POST', body: { slug: 'again' } })).status, 409);
files.set('blog/content/taken.md', '---\ntitle: Taken\ndescription: d\ndate: 2026-12-28\n---\n\nHi');
assert.equal((await call('s_clash999/approve', { method: 'POST', body: { slug: 'taken' } })).status, 409);
assert.match((await call('s_clash999/approve', { method: 'POST', body: { slug: 'suggest' } })).data.error, /address/, "the Suggest page's address is kept");

// ---------- say no, with a note ----------
const no = await call('s_clash999/reject', { method: 'POST', body: { note: 'We wrote about this last week.' } });
assert.equal(no.status, 200);
assert.deepEqual(decided.at(-1), { decision: 'rejected', note: 'We wrote about this last week.' });

console.log('blog suggestions: locks, reviewer list, queue, approve as a waiting draft off the repo (plain text, no name), retry and say no pass');
