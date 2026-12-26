// The site's one way to save files to its own GitHub repo from the admin site's server functions (functions/admin/api/...).
// Lives outside functions/ so it is never a route and never copied into the site.
//
// The token is the Pages secret BLOG_GITHUB_TOKEN on giddys-ofidcrypt: a fine-grained GitHub token for
// OFiDCrypt/ofidcrypt.github.io only, Contents: Read and write. It never reaches a page; the admin pages call their own
// server function, which runs only after the Cloudflare Access sign-in (adminGate in admin-api.js).
//
// Used by functions/admin/api/blog (posts) and functions/admin/api/cashlinks (the cards file).
//   BLOG_GITHUB_TOKEN  secret (name kept from when only the blog used it)
//   BLOG_REPO          optional (default OFiDCrypt/ofidcrypt.github.io)
//   BLOG_BRANCH        optional, the branch Cloudflare Pages builds (default redesign)

/** Text to base64 and back, for the GitHub contents API (UTF-8 safe). */
export const b64 = (text) => { const bytes = new TextEncoder().encode(text); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
export const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

/** { token, repo, branch, call(path, init) }: call() answers { status, data }. */
export function gh(env, agent = 'giddys-admin') {
  const token = env.BLOG_GITHUB_TOKEN;
  const repo = env.BLOG_REPO || 'OFiDCrypt/ofidcrypt.github.io';
  const branch = env.BLOG_BRANCH || 'redesign';
  const call = async (path, init = {}) => {
    const res = await fetch(`https://api.github.com${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': agent, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    return { status: res.status, data };
  };
  return { token, repo, branch, call };
}

/** One file on a branch: { text, sha }, or null when it isn't there. Throws on any other answer. */
export async function readFile(g, path, branch = g.branch) {
  const r = await g.call(`/repos/${g.repo}/contents/${path}?ref=${encodeURIComponent(branch)}`);
  if (r.status === 404) return null;
  if (r.status !== 200 || typeof r.data?.content !== 'string') throw new Error(`GitHub answered ${r.status} when reading ${path}`);
  return { text: unb64(r.data.content), sha: r.data.sha };
}

/** Saves one file on a branch as one commit. sha: the version being replaced (null for a new file). Answers { status, data }. */
export function writeFile(g, path, branch, text, message, sha) {
  return g.call(`/repos/${g.repo}/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify({ message, content: b64(text), branch, ...(sha ? { sha } : {}) }),
  });
}
