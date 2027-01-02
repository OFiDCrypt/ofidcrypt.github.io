// Checks the blog editor's server side (functions/admin/api/blog) with stand-ins for Cloudflare Access, GitHub, R2
// and the live blog, plus the editor's own helpers (admin/blog-editor.js). Run: node cloudflare/blog-editor.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// The repo's package.json says CommonJS, but Pages Functions are ES modules: copy them into a folder that says ESM.
const TMP = mkdtempSync(join(tmpdir(), 'blog-editor-'));
writeFileSync(join(TMP, 'package.json'), '{"type":"module"}');
for (const rel of ['functions/_middleware.js', 'cloudflare/page-homes.mjs', 'cloudflare/app-links.mjs', 'cloudflare/store-seo.mjs', 'functions/admin/api/blog/[[path]].js', 'cloudflare/functions-lib/github.js', 'cloudflare/functions-lib/blog-posts.js', 'cloudflare/functions-lib/blog-drafts.js', 'cloudflare/functions-lib/admin-api.js', 'blog/src/render.mjs', 'blog/src/banners.mjs', 'learn/src/markdown.mjs', 'learn/src/appbar.mjs', 'learn/src/assets.mjs', 'brands/ofidcrypt/footer.mjs', 'liquidity/share.mjs', 'admin/blog-editor.js', 'admin/blog-list.js', 'admin/share-card.js']) {
  mkdirSync(dirname(join(TMP, rel)), { recursive: true });
  writeFileSync(join(TMP, rel), readFileSync(join(ROOT, rel)));
}
const fn = await import(join(TMP, 'functions/admin/api/blog/[[path]].js'));
const editor = await import(join(TMP, 'admin/blog-editor.js'));
const bl = await import(join(TMP, 'admin/blog-list.js'));
const { parsePost, rev, site, sortPosts, isPublished } = await import(join(TMP, 'blog/src/render.mjs'));

// ---------- Cloudflare Access stand-in: a real RS256 sign-in token ----------
const TEAM = 'giddys.cloudflareaccess.com';
const AUD = 'aud-blog-test';
const keys = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'k1', alg: 'RS256' };
const b64u = (bytes) => Buffer.from(bytes).toString('base64url');
async function token(claims) {
  const head = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1' }));
  const body = b64u(JSON.stringify(claims));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64u(new Uint8Array(sig))}`;
}
const GOOD = await token({ aud: [AUD], iss: `https://${TEAM}`, exp: Math.floor(Date.now() / 1000) + 600, email: 'owner@example.com' });

