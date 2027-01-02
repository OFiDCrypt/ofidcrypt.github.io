// The Concierge review queue's server side: admin.giddys.ca/admin/api/concierge/... for admin.giddys.ca/concierge (Jan 2, 2027).
// Requests live in OFiDCrypt Commerce (points-engine repo, account-service/src/concierge/review.js); this function only lets these
// requests through, after the shared sign-in, host and change checks (cloudflare/functions-lib/admin-api.js), with the Access
// sign-in passed on. Commerce checks the role itself (concierge.view, .review, .offer; scope ofidcrypt or all) and logs every
// decision in the shared activity log.
//
// Pages settings: COMMERCE_URL (the commerce service).
//   GET    concierge?show=waiting|asked|open|closed|all    the queue
//   GET    concierge/options                              decline reasons
//   GET    concierge/<id>                                 one request
//   GET    concierge/<id>/photos/<photo id>               a photo (passed on as the picture itself)
//   POST   concierge/<id>/ask | decline | offer | test    { message } | { reason, note } | { listCad, note } | { isTest }
import { adminGate, serverCall, readBody, fail, accessToken, NO_STORE } from '../../../../cloudflare/functions-lib/admin-api.js';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHOWS = ['waiting', 'asked', 'open', 'closed', 'all'];
const ACTIONS = ['ask', 'decline', 'offer', 'test'];
const BASE = '/v1/concierge/staff';

/** The commerce path for a request, or null when it isn't one of these routes. photo: true when the answer is a picture. */
export function routeFor(method, parts, search = '') {
  const [id, what, pid, ...rest] = parts;
  if (rest.length) return null;
  if (method === 'GET' && !id) {
    const show = new URLSearchParams(search).get('show') || 'waiting';
    return SHOWS.includes(show) ? { path: `${BASE}/requests?show=${show}` } : null;
  }
  if (method === 'GET' && id === 'options' && !what) return { path: `${BASE}/options` };
  if (!ID.test(id || '')) return null;
  if (method === 'GET' && !what) return { path: `${BASE}/requests/${id}` };
  if (method === 'GET' && what === 'photos' && ID.test(pid || '')) return { path: `${BASE}/requests/${id}/photos/${pid}`, photo: true };
  if (method === 'POST' && ACTIONS.includes(what) && !pid) return { path: `${BASE}/requests/${id}/${what}` };
  return null;
}

/** A photo: passed on as it came (JPEG, PNG or WebP only), never cached outside this browser. */
async function photo(request, base, path) {
  const res = await fetch(String(base).replace(/\/+$/, '') + path, { headers: { 'X-Panel-Access': accessToken(request) }, signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!res) return fail(502, 'The commerce service did not answer.');
  const type = res.headers.get('Content-Type') || '';
  if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return fail(res.ok ? 502 : res.status, 'That photo could not be shown.');
  return new Response(res.body, { status: 200, headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', ...NO_STORE } });
}

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Concierge-Panel');
  if (stop) return stop;
  if (!env.COMMERCE_URL) return fail(503, 'Not set up yet (COMMERCE_URL).');
  const route = routeFor(request.method, [].concat(params?.path || []).map(String), new URL(request.url).search);
  if (!route) return fail(404, 'Not found');
  if (route.photo) return photo(request, env.COMMERCE_URL, route.path);
  let body;
  if (request.method === 'POST') {
    body = await readBody(request, 4000);
    if (body instanceof Response) return body;
  }
  return serverCall(request, env.COMMERCE_URL, 'The commerce service', request.method, route.path, body);
}
