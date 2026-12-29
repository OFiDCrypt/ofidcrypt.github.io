// The blog's posts as files in the site repo (blog/content/<slug>.md), for the admin site's server functions. Lives outside
// functions/ so it is never a route and never copied into the site.
//
// Used by functions/admin/api/blog (the blog editor: list, open, save) and functions/admin/api/suggestions (an approved
// suggestion becomes a draft post). Both write through cloudflare/functions-lib/github.js with BLOG_GITHUB_TOKEN, to BLOG_BRANCH.
// A post is read and written with blog/src/render.mjs (parsePost, toMarkdown), the same code the site build uses.
import { parsePost, toMarkdown, sortPosts } from '../../blog/src/render.mjs';
import { unb64, writeFile } from './github.js';

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Addresses a post can't take: built files and folders of blog/ (suggest is the Suggest a post page).
export const RESERVED = /^(index|feed|sitemap|search-index|latest|content|media|src|suggest|drafts)$/;
export const filePath = (slug) => `blog/content/${slug}.md`;

/** Every post file on the branch (published or draft), newest first, in one request. A broken file is left out. */
export async function listPosts(g) {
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

/** One post: { slug, meta, md, sha }, or null when there is no file at that address. */
export async function getPost(g, slug) {
  const r = await g.call(`/repos/${g.repo}/contents/${filePath(slug)}?ref=${encodeURIComponent(g.branch)}`);
  if (r.status === 404) return null;
  if (r.status !== 200) throw new Error(`GitHub answered ${r.status} when reading the post`);
  const p = parsePost(unb64(r.data.content), slug);
  return { slug, meta: p.meta, md: p.md, sha: r.data.sha };
}

// Checks a post's address and front matter and makes the file it describes (throws a plain message when something is wrong).
export function cleanPost(slug, meta = {}, md = '') {
  if (!SLUG.test(slug) || slug.length > 120 || RESERVED.test(slug)) throw new Error('The address can use only small letters, numbers and dashes.');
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

/** Saves one post file as one commit (sha: the version replaced, null for a new post). Answers GitHub's { status, data }. */
export function commitPost(g, slug, text, message, sha = null) {
  return writeFile(g, filePath(slug), g.branch, text, message, sha);
}
