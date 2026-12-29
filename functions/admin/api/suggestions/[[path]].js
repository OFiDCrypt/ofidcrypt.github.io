// The blog suggestions queue's server side: admin.giddys.ca/admin/api/suggestions/... (Madden, Dec 27: "Users signed in can suggest
// content and it will be queued for review by appointed admins"). The page is admin/suggestions.html.
//
// Players send ideas from the blog's Suggest a post page to the points engine (POST /v1/suggestions, src/blogSuggestions.js there);
// the engine keeps the queue. Here a reviewer reads it, and either approves an idea, which saves a draft post
// (blog/content/<slug>.md with published: false, through cloudflare/functions-lib/blog-posts.js) and tells the engine its address,
// or says no with a note the player sees. Publishing the draft stays in the blog editor (admin.giddys.ca/blog).
//
// Locks, on top of functions/_middleware.js: only on admin.giddys.ca, the Cloudflare Access sign-in checked again, changes only from
// the page itself (X-Suggestions-Panel and an admin.giddys.ca Origin), and the reviewer list below.
//
// Pages settings (project giddys-ofidcrypt):
//   BLOG_REVIEWERS     optional: the emails of the appointed reviewers, comma separated. Set, only they can open the queue (read or
//                      decide); everyone else signed in to the admin site is refused. Not set: everyone the admin site lets in.
//   ENGINE_URL, PANEL_KEY   as for the other admin pages (cloudflare/functions-lib/admin-api.js)
//   BLOG_GITHUB_TOKEN, BLOG_BRANCH   as for the blog editor (the draft is saved where the editor saves posts)
//
//   GET    ''?status=pending|approved|rejected|withdrawn|all   the queue (from the engine)
//   GET    <id>                                                one suggestion
//   POST   <id>/approve  { title, text, slug, brand }          saves the draft (the reviewer's edited title and text), then marks it
//   POST   <id>/reject   { note }                              marks it, with the note the player sees
import { accessCheck } from '../../../_middleware.js';
import { adminGate, engineCall, fail, json } from '../../../../cloudflare/functions-lib/admin-api.js';
import { gh as siteRepo } from '../../../../cloudflare/functions-lib/github.js';
import { SLUG, RESERVED, getPost, cleanPost, commitPost } from '../../../../cloudflare/functions-lib/blog-posts.js';

const ID = /^s_[A-Za-z0-9_-]{6,40}$/;
const STATUSES = ['pending', 'approved', 'rejected', 'withdrawn', 'all'];
const BRANDS = ['giddys', 'ofidcrypt'];

/** The reviewer list (BLOG_REVIEWERS): null when anyone signed in to the admin site may review. */
export function reviewers(env) {
  const list = String(env.BLOG_REVIEWERS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.length ? list : null;
}

// What a reader sent is plain text. In the draft, Markdown's link, picture, code and bold marks are kept as typed (a backslash before
// each), so nothing they wrote becomes a link, a picture or a script; the reviewer adds those in the editor if the post needs them.
export function plainMarkdown(text) {
  return String(text || '').replace(/\r\n?/g, '\n').replace(/([\\*`[\]~])/g, '\\$1').replace(/\n{3,}/g, '\n\n').trim();
}
/** A short description from the text's first lines, as the blog editor makes one. */
export function shortDescription(text, max = 160) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  return s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}
export const slugOf = (t) => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');

/** The draft post an approved suggestion becomes: front matter and body, checked with the same rules as the editor's saves. */
export function draftFrom(s, edits = {}, today = new Date().toISOString().slice(0, 10)) {
  const title = String(edits.title ?? s.title ?? '').trim();
  const text = String(edits.text ?? s.text ?? '');
  const brand = BRANDS.includes(edits.brand) ? edits.brand : BRANDS.includes(s.brand) ? s.brand : '';
  const slug = slugOf(edits.slug || title);
  if (!SLUG.test(slug) || RESERVED.test(slug)) throw new Error('Pick an address for the draft: small letters, numbers and dashes.');
  // The reader's link, as text for the reviewer (not a link on the page): the reviewer decides whether the post links to it.
  const md = [plainMarkdown(text), s.link ? `Link the reader sent (check it before linking): ${plainMarkdown(s.link)}` : ''].filter(Boolean).join('\n\n');
  // suggestion: the queue's id, so the editor shows "Draft from a suggestion" and a second approve finds this draft. The reader's
  // name is not written into the file: the site repo is public.
  const meta = { title, description: shortDescription(text) || title, date: today, ...(brand ? { brands: brand } : {}), published: 'false', suggestion: s.id };
  return { slug, ...cleanPost(slug, meta, md) };
}

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Suggestions-Panel');
  if (stop) return stop;
  const allowed = reviewers(env);
  if (allowed) {
    const who = await accessCheck(request, env);
    if (!who.ok || !allowed.includes(String(who.email || '').toLowerCase())) return fail(403, 'Only the appointed blog reviewers can open the suggestions queue.');
  }
  const [id, action, ...rest] = [].concat(params?.path || []).map(String);
  const method = request.method;
  try {
    if (!id && method === 'GET') {
      const status = new URL(request.url).searchParams.get('status');
      return engineCall(request, env, 'GET', `/v1/panel/suggestions?status=${STATUSES.includes(status) ? status : 'pending'}`);
    }
    if (!ID.test(id || '') || rest.length) return fail(404, 'Not found');
    if (!action && method === 'GET') return engineCall(request, env, 'GET', `/v1/panel/suggestions/${id}`);
    if (method !== 'POST' || !['approve', 'reject'].includes(action)) return fail(404, 'Not found');
    const body = await request.json().catch(() => ({}));
    if (action === 'reject') {
      return engineCall(request, env, 'POST', `/v1/panel/suggestions/${id}/decide`, JSON.stringify({ decision: 'rejected', note: String(body.note || '').slice(0, 500) }));
    }
    // approve: read it from the engine, save the draft, then mark it approved with the draft's address
    const got = await engineCall(request, env, 'GET', `/v1/panel/suggestions/${id}`);
    if (got.status !== 200) return got;
    const s = (await got.json()).suggestion;
    if (s.status !== 'pending') return fail(409, `This suggestion is already ${s.status}.`);
    const g = siteRepo(env, 'giddys-blog-suggestions');
    if (!g.token) return fail(503, 'Saving drafts is not set up yet: the Pages project needs the BLOG_GITHUB_TOKEN secret.');
    const { slug, text, post } = draftFrom(s, { title: body.title, text: body.text, slug: body.slug, brand: body.brand });
    const there = await getPost(g, slug);
    if (there && there.meta.suggestion !== s.id) return fail(409, 'A post with this address already exists. Change the address.');
    if (!there) {
      const r = await commitPost(g, slug, text, `Blog: new draft "${post.meta.title}" (${slug})\n\nMade from a reader's suggestion (${s.id}) at admin.giddys.ca/suggestions. Not published.`);
      if (r.status === 422 || r.status === 409) return fail(409, 'A post with this address already exists. Change the address.');
      if (r.status !== 200 && r.status !== 201) return fail(502, `GitHub answered ${r.status}, so the draft was not saved.`);
    }
    // There already (a second press after the engine didn't answer): the draft is this suggestion's, so only the mark is left.
    const done = await engineCall(request, env, 'POST', `/v1/panel/suggestions/${id}/decide`, JSON.stringify({ decision: 'approved', draftSlug: slug }));
    if (done.status !== 200) return done;
    return json({ ...(await done.json()), draft: { slug, editor: 'https://admin.giddys.ca/blog' } });
  } catch (err) {
    return fail(400, String(err?.message || err));
  }
}