// ---------- GitHub stand-in: the real blog/content files on a pretend branch ----------
const files = new Map();
for (const f of readdirSync(join(ROOT, 'blog/content'))) files.set(`blog/content/${f}`, { text: readFileSync(join(ROOT, 'blog/content', f), 'utf8'), sha: 'sha-' + f });
let shaN = 0;
const commits = [];
const live = new Map();
const held = new Map();   // the engine stand-in's drafts
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const reply = (status, data) => new Response(data === undefined ? null : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  if (url.host === TEAM && url.pathname === '/cdn-cgi/access/certs') return reply(200, { keys: [jwk] });
  if (url.host === 'api.github.com') {
    assert.equal(init.headers.Authorization, 'Bearer gh-test-token');
    if (url.pathname === '/graphql') {
      const { variables } = JSON.parse(init.body);
      assert.equal(variables.expr, 'redesign:blog/content');
      const entries = [...files].filter(([p]) => p.startsWith('blog/content/')).map(([p, f]) => ({ name: p.slice(13), object: { text: f.text } }));
      return reply(200, { data: { repository: { object: { entries } } } });
    }
    const m = url.pathname.match(/^\/repos\/OFiDCrypt\/ofidcrypt\.github\.io\/contents\/(.+)$/);
    if (m) {
      const path = decodeURIComponent(m[1]);
      const f = files.get(path);
      if ((init.method || 'GET') === 'GET') {
        assert.equal(url.searchParams.get('ref'), 'redesign');
        return f ? reply(200, { content: Buffer.from(f.text).toString('base64'), sha: f.sha }) : reply(404, { message: 'Not Found' });
      }
      const body = JSON.parse(init.body);
      assert.equal(body.branch, 'redesign');
      if (f && body.sha !== f.sha) return reply(f && !body.sha ? 422 : 409, { message: 'sha' });
      if (!f && body.sha) return reply(404, { message: 'Not Found' });
      const text = Buffer.from(body.content, 'base64').toString('utf8');
      const sha = 'new-sha-' + ++shaN;
      files.set(path, { text, sha });
      commits.push({ path, message: body.message });
      return reply(f ? 200 : 201, { content: { sha }, commit: { sha: 'c' + shaN } });
    }
    return reply(404, {});
  }
  // The points engine's drafts routes (src/blogDrafts.js there), as a stand-in: held drafts live here, not in the repo.
  if (url.host === 'engine.test') {
    assert.equal(init.headers['X-Panel-Access'], GOOD, 'the reviewer\'s own sign-in goes to the engine');
    const m = url.pathname.match(/^\/v1\/panel\/blog-drafts(?:\/([a-z0-9-]+))?(?:\/(decide))?$/);
    if (!m) return reply(404, { error: { message: 'no route' } });
    const [, slug, decide] = m;
    const method = init.method || 'GET';
    if (!slug) return reply(200, { drafts: [...held.values()].map(({ md: _, ...d }) => d), counts: {} });
    const d = held.get(slug);
    if (!decide && method === 'GET') return d ? reply(200, { draft: d }) : reply(404, { error: { message: 'no draft' } });
    if (!decide && method === 'POST') {
      const b = JSON.parse(init.body);
      held.set(
        slug,
        { slug, title: b.title, meta: b.meta, md: b.md, source: b.source, status: 'waiting', note: d?.note || null, updatedAt: new Date().toISOString() },
      );
      return reply(200, { draft: held.get(slug) });
    }
    if (!decide && method === 'DELETE') {
      if (!d || d.status === 'approved') return reply(409, { error: { message: 'no' } });
      held.delete(slug);
      return reply(200, { deleted: slug });
    }
    const b = JSON.parse(init.body);
    if (!d || (b.decision === 'sent_back' && d.status !== 'waiting') || d.status === 'approved') return reply(409, { error: { message: `this draft is already ${d?.status}` } });
    Object.assign(d, { status: b.decision, note: b.note || d.note, ...(b.decision === 'approved' ? { md: '' } : {}) });
    return reply(200, { draft: d });
  }
  if (url.host === 'blog.ofidcrypt.com') {
    const html = live.get(url.pathname.slice(1));
    return html ? new Response(html, { status: 200, headers: { 'Content-Type': 'text/html' } }) : new Response('nf', { status: 404 });
  }
  return realFetch(input, init);
};

// ---------- R2 stand-in ----------
const bucket = new Map();
const MEDIA = {
  async put(key, body, opts) {
    const bytes = new Uint8Array(await new Response(body).arrayBuffer());
    bucket.set(key, { bytes, opts });
    return { key, size: bytes.length };
  },
  async delete(key) { bucket.delete(key); },
};

