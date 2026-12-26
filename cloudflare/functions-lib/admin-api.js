// Shared pieces for the admin site's server functions (functions/admin/api/...). Lives outside functions/ so it is never a route
// and never copied into the site (vite.config.js copies nothing from cloudflare/).
//
// Every admin API function does the same four things first: only on admin.giddys.ca, only after the Cloudflare Access sign-in
// (checked again here), changes only from the admin pages themselves (their own header and an admin.giddys.ca Origin), and answers
// with no-store, noindex headers. adminGate() does those; engineCall() passes a request on to the points engine with the Access
// sign-in itself, which the engine checks again (PANEL_ACCESS_TEAM / PANEL_ACCESS_AUD on Railway), so no secret is shared.
// serverCall() does the same for any such Railway server (the swap server's orders page uses it).
//
// Used by functions/admin/api/control, trivia, status and orders.
import { accessCheck, ADMIN_HOST } from '../../functions/_middleware.js';

export const NO_STORE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
export const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE } });
export const fail = (status, error) => json({ error }, status);

/** The Access sign-in token of this request (header from Access, else its cookie). */
export function accessToken(request) {
  const h = request.headers.get('Cf-Access-Jwt-Assertion');
  if (h) return h.trim();
  const m = /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(request.headers.get('Cookie') || '');
  return m ? m[1] : '';
}

/**
 * The checks every admin API runs first. Returns a Response to send back when the request may not go on, else null.
 * pageHeader: the header the admin page sends on changes (e.g. X-Trivia-Panel), so a change can only come from that page.
 */
export async function adminGate(request, env, pageHeader) {
  const url = new URL(request.url);
  if (url.hostname !== (env.ADMIN_HOST_OVERRIDE || ADMIN_HOST)) return fail(404, 'Not found');
  const check = await accessCheck(request, env);
  if (!check.ok) return fail(check.status, 'Sign in through Cloudflare Access first.');
  if (request.method !== 'GET' && (request.headers.get(pageHeader) !== '1' || request.headers.get('Origin') !== url.origin)) return fail(403, 'Changes are only accepted from the admin page.');
  return null;
}

/**
 * Passes one request on to a Railway server that checks the Access sign-in again (X-Panel-Access), and returns its answer as it came.
 * name: how the server is called in an error ("The points engine did not answer.").
 */
export async function serverCall(request, base, name, method, path, body, { timeoutMs = 15000, key = '' } = {}) {
  const res = await fetch(String(base).replace(/\/+$/, '') + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Panel-Access': accessToken(request), ...(key ? { 'X-Panel-Key': key } : {}), 'X-Panel-User': 'admin' },
    body,
    signal: AbortSignal.timeout(timeoutMs),
  }).catch(() => null);
  if (!res) return fail(502, `${name} did not answer.`);
  const data = await res.json().catch(() => ({ error: 'bad answer' }));
  return json(data, res.status);
}

/** Passes one request on to the points engine (ENGINE_URL). */
export function engineCall(request, env, method, path, body, opts = {}) {
  if (!env.ENGINE_URL) return fail(503, 'Not set up yet (ENGINE_URL).');
  return serverCall(request, env.ENGINE_URL, 'The points engine', method, path, body, { ...opts, key: env.PANEL_KEY || '' });
}

/** Reads a JSON body of at most maxBytes and returns it as a string, or a Response when it is too big or not JSON. */
export async function readBody(request, maxBytes) {
  const text = await request.text();
  if (text.length > maxBytes) return fail(413, 'Too large');
  try { return JSON.stringify(JSON.parse(text || '{}')); } catch { return fail(400, 'Not JSON'); }
}
