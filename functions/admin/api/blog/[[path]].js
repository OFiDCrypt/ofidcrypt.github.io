// The blog editor's server side: admin.giddys.ca/admin/api/blog/...
//
// Only on admin.giddys.ca, only after the Cloudflare Access sign-in (checked here again, on top of
// functions/_middleware.js, which already hides /admin/ on every other address). Changes need the editor's own
// header and an admin.giddys.ca Origin, so another site can't post here with the sign-in cookie.
//
// Posts stay Markdown files in the repo (blog/content/<slug>.md). Saving a post commits that one file to the
// branch Cloudflare Pages builds; the build (npm run build:cloudflare) turns it into the page, so a post is live a
// few minutes after it is saved. Pictures and videos go to the R2 bucket giddys-media (folder ofidcrypt/blog/),
// served at media.giddys.ca.
//
// Pages settings on giddys-ofidcrypt (Production):
//   BLOG_GITHUB_TOKEN  secret: a fine-grained GitHub token for OFiDCrypt/ofidcrypt.github.io only, Contents: Read and write
//   MEDIA              R2 bucket binding to giddys-media
//   BLOG_BRANCH        optional, the branch to save posts to (default redesign, the production branch since Dec 22, 2026)
//   BLOG_REPO          optional (default OFiDCrypt/ofidcrypt.github.io)
//
//   GET    posts               every post (published or not): slug, title, date, time, published
//   GET    posts/<slug>        one post: meta, md, sha
//   PUT    posts/<slug>        save (new post: sha null). Body { meta, md, sha }. Returns { sha, rev }
//   POST   preview             the post's page as it will look. Body { slug, meta, md }. Returns HTML
//   POST   media               upload one file (raw body; X-File-Name, Content-Type). Returns { url }
//   GET    live/<slug>         { status, rev } of the live page at blog.ofidcrypt.com/<slug>, to tell when a save is live

import { accessCheck, ADMIN_HOST } from '../../../_middleware.js';
import { parsePost, toMarkdown, preview, rev, sortPosts } from '../../../../blog/src/render.mjs';

const NO_STORE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE } });
const fail = (status, error) => json({ error }, status);

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_UPLOAD = 95 * 1024 * 1024;
const BASE_KEY = /^ofidcrypt\/blog\/\d{4}\/\d{2}\/[0-9a-f]{10}-[a-z0-9-]+\.(webp|jpg|png|avif)$/;
export const MEDIA_TYPES = {
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/avif': 'avif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
};

