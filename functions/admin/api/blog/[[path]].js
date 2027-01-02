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
//                      (cloudflare/functions-lib/github.js; the cash links admin saves its cards file with it too)
//   MEDIA              R2 bucket binding to giddys-media
//   BLOG_BRANCH        optional, the branch to save posts to (default redesign, the production branch since Dec 22, 2026)
//   BLOG_REPO          optional (default OFiDCrypt/ofidcrypt.github.io)
//
//   GET    posts               every post (published or draft): slug, title, date, time, published, suggestion (a draft made from one);
//                               bannerPages (the pages a post can be the top banner of) and banners (which post each shows now)
//   GET    posts/<slug>        one post: meta, md, sha
//   PUT    posts/<slug>        save (new post: sha null). Body { meta, md, sha }; meta.published 'false' saves a draft. Returns { sha, rev }
//   POST   preview             the post's page as it will look. Body { slug, meta, md }. Returns HTML
//   POST   media               upload one file (raw body; X-File-Name, Content-Type). Returns { url }
//   GET    live/<slug>         { status, rev } of the live page at blog.ofidcrypt.com/<slug>, to tell when a save is live
//
// Drafts waiting for approval (Madden, Jan 1, 2027: "Build it"): a new draft is kept in the points engine, not in this public repo,
// until it is approved (cloudflare/functions-lib/blog-drafts.js; ENGINE_URL and PANEL_KEY as for the other admin pages). The list
// shows them with held: true and their review status. Drafts saved in the repo before this keep working as they did.
//   GET    posts/<slug>?held=1         one held draft: meta, md, sha null, held, review, note, source
//   POST   drafts/<slug>/approve       Approve and publish: commits the held draft as a published post, then marks it approved
//   POST   drafts/<slug>/send-back     { note }: keeps it held, with the note, out of the Waiting list until it is saved again
//   DELETE drafts/<slug>               drops a held draft that was never approved

import { accessCheck, ADMIN_HOST } from '../../../_middleware.js';
import { preview, rev } from '../../../../blog/src/render.mjs';
import { BANNER_PAGES, pickBanners, bannerInfo } from '../../../../blog/src/banners.mjs';
import { gh as siteRepo } from '../../../../cloudflare/functions-lib/github.js';
// Reading, checking and saving post files is shared with the suggestions queue (functions/admin/api/suggestions).
import { SLUG, listPosts, getPost, cleanPost, commitPost } from '../../../../cloudflare/functions-lib/blog-posts.js';
import { heldDrafts, heldDraft, saveHeld, decideHeld, dropHeld } from '../../../../cloudflare/functions-lib/blog-drafts.js';
import { withRole, needRole } from '../../../../cloudflare/functions-lib/admin-api.js';

export { SLUG, cleanPost };

const gh = (env) => siteRepo(env, 'giddys-blog-editor');

const NO_STORE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE } });
const fail = (status, error) => json({ error }, status);

const MAX_UPLOAD = 95 * 1024 * 1024;
const BASE_KEY = /^ofidcrypt\/blog\/\d{4}\/\d{2}\/[0-9a-f]{10}-[a-z0-9-]+\.(webp|jpg|png|avif)$/;
export const MEDIA_TYPES = {
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/avif': 'avif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
};

async function savePost(g, slug, body, request, env) {
  const { text, post } = cleanPost(slug, body.meta, body.md);
  const exists = body.sha ? null : await getPost(g, slug);
  if (!body.sha && exists) return fail(409, 'A post with this address already exists. Change the address.');
  const off = String(post.meta.published).toLowerCase() === 'false';
  // A draft not in the repo yet waits in the engine for approval; publishing it straight from the editor still works, and then
  // the held copy is marked approved so it leaves the Waiting list.
  if (!body.sha && off) {
    const d = await saveHeld(request, env, slug, post.meta, post.md, 'editor');
    return json({ sha: null, held: true, review: d.status, rev: rev(post), slug });
  }
  const publishing = await needRole(request, env, 'blog.publish');   // everything below commits to the branch the site builds from
  if (publishing) return publishing;
  const held = !body.sha ? await heldDraft(request, env, slug).catch(() => null) : null;
  const verb = !body.sha ? (off ? 'Blog: new draft' : 'Blog: new post') : off ? 'Blog: draft saved' : 'Blog: update';
  const r = await commitPost(g, slug, text, `${verb} "${post.meta.title}" (${slug})\n\nSaved in the blog editor at admin.giddys.ca.`, body.sha || null);
  if (r.status === 409 || (r.status === 422 && body.sha)) return fail(409, 'This post was changed somewhere else since you opened it. Reload it, then make your change again.');
  if (r.status === 422) return fail(409, 'A post with this address already exists. Change the address.');
  if (r.status !== 200 && r.status !== 201) return fail(502, `GitHub answered ${r.status}, so the post was not saved.`);
  if (held) await decideHeld(request, env, slug, 'approved').catch(() => null);   // published from the editor: off the Waiting list
  return json({ sha: r.data.content.sha, commit: r.data.commit?.sha, rev: rev(post), slug });
}

