// Blog drafts waiting for approval, kept in the points engine (src/blogDrafts.js there), not in the public site repo, until a
// reviewer approves them (Madden, Jan 1, 2027: "Build it", the drafts section of admin.giddys.ca/blog). Lives outside functions/
// so it is never a route and never copied into the site.
//
// Used by functions/admin/api/blog (the editor's Waiting list, Save as draft, Approve and publish, Send back) and
// functions/admin/api/suggestions (an approved reader's idea becomes a waiting draft). Each call passes the reviewer's own
// Cloudflare Access sign-in to the engine (cloudflare/functions-lib/admin-api.js engineCall), which checks it again.
import { engineCall } from './admin-api.js';

/** Calls the engine's drafts routes and answers { status, data }. */
async function call(request, env, method, path = '', body) {
  const res = await engineCall(request, env, method, `/v1/panel/blog-drafts${path}`, body === undefined ? undefined : JSON.stringify(body));
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const problem = (r, what) => (r.data?.error?.message || r.data?.error || `The points engine answered ${r.status} when ${what}.`);

/** Every draft not yet approved (waiting or sent back), newest change first, without the text. */
export async function heldDrafts(request, env) {
  const r = await call(request, env, 'GET', '?status=all');
  if (r.status !== 200) throw new Error(problem(r, 'listing the drafts'));
  return (r.data.drafts || []).filter((d) => d.status !== 'approved');
}

/** One draft with its text, or null when the engine has none at that address (or only an approved one). */
export async function heldDraft(request, env, slug) {
  const r = await call(request, env, 'GET', `/${slug}`);
  if (r.status === 404) return null;
  if (r.status !== 200) throw new Error(problem(r, 'reading the draft'));
  return r.data.draft.status === 'approved' ? null : r.data.draft;
}

/** Saves a draft so it waits for approval. meta: the post's front matter (checked by blog-posts.js cleanPost before this). */
export async function saveHeld(request, env, slug, meta, md, source = 'editor') {
  const r = await call(request, env, 'POST', `/${slug}`, { title: meta.title, meta, md, source });
  if (r.status !== 200) throw new Error(problem(r, 'saving the draft'));
  return r.data.draft;
}

/** decision: 'sent_back' (with the note) or 'approved' (after the post is committed as published). */
export async function decideHeld(request, env, slug, decision, note = '') {
  const r = await call(request, env, 'POST', `/${slug}/decide`, { decision, note });
  if (r.status !== 200) throw new Error(problem(r, 'marking the draft'));
  return r.data.draft;
}

export async function dropHeld(request, env, slug) {
  const r = await call(request, env, 'DELETE', `/${slug}`);
  if (r.status !== 200) throw new Error(problem(r, 'deleting the draft'));
}
