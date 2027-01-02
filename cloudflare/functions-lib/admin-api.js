// Shared pieces for the admin site's server functions (functions/admin/api/...). Lives outside functions/ so it is never a route
// and never copied into the site (vite.config.js copies nothing from cloudflare/).
//
// Every admin API function does the same four things first: only on admin.giddys.ca, only after the Cloudflare Access sign-in
// (checked again here), changes only from the admin pages themselves (their own header and an admin.giddys.ca Origin), and answers
// with no-store, noindex headers. adminGate() does those; engineCall() passes a request on to the points engine with the Access
// sign-in itself, which the engine checks again (PANEL_ACCESS_TEAM / PANEL_ACCESS_AUD on Railway), so no secret is shared.
// serverCall() does the same for any such Railway server (the swap server's orders page uses it).
//
// Staff roles (Jan 2, 2027): withRole() checks that the signed-in person's role covers an action this site does itself (blog
// publishing, cash links, status) and adds the change, or the refusal, to the shared activity log in the account service. The
// engine and the swap server check roles again for everything passed on to them. Pages settings (none secret):
//   PANEL_OWNER_EMAILS  the owners (default ADMIN_EMAILS). Empty: every sign-in Access lets through is the owner, as before.
//   ACCOUNTS_URL        the account service (https://accounts.ofidcrypt.com). Needed for staff and the activity log.
//
// Used by every functions/admin/api/ function.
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

/** The email inside this request's Access sign-in (adminGate has checked the sign-in itself), or ''. */
export function signedInEmail(request) {
  try { return String(JSON.parse(atob(accessToken(request).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || '').toLowerCase(); } catch { return ''; }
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
    headers: { 'Content-Type': 'application/json', 'X-Panel-Access': accessToken(request), ...(key ? { 'X-Panel-Key': key } : {}), 'X-Panel-User': signedInEmail(request) || 'admin' },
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

// ====================== STAFF ROLES ======================
// The same small client as the points engine's src/staffCheck.js and giddy-key-swaps' staffCheck.js: owners from the settings,
// anyone else's role from the account service (kept a minute), and one line per change or refusal in its activity log.
const STAFF_CACHE_MS = 60 * 1000, STAFF_CACHE_MAX = 200, STAFF_TIMEOUT_MS = 5000;
const staffCache = new Map();

/** { email, role, owner, can } for this request's sign-in, or { error: { status, message } }. */
export async function whoIs(request, env) {
  const owners = String(env.PANEL_OWNER_EMAILS || env.ADMIN_EMAILS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const accounts = String(env.ACCOUNTS_URL || '').replace(/\/+$/, '');
  const token = accessToken(request), email = signedInEmail(request);
  if (!owners.length || (email && owners.includes(email))) return { email, role: 'owner', owner: true, can: [] };
  if (!accounts) return { error: { status: 403, message: 'Only the owner can sign in here until staff roles are set up.' } };
  const hit = staffCache.get(token);
  if (hit && Date.now() - hit.at < STAFF_CACHE_MS) return hit.who;
  const unavailable = { error: { status: 503, message: 'Roles could not be checked just now. Try again in a minute.' } };
  const res = await fetch(`${accounts}/v1/staff/me?site=${encodeURIComponent(env.PANEL_SITE || 'giddys')}`, { headers: { 'X-Panel-Access': token }, signal: AbortSignal.timeout(STAFF_TIMEOUT_MS) }).catch(() => null);
  if (!res) return unavailable;
  if (res.status === 401 || res.status === 403) return { error: { status: 403, message: 'This sign-in is not on the team.' } };
  const me = res.ok ? await res.json().catch(() => null) : null;
  if (!me || typeof me.role !== 'string' || !Array.isArray(me.can)) return unavailable;
  const who = { email: String(me.email || email), role: me.role, owner: me.owner === true, can: me.can };
  if (staffCache.size >= STAFF_CACHE_MAX) staffCache.delete(staffCache.keys().next().value);
  staffCache.set(token, { at: Date.now(), who });
  return who;
}

/** Adds one line to the shared activity log; never throws. */
async function recordActivity(request, env, perm, status, allowed) {
  const accounts = String(env.ACCOUNTS_URL || '').replace(/\/+$/, '');
  if (!accounts) return;
  await fetch(`${accounts}/v1/staff/activity`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Panel-Access': accessToken(request) },
    body: JSON.stringify({ site: env.PANEL_SITE || 'giddys', service: 'pages', perm, method: request.method, path: new URL(request.url).pathname.slice(0, 200), status, allowed }),
    signal: AbortSignal.timeout(STAFF_TIMEOUT_MS),
  }).catch(() => null);
}

/** null when the signed-in person's role covers perm, else the Response to send back (a refusal also goes to the activity log). */
export async function needRole(request, env, perm) {
  const who = await whoIs(request, env);
  if (who.error) return fail(who.error.status, who.error.message);
  if (who.owner || who.can.includes(perm)) return null;
  await recordActivity(request, env, perm, 403, false);
  return fail(403, 'Your role can\u2019t do that.');
}

/** Runs run() (which returns the Response) when the role covers perm, after adminGate; a change goes to the activity log. */
export async function withRole(request, env, perm, run) {
  const stop = await needRole(request, env, perm);
  if (stop) return stop;
  const res = await run();
  if (request.method !== 'GET' && request.method !== 'HEAD') await recordActivity(request, env, perm, res.status, true);
  return res;
}
