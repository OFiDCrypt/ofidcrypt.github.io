// Cloudflare Pages: POST /api/cashlinks/claim
//
// The cash links page sends { id, token }: the card's id from cashlinks-data.json and the answer
// from the reCAPTCHA box. This checks the answer with Google (siteverify) and only then sends back
// that card's cash link. The public copy of cashlinks-data.json has the links taken out on the
// Cloudflare site (see functions/_middleware.js), so the page can no longer read them without this.
//
// Pages environment variables (Settings > Variables and Secrets, Production):
//   RECAPTCHA_SECRET     the reCAPTCHA key's secret key. Add it as a Secret. Without it every claim
//                        is refused (fails closed).
//   RECAPTCHA_HOSTNAMES  optional, comma-separated: the sites a solved box may come from. Leave it out
//                        for giddys.ca and www.giddys.ca.
// GitHub Pages never runs this file, so www.ofidcrypt.com (main, site-beta) works as before.

export const DEFAULT_HOSTNAMES = ['giddys.ca', 'www.giddys.ca'];
export const SITEVERIFY = 'https://www.google.com/recaptcha/api/siteverify';
const MAX_AGE_SECONDS = 5 * 60;

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
});

export function allowedHostnames(env = {}) {
  const list = String(env.RECAPTCHA_HOSTNAMES || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  return list.length ? list : DEFAULT_HOSTNAMES;
}

// Asks Google whether the answer is real, fresh, and was solved on one of our own sites.
export async function verifyToken(token, env = {}, ip = '', fetcher = fetch, now = Date.now()) {
  const secret = String(env.RECAPTCHA_SECRET || '');
  if (!secret) return { ok: false, status: 503, reason: 'not set up' };
  if (typeof token !== 'string' || !token || token.length > 4000) return { ok: false, status: 400, reason: 'no answer' };
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set('remoteip', ip);
  let result;
  try {
    const res = await fetcher(SITEVERIFY, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString() });
    if (!res.ok) return { ok: false, status: 502, reason: 'google ' + res.status };
    result = await res.json();
  } catch {
    return { ok: false, status: 502, reason: 'google unreachable' };
  }
  const codes = Array.isArray(result?.['error-codes']) ? result['error-codes'] : [];
  // Google turned down the secret itself: the server is set up wrong, not the visitor's answer.
  if (codes.includes('invalid-input-secret') || codes.includes('missing-input-secret')) return { ok: false, status: 503, reason: 'bad secret' };
  if (!result || result.success !== true) return { ok: false, status: 403, reason: 'failed check', codes };
  const host = String(result.hostname || '').toLowerCase();
  if (!allowedHostnames(env).includes(host)) return { ok: false, status: 403, reason: 'wrong site' };
  const solved = Date.parse(result.challenge_ts || '');
  if (Number.isFinite(solved) && now - solved > MAX_AGE_SECONDS * 1000) return { ok: false, status: 403, reason: 'too old' };
  return { ok: true, hostname: host };
}

async function cashLinkFor(id, env, url) {
  const res = await env.ASSETS.fetch(new Request(new URL('/cashlinks-data.json', url)));
  if (!res.ok) return null;
  const cards = await res.json();
  const card = Array.isArray(cards) ? cards.find((c) => c && String(c.id) === id) : null;
  const link = card && typeof card.cashLink === 'string' ? card.cashLink : '';
  return /^https:\/\//i.test(link) ? link : null;
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Send JSON: { id, token }.' }); }
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!id || id.length > 64) return json(400, { ok: false, error: 'Unknown card.' });

  const check = await verifyToken(body.token, env, request.headers.get('CF-Connecting-IP') || '');
  if (!check.ok) {
    const error = check.status === 503 ? 'Cash link claims are not set up yet.'
      : check.status === 502 ? 'The check could not be reached. Please try again.'
      : 'The reCAPTCHA check did not go through. Please tick the box again.';
    return json(check.status, { ok: false, error });
  }

  const link = await cashLinkFor(id, env, new URL(request.url));
  if (!link) return json(404, { ok: false, error: 'That card has no cash link right now.' });
  return json(200, { ok: true, link });
}

export async function onRequest() {
  return json(405, { ok: false, error: 'Use POST.' });
}