const b64 = (text) => { const bytes = new TextEncoder().encode(text); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

function gh(env) {
  const token = env.BLOG_GITHUB_TOKEN;
  const repo = env.BLOG_REPO || 'OFiDCrypt/ofidcrypt.github.io';
  const branch = env.BLOG_BRANCH || 'redesign';
  const call = async (path, init = {}) => {
    const res = await fetch(`https://api.github.com${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'giddys-blog-editor', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    return { status: res.status, data };
  };
  return { token, repo, branch, call };
}

// Every post file on the branch, in one request.
async function listPosts(g) {
  const [owner, name] = g.repo.split('/');
  const query = 'query($owner:String!,$name:String!,$expr:String!){repository(owner:$owner,name:$name){object(expression:$expr){... on Tree{entries{name object{... on Blob{text}}}}}}}';
  const r = await g.call('/graphql', { method: 'POST', body: JSON.stringify({ query, variables: { owner, name, expr: `${g.branch}:blog/content` } }) });
  const entries = r.data?.data?.repository?.object?.entries;
  if (r.status !== 200 || !entries) throw new Error(`GitHub answered ${r.status} when listing posts`);
  const out = [];
  for (const e of entries) {
    if (!e.name.endsWith('.md') || typeof e.object?.text !== 'string') continue;
    try { out.push(parsePost(e.object.text, e.name.slice(0, -3))); } catch { /* a broken file is skipped in the list */ }
  }
  return sortPosts(out);
}

const filePath = (slug) => `blog/content/${slug}.md`;

async function getPost(g, slug) {
  const r = await g.call(`/repos/${g.repo}/contents/${filePath(slug)}?ref=${encodeURIComponent(g.branch)}`);
  if (r.status === 404) return null;
  if (r.status !== 200) throw new Error(`GitHub answered ${r.status} when reading the post`);
  const p = parsePost(unb64(r.data.content), slug);
  return { slug, meta: p.meta, md: p.md, sha: r.data.sha };
}

// Checks what the editor sends and makes the post it describes (throws a plain message when something is wrong).
export function cleanPost(slug, meta = {}, md = '') {
  if (!SLUG.test(slug) || slug.length > 120 || /^(index|feed|sitemap|search-index|content|media|src)$/.test(slug)) throw new Error('The address can use only small letters, numbers and dashes.');
  const m = {};
  for (const [k, v] of Object.entries(meta || {})) if (/^\w+$/.test(k) && v !== null && v !== undefined && String(v).trim() !== '') m[k] = String(v).trim();
  if (!m.title) throw new Error('The post needs a title.');
  if (!m.description) throw new Error('The post needs a short description.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date || '')) throw new Error('The post needs a date.');
  for (const k of ['image', 'thumb', 'share']) if (m[k] && !/^(https:\/\/|media\/)/.test(m[k])) throw new Error('A cover picture must be an uploaded picture.');
  const text = toMarkdown(m, md);
  const p = parsePost(text, slug);
  return { text, post: p };
}

async function savePost(g, slug, body) {
  const { text, post } = cleanPost(slug, body.meta, body.md);
  const exists = body.sha ? null : await getPost(g, slug);
  if (!body.sha && exists) return fail(409, 'A post with this address already exists. Change the address.');
  const verb = !body.sha ? 'Blog: new post' : String(post.meta.published).toLowerCase() === 'false' ? 'Blog: unpublish' : 'Blog: update';
  const r = await g.call(`/repos/${g.repo}/contents/${filePath(slug)}`, {
    method: 'PUT',
    body: JSON.stringify({ message: `${verb} "${post.meta.title}" (${slug})\n\nSaved in the blog editor at admin.giddys.ca.`, content: b64(text), branch: g.branch, ...(body.sha ? { sha: body.sha } : {}) }),
  });
  if (r.status === 409 || (r.status === 422 && body.sha)) return fail(409, 'This post was changed somewhere else since you opened it. Reload it, then make your change again.');
  if (r.status === 422) return fail(409, 'A post with this address already exists. Change the address.');
  if (r.status !== 200 && r.status !== 201) return fail(502, `GitHub answered ${r.status}, so the post was not saved.`);
  return json({ sha: r.data.content.sha, commit: r.data.commit?.sha, rev: rev(post), slug });
}

async function upload(request, env) {
  if (!env.MEDIA) return fail(503, 'Uploads are not set up yet: the Pages project needs the MEDIA R2 binding.');
  const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  const ext = MEDIA_TYPES[type];
  if (!ext) return fail(415, 'Only pictures (WebP, JPEG, PNG, GIF) and videos (MP4, WebM, MOV) can be uploaded.');
  const size = Number(request.headers.get('Content-Length') || 0);
  if (size > MAX_UPLOAD) return fail(413, 'That file is too big to upload (95 MB at most).');
  let key;
  if (request.headers.get('X-Variant') === 'sm') {
    // The small card copy of a picture just uploaded: same name with -sm, so a post can find it from the picture.
    const base = String(request.headers.get('X-Base-Key') || '');
    if (!BASE_KEY.test(base) || !type.startsWith('image/')) return fail(400, 'The small copy needs the picture it belongs to.');
    key = base.replace(/\.\w+$/, `-sm.${ext}`);
  } else {
    const name = String(request.headers.get('X-File-Name') || 'file').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-sm$/, '').slice(0, 50).replace(/-+$/, '') || 'file';
    const now = new Date();
    const id = crypto.getRandomValues(new Uint8Array(5)).reduce((s, b) => s + b.toString(16).padStart(2, '0'), '');
    key = `ofidcrypt/blog/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${id}-${name}.${ext}`;
  }
  const obj = await env.MEDIA.put(key, request.body, { httpMetadata: { contentType: type, cacheControl: 'public, max-age=2592000' } });
  if (obj && obj.size > MAX_UPLOAD) { await env.MEDIA.delete(key); return fail(413, 'That file is too big to upload (95 MB at most).'); }
  return json({ url: `${(env.MEDIA_BASE || 'https://media.giddys.ca').replace(/\/$/, '')}/${key}`, key });
}

async function live(env, slug) {
  const base = (env.BLOG_LIVE_BASE || 'https://blog.ofidcrypt.com').replace(/\/$/, '');
  const res = await fetch(`${base}/${slug}?v=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' }, redirect: 'manual' });
  const text = res.status === 200 ? await res.text() : '';
  const m = text.match(/<meta name="post-rev" content="([0-9a-f]+)">/);
  return json({ status: res.status, rev: m ? m[1] : null });
}

export async function guard(request, env) {
  const url = new URL(request.url);
  if (url.hostname !== (env.ADMIN_HOST_OVERRIDE || ADMIN_HOST)) return fail(404, 'Not found');
  const check = await accessCheck(request, env);
  if (!check.ok) return fail(check.status, 'Sign in through Cloudflare Access first.');
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    if (request.headers.get('X-Blog-Editor') !== '1' || request.headers.get('Origin') !== url.origin) return fail(403, 'Changes are only accepted from the blog editor.');
  }
  return null;
}

export async function onRequest({ request, env, params }) {
  const stop = await guard(request, env);
  if (stop) return stop;
  const parts = [].concat(params?.path || []).map(String);
  const [what, slug] = parts;
  const method = request.method;
  try {
    if (what === 'media' && method === 'POST') return await upload(request, env);
    if (what === 'live' && method === 'GET' && SLUG.test(slug || '')) return await live(env, slug);
    const g = gh(env);
    if (!g.token) return fail(503, 'Publishing is not set up yet: the Pages project needs the BLOG_GITHUB_TOKEN secret.');
    if (what === 'posts' && !slug && method === 'GET') {
      const list = await listPosts(g);
      return json({ branch: g.branch, posts: list.map((p) => ({ slug: p.slug, title: p.meta.title, date: p.meta.date, time: p.meta.time || '', published: String(p.meta.published ?? 'true') !== 'false', fromEditor: !!p.meta.time })) });
    }
    if (what === 'posts' && slug && SLUG.test(slug)) {
      if (method === 'GET') { const p = await getPost(g, slug); return p ? json(p) : fail(404, 'No post at this address.'); }
      if (method === 'PUT') return await savePost(g, slug, await request.json());
    }
    if (what === 'preview' && method === 'POST') {
      const b = await request.json();
      const slugIn = SLUG.test(b.slug || '') ? b.slug : 'new-post';
      const { post } = cleanPost(slugIn, { ...b.meta, description: b.meta?.description || '(no description yet)', title: b.meta?.title || 'Untitled post', date: b.meta?.date || new Date().toISOString().slice(0, 10) }, b.md);
      let others = [];
      try { others = (await listPosts(g)).filter((p) => String(p.meta.published ?? 'true') !== 'false'); } catch { /* preview without the list */ }
      // Relative picture paths of the old posts point at the live blog.
      const html = preview(post, others).replace('<head>', '<head>\n  <base href="https://blog.ofidcrypt.com/" target="_blank">');
      return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', ...NO_STORE } });
    }
    return fail(404, 'Not found');
  } catch (err) {
    return fail(400, String(err?.message || err));
  }
}