/** Approve and publish: the held draft, as last saved, becomes a published post in the repo; then the engine marks it approved. */
async function approve(g, slug, request, env) {
  const d = await heldDraft(request, env, slug);
  if (!d) return fail(404, 'No draft waits at this address.');
  if (await getPost(g, slug)) return fail(409, 'A post with this address already exists. Change the draft\'s address first.');
  const meta = { ...d.meta }; delete meta.published;
  const { text, post } = cleanPost(slug, meta, d.md);
  const r = await commitPost(g, slug, text, `Blog: new post "${post.meta.title}" (${slug})\n\nApproved and published in the blog editor at admin.giddys.ca.`);
  if (r.status === 422 || r.status === 409) return fail(409, 'A post with this address already exists. Change the draft\'s address first.');
  if (r.status !== 200 && r.status !== 201) return fail(502, `GitHub answered ${r.status}, so the post was not published.`);
  let marked = true;
  try { await decideHeld(request, env, slug, 'approved'); } catch { marked = false; }
  return json({ sha: r.data.content.sha, commit: r.data.commit?.sha, rev: rev(post), slug, marked });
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

/**
 * What each editor request needs (roles: cloudflare/functions-lib/admin-api.js withRole). Saving a post needs blog.write here and
 * blog.publish as well once it would commit to the repo (savePost); approving or sending back a held draft is a reviewer's call.
 */
export function permFor(method, parts) {
  const [what] = parts;
  if (method === 'GET' || method === 'HEAD') return 'blog.view';
  if (what === 'drafts' && method === 'POST') return 'blog.publish';
  return 'blog.write';
}

export async function onRequest({ request, env, params }) {
  const stop = await guard(request, env);
  if (stop) return stop;
  const parts = [].concat(params?.path || []).map(String);
  return withRole(request, env, permFor(request.method, parts), () => route(request, env, parts));
}

async function route(request, env, parts) {
  const [what, slug] = parts;
  const method = request.method;
  try {
    if (what === 'media' && method === 'POST') return await upload(request, env);
    if (what === 'live' && method === 'GET' && SLUG.test(slug || '')) return await live(env, slug);
    const g = gh(env);
    if (!g.token) return fail(503, 'Publishing is not set up yet: the Pages project needs the BLOG_GITHUB_TOKEN secret.');
    if (what === 'posts' && !slug && method === 'GET') {
      const [list, held] = await Promise.all([listPosts(g), heldDrafts(request, env).then((h) => ({ h }), (err) => ({ h: [], err: String(err?.message || err) }))]);
      const banners = pickBanners(list.filter((p) => String(p.meta.published ?? 'true') !== 'false'));
      const inRepo = new Set(list.map((p) => p.slug));
      const facts = (m) => ({ brands: m.brands || 'ofidcrypt', tags: m.tags || '', description: m.description || '' });
      return json({
        branch: g.branch,
        posts: [
          ...held.h.filter((d) => !inRepo.has(d.slug)).map((d) => ({ slug: d.slug, title: d.title, date: d.meta.date || '', time: d.meta.time || '', published: false, held: true,
            review: d.status, note: d.note || '', source: d.source, updatedAt: d.updatedAt, suggestion: !!d.meta.suggestion, ...facts(d.meta) })),
          ...list.map((p) => ({ slug: p.slug, title: p.meta.title, date: p.meta.date, time: p.meta.time || '', published: String(p.meta.published ?? 'true') !== 'false', fromEditor: !!p.meta.time, suggestion: !!p.meta.suggestion, ...facts(p.meta) })),
        ],
        ...(held.err ? { heldError: held.err } : {}),
        bannerPages: BANNER_PAGES.map(({ id, name, url }) => ({ id, name, url })),
        banners: Object.fromEntries(Object.entries(banners).map(([id, p]) => [id, bannerInfo(p)])),
      });
    }
    if (what === 'posts' && slug && SLUG.test(slug)) {
      if (method === 'GET' && new URL(request.url).searchParams.get('held') === '1') {
        const d = await heldDraft(request, env, slug);
        return d ? json({ slug, meta: { ...d.meta, published: 'false' }, md: d.md, sha: null, held: true, review: d.status, note: d.note || '', source: d.source }) : fail(404, 'No draft waits at this address.');
      }
      if (method === 'GET') { const p = await getPost(g, slug); return p ? json(p) : fail(404, 'No post at this address.'); }
      if (method === 'PUT') return await savePost(g, slug, await request.json(), request, env);
    }
    if (what === 'drafts' && slug && SLUG.test(slug) && parts.length === 3 && method === 'POST') {
      if (parts[2] === 'approve') return await approve(g, slug, request, env);
      if (parts[2] === 'send-back') {
        const b = await request.json().catch(() => ({}));
        return json({ draft: await decideHeld(request, env, slug, 'sent_back', String(b.note || '').slice(0, 500)) });
      }
    }
    if (what === 'drafts' && slug && SLUG.test(slug) && parts.length === 2 && method === 'DELETE') { await dropHeld(request, env, slug); return json({ deleted: slug }); }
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