const ENV = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, BLOG_GITHUB_TOKEN: 'gh-test-token', MEDIA, ENGINE_URL: 'https://engine.test', PANEL_KEY: 'panel-test' };
const ORIGIN = 'https://admin.giddys.ca';
async function call(path, { method = 'GET', body, headers = {}, env = ENV, host = 'admin.giddys.ca', jwt = GOOD, raw = false } = {}) {
  const h = { 'Cf-Access-Jwt-Assertion': jwt, ...headers };
  if (method !== 'GET') Object.assign(h, { Origin: `https://${host}`, 'X-Blog-Editor': '1' }, headers);
  if (body !== undefined && !raw) h['Content-Type'] = 'application/json';
  const request = new Request(`https://${host}/admin/api/blog/${path}`, { method, headers: h, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
  const res = await fn.onRequest({ request, env, params: { path: path.split('?')[0].split('/') } });
  const type = res.headers.get('Content-Type') || '';
  return { status: res.status, data: type.includes('json') ? await res.json() : await res.text(), res };
}

// ---------- the locks ----------
assert.equal((await call('posts', { host: 'giddys.ca' })).status, 404, 'only on admin.giddys.ca');
assert.equal((await call('posts', { jwt: '' })).status, 403, 'needs the Access sign-in');
assert.equal((await call('posts', { jwt: await token({ aud: ['other'], iss: `https://${TEAM}`, exp: Math.floor(Date.now() / 1000) + 600 }) })).status, 403, 'sign-in for another app');
assert.equal((await call('posts', { env: { ...ENV, ACCESS_AUD: '' } })).status, 503, 'fails closed when Access is not set up');
assert.equal((await call('posts', { env: { ...ENV, ADMIN_EMAILS: 'someone@else.com' } })).status, 403, 'ADMIN_EMAILS narrows it further');
assert.equal((await call('posts/x', { method: 'PUT', body: {}, headers: { Origin: 'https://evil.example' } })).status, 403, 'changes only from admin.giddys.ca');
assert.equal((await call('posts/x', { method: 'PUT', body: {}, headers: { 'X-Blog-Editor': '' } })).status, 403, 'changes only from the editor');
assert.equal((await call('posts', { env: { ...ENV, BLOG_GITHUB_TOKEN: '' } })).status, 503, 'says when the GitHub secret is missing');
assert.match((await call('posts', { env: { ...ENV, BLOG_GITHUB_TOKEN: '' } })).data.error, /BLOG_GITHUB_TOKEN/);

// ---------- list and open ----------
const list = await call('posts');
assert.equal(list.status, 200);
assert.equal(list.data.posts.length, files.size);
assert.equal(list.data.branch, 'redesign');
assert.ok(list.data.posts[0].date >= list.data.posts.at(-1).date, 'newest first');
const one = await call('posts/readme-welcome');
assert.equal(one.status, 200);
assert.equal(one.data.sha, 'sha-readme-welcome.md');
assert.equal(one.data.meta.date, '2026-06-11');
assert.equal((await call('posts/no-such-post')).status, 404);

// ---------- a new post ----------
const meta = { title: 'Test post <b>from</b> the editor', description: 'A test.', date: '2026-12-19', time: '23:58', zone: '-07:00', zonename: 'MST', thumb: 'https://media.giddys.ca/ofidcrypt/blog/2026/12/0123456789-pic-sm.webp' };
const md = '## Heading\nFirst line\n\n> A quote\n\n- one\n- **two**\n\n![A picture](https://media.giddys.ca/ofidcrypt/blog/2026/12/0123456789-pic.webp)\n\n![](https://media.giddys.ca/ofidcrypt/blog/2026/12/0123456789-clip.mp4 "https://media.giddys.ca/ofidcrypt/blog/2026/12/0123456789-clip-cover.webp")';
const saved = await call('posts/test-post-from-the-editor', { method: 'PUT', body: { meta, md, sha: null } });
assert.equal(saved.status, 200, JSON.stringify(saved.data));
const file = files.get('blog/content/test-post-from-the-editor.md');
const parsed = parsePost(file.text, 'test-post-from-the-editor');
assert.equal(parsed.meta.title, meta.title);
assert.equal(parsed.meta.time, '23:58');
assert.equal(parsed.md, md);
assert.equal(saved.data.rev, rev(parsed), 'the editor gets the fingerprint the page will carry');
assert.match(commits.at(-1).message, /^Blog: new post "Test post <b>from<\/b> the editor" \(test-post-from-the-editor\)/);
// Same address again, without the sha: refused
assert.equal((await call('posts/test-post-from-the-editor', { method: 'PUT', body: { meta, md, sha: null } })).status, 409);
assert.equal((await call('posts/readme-welcome', { method: 'PUT', body: { meta, md } })).status, 409, "can't overwrite an old post by accident");
// Stale sha: refused
assert.equal((await call('posts/test-post-from-the-editor', { method: 'PUT', body: { meta, md, sha: 'old' } })).status, 409);
// Bad input
assert.equal((await call('posts/Bad_Address', { method: 'PUT', body: { meta, md } })).status, 404);
assert.match((await call('posts/x', { method: 'PUT', body: { meta: { ...meta, title: '' }, md } })).data.error, /title/);
assert.match((await call('posts/x', { method: 'PUT', body: { meta: { ...meta, image: 'javascript:alert(1)' }, md } })).data.error, /cover/);
assert.match((await call('posts/index', { method: 'PUT', body: { meta, md } })).data.error, /address/);
assert.match((await call('posts/suggest', { method: 'PUT', body: { meta, md } })).data.error, /address/, 'the Suggest a post page keeps its address');
const dmeta = { ...meta, date: '2026-11-02', time: '10:00' };   // another day, so the build checks below keep their order
// A new draft (Save as draft): kept in the engine, not in the public repo, and listed as waiting with its brand
const before = commits.length;
const draftSaved = await call('posts/a-new-draft', { method: 'PUT', body: { meta: { ...dmeta, published: 'false', brands: 'giddys', tags: 'Blinko' }, md, sha: null } });
assert.equal(draftSaved.status, 200, JSON.stringify(draftSaved.data));
assert.equal(draftSaved.data.held, true);
assert.equal(commits.length, before, 'a new draft makes no commit');
assert.ok(!files.has('blog/content/a-new-draft.md'), 'and no file in the repo');
const listed = (await call('posts')).data.posts.find((p) => p.slug === 'a-new-draft');
assert.deepEqual([listed.published, listed.held, listed.review, listed.brands, listed.tags], [false, true, 'waiting', 'giddys', 'Blinko']);
const openHeld = await call('posts/a-new-draft?held=1');
assert.equal(openHeld.status, 200);
assert.equal(openHeld.data.md, md);
assert.equal(openHeld.data.meta.published, 'false');
assert.equal(openHeld.data.sha, null);
assert.equal((await call('posts/no-such-draft?held=1')).status, 404);
// Saving it again updates the engine copy; the repo still has nothing
assert.equal((await call('posts/a-new-draft', { method: 'PUT', body: { meta: { ...dmeta, published: 'false', brands: 'giddys' }, md: md + '\n\nMore.', sha: null } })).status, 200);
assert.equal(commits.length, before);
// Send back, with a note: it stays off the blog and out of the Waiting list
const back = await call('drafts/a-new-draft/send-back', { method: 'POST', body: { note: 'Add the Trip Sheet part' } });
assert.equal(back.status, 200, JSON.stringify(back.data));
assert.equal((await call('posts')).data.posts.find((p) => p.slug === 'a-new-draft').review, 'sent_back');
assert.equal((await call('posts')).data.posts.find((p) => p.slug === 'a-new-draft').note, 'Add the Trip Sheet part');
assert.equal((await call('drafts/a-new-draft/send-back', { method: 'POST', body: {} })).status, 400, 'sent back once');
// Approve and publish: committed as a published post, then the engine marks it approved
const approved = await call('drafts/a-new-draft/approve', { method: 'POST', body: {} });
assert.equal(approved.status, 200, JSON.stringify(approved.data));
assert.equal(approved.data.marked, true);
const pub = parsePost(files.get('blog/content/a-new-draft.md').text, 'a-new-draft');
assert.equal(pub.meta.published, undefined, 'published, with no published: false line');
assert.equal(pub.meta.brands, 'giddys');
assert.match(commits.at(-1).message, /^Blog: new post .*\n\nApproved and published/);
assert.equal(held.get('a-new-draft').status, 'approved');
assert.equal((await call('posts')).data.posts.filter((p) => p.slug === 'a-new-draft').length, 1, 'listed once, as the published post');
assert.equal((await call('drafts/a-new-draft/approve', { method: 'POST', body: {} })).status, 404, 'approved once');
// A draft at an address a post already has can't be approved over it
held.set('readme-welcome', { slug: 'readme-welcome', title: 'x', meta: { ...meta }, md, source: 'editor', status: 'waiting' });
assert.equal((await call('drafts/readme-welcome/approve', { method: 'POST', body: {} })).status, 409);
held.delete('readme-welcome');
// Drop a draft
await call('posts/drop-this-draft', { method: 'PUT', body: { meta: { ...dmeta, published: 'false' }, md, sha: null } });
assert.equal((await call('drafts/drop-this-draft', { method: 'DELETE' })).status, 200);
assert.ok(!held.has('drop-this-draft'));
// Publishing a held draft straight from the editor also takes it off the Waiting list
await call('posts/straight-to-live', { method: 'PUT', body: { meta: { ...dmeta, published: 'false' }, md, sha: null } });
assert.equal((await call('posts/straight-to-live', { method: 'PUT', body: { meta: dmeta, md, sha: null } })).status, 200);
assert.equal(held.get('straight-to-live').status, 'approved');
// The list still works when the engine doesn't answer, and says so
const noEngine = await call('posts', { env: { ...ENV, ENGINE_URL: '' } });
assert.equal(noEngine.status, 200);
assert.match(noEngine.data.heldError, /ENGINE_URL/);
// An old draft already in the repo keeps working as before
files.set('blog/content/an-old-repo-draft.md', { text: `---\ntitle: Old draft\ndescription: x\ndate: 2026-12-20\npublished: false\nsuggestion: s_abc123\n---\nBody`, sha: 'sha-old' });
const oldOne = (await call('posts')).data.posts.find((p) => p.slug === 'an-old-repo-draft');
assert.deepEqual([oldOne.published, oldOne.held, oldOne.suggestion], [false, undefined, true]);

// ---------- edit, then unpublish ----------
const opened = await call('posts/test-post-from-the-editor');
const edited = await call('posts/test-post-from-the-editor', { method: 'PUT', body: { meta: opened.data.meta, md: md + '\n\nOne more line.', sha: opened.data.sha } });
assert.equal(edited.status, 200);
assert.match(commits.at(-1).message, /^Blog: update/);
const off = await call('posts/test-post-from-the-editor', { method: 'PUT', body: { meta: { ...opened.data.meta, published: 'false' }, md, sha: edited.data.sha } });
assert.equal(off.status, 200);
assert.match(commits.at(-1).message, /^Blog: draft saved/, 'unpublishing makes it a draft again');
assert.equal((await call('posts')).data.posts.find((p) => p.slug === 'test-post-from-the-editor').published, false);

// ---------- the build with that post ----------
const all = [...files].map(([p, f]) => parsePost(f.text, p.slice(13, -3)));
const on = sortPosts(all.filter(isPublished));
assert.ok(!on.some((p) => p.slug === 'test-post-from-the-editor'), 'unpublished posts are left out');
const withPost = sortPosts([...on, parsePost(files.get('blog/content/test-post-from-the-editor.md').text.replace('published: false\n', ''), 'test-post-from-the-editor')]);
const built = site(withPost);
const page = built['test-post-from-the-editor.html'];
assert.ok(withPost.filter((p) => p.meta.date <= '2026-12-19')[0].slug === 'test-post-from-the-editor', 'on its day, the post with the later time comes first (newer posts stay above it)');
assert.match(page, /<time datetime="2026-12-19T23:58-07:00">Dec 19, 2026 at 11:58 PM MST<\/time>/);
assert.match(page, /<h1>Test post &lt;b&gt;from&lt;\/b&gt; the editor<\/h1>/, 'the title is escaped');
assert.match(page, /<blockquote>/);
assert.match(page, /<video controls playsinline preload="none" poster="https:\/\/media\.giddys\.ca\/ofidcrypt\/blog\/2026\/12\/0123456789-clip-cover\.webp">/);
assert.match(page, /"datePublished":"2026-12-19T23:58-07:00"/);
assert.match(page, /<meta property="og:image" content="https:\/\/media\.giddys\.ca\/ofidcrypt\/blog\/2026\/12\/0123456789-pic-sm\.webp">/);
assert.match(built['index.html'], /href="test-post-from-the-editor"><img src="https:\/\/media\.giddys\.ca\/ofidcrypt\/blog\/2026\/12\/0123456789-pic-sm\.webp"/);
assert.match(built['feed.xml'], /<pubDate>Sun, 20 Dec 2026 06:58:00 GMT<\/pubDate>/);

// ---------- preview ----------
const pv = await call('preview', { method: 'POST', body: { slug: 'test-post-from-the-editor', meta, md } });
assert.equal(pv.status, 200);
assert.match(pv.data, /<base href="https:\/\/blog\.ofidcrypt\.com\/" target="_blank">/);
assert.match(pv.data, /Test post &lt;b&gt;from&lt;\/b&gt; the editor/);
assert.match(pv.data, /<a href="readme-welcome"/, 'the preview has the other posts in its menu');
assert.equal((await call('preview', { method: 'POST', body: { meta: {}, md: 'Just text' } })).status, 200, 'a preview needs no title yet');

// ---------- uploads ----------
const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
const up = await call('media', { method: 'POST', raw: true, body: png, headers: { 'Content-Type': 'image/webp', 'X-File-Name': 'My Photo!.JPG' } });
assert.equal(up.status, 200, JSON.stringify(up.data));
assert.match(up.data.key, /^ofidcrypt\/blog\/\d{4}\/\d{2}\/[0-9a-f]{10}-my-photo\.webp$/);
assert.equal(up.data.url, `https://media.giddys.ca/${up.data.key}`);
assert.equal(bucket.get(up.data.key).opts.httpMetadata.cacheControl, 'public, max-age=2592000');
const sm = await call('media', { method: 'POST', raw: true, body: png, headers: { 'Content-Type': 'image/webp', 'X-Variant': 'sm', 'X-Base-Key': up.data.key } });
assert.equal(sm.data.key, up.data.key.replace('.webp', '-sm.webp'));
assert.equal((await call('media', { method: 'POST', raw: true, body: png, headers: { 'Content-Type': 'image/webp', 'X-Variant': 'sm', 'X-Base-Key': 'giddys/shop/x.webp' } })).status, 400, 'the small copy only goes next to a blog picture');
assert.equal((await call('media', { method: 'POST', raw: true, body: png, headers: { 'Content-Type': 'text/html' } })).status, 415);
assert.equal((await call('media', { method: 'POST', raw: true, body: png, headers: { 'Content-Type': 'image/webp' }, env: { ...ENV, MEDIA: undefined } })).status, 503);
const vid = await call('media', { method: 'POST', raw: true, body: png, headers: { 'Content-Type': 'video/mp4', 'X-File-Name': 'clip.mov' } });
assert.match(vid.data.key, /-clip\.mp4$/);

// ---------- is it live yet ----------
assert.deepEqual((await call('live/test-post-from-the-editor')).data, { status: 404, rev: null });
live.set('test-post-from-the-editor', `<head><meta name="post-rev" content="${saved.data.rev}"></head>`);
assert.deepEqual((await call('live/test-post-from-the-editor')).data, { status: 200, rev: saved.data.rev });

// ---------- the editor's helpers ----------
assert.equal(editor.slugify('OFiDCrypt’s Token: What is e𝕏PB? Ça va!'), 'ofidcrypts-token-what-is-expb-ca-va');
assert.equal(editor.autoDescription('## Hi\n**Bold** start [link](https://x.y) and more.'), 'Hi Bold start link and more.');
assert.ok(editor.autoDescription('word '.repeat(80)).length <= 160);
assert.ok(editor.autoDescription('word '.repeat(80)).endsWith('…'));
assert.equal(editor.firstPicture('text\n\n![](https://media.giddys.ca/ofidcrypt/blog/2026/12/0123456789-clip.mp4 "https://media.giddys.ca/ofidcrypt/blog/2026/12/0123456789-clip-cover.webp")\n\n![](https://media.giddys.ca/ofidcrypt/blog/2026/12/abcdefabcd-p.webp)'), 'https://media.giddys.ca/ofidcrypt/blog/2026/12/0123456789-clip-cover.webp');
assert.equal(editor.firstPicture('![](https://youtu.be/dQw4w9WgXcQ)'), '');
const z = editor.zoneOf(new Date('2026-12-19T14:05:00'));
assert.match(z.zone, /^[+-]\d{2}:\d{2}$/);

// ---------- the list's views, search, brand filter and brand edges (admin/blog-list.js) ----------
const rows = [
  { slug: 'w1', title: "This week at Giddy's", held: true, review: 'waiting', published: false, brands: 'giddys', tags: 'Blinko', source: 'routine' },
  { slug: 'b1', title: 'Swap KIN for GIDDY', held: true, review: 'sent_back', published: false, brands: '', description: 'How the swap sheet works', note: 'Add a picture' },
  { slug: 'd1', title: 'An old repo draft', published: false, suggestion: true },
  { slug: 'p1', title: 'Giddy’s Blinko 2.0', published: true, brands: 'giddys, ofidcrypt' },
  { slug: 'p2', title: 'Easy Token Swaps', published: true },
];
assert.deepEqual(bl.pick(rows, { view: 'waiting' }).map((p) => p.slug), ['w1']);
assert.deepEqual(bl.pick(rows, { view: 'drafts' }).map((p) => p.slug), ['b1', 'd1'], 'sent back and old drafts are drafts, not waiting');
assert.deepEqual(bl.pick(rows, { view: 'published' }).map((p) => p.slug), ['p1', 'p2']);
assert.deepEqual(bl.pick(rows, { brand: 'giddys' }).map((p) => p.slug), ['w1', 'p1'], 'a shared post shows under both brands');
assert.deepEqual(bl.pick(rows, { brand: 'ofidcrypt' }).map((p) => p.slug), ['b1', 'd1', 'p1', 'p2'], 'no brands line means OFiDCrypt');
assert.deepEqual(bl.pick(rows, { q: 'swap' }).map((p) => p.slug), ['b1', 'p2']);
assert.deepEqual(bl.pick(rows, { q: 'giddys blinko' }).map((p) => p.slug), ['w1', 'p1'], 'every word, accents and apostrophes folded');
assert.deepEqual(bl.pick(rows, { q: 'sheet works' }).map((p) => p.slug), ['b1'], 'the description is searched too');
assert.deepEqual(bl.counts(rows, { brand: 'giddys' }), { waiting: 1, drafts: 0, published: 1, all: 2 });
assert.deepEqual(rows.map(bl.edgeOf), ['giddys', 'ofidcrypt', 'ofidcrypt', 'both', 'ofidcrypt']);
assert.equal(bl.firstView(rows), 'waiting');
assert.equal(bl.firstView(rows.slice(2)), 'all');
assert.deepEqual(rows.map(bl.stateLine), ['Waiting for approval from a scheduled task', 'Sent back', 'Draft from a suggestion', '', '']);

console.log(`blog editor: locks, list, held drafts (waiting, send back, approve, delete), list views and filters, save, edit, unpublish, preview, uploads and live check pass (${commits.length} pretend commits, ${bucket.size} pretend uploads)`);
