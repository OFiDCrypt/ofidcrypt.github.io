// The Stores page's server side: admin.ofidcrypt.com/admin/api/stores/... for admin.ofidcrypt.com/stores (Madden, Jan 2, 2027,
// "Selling first"). Businesses, their stores and free plan grants live in OFiDCrypt Commerce (points-engine repo,
// account-service/src/commerce/staffStores.js and grants.js); this function only lets these requests through, after the shared
// sign-in, host and change checks (cloudflare/functions-lib/admin-api.js), with the Access sign-in passed on. Commerce checks
// the role itself (stores.view: owner and admins; stores.grant: owner only) and logs every grant change in the activity log.
//
// Pages settings: COMMERCE_URL (the commerce service), as for Concierge and Store plans.
//   GET  stores?show=open|closed|all   businesses with their stores, plan, free grant, seller terms and store email status
//   POST stores/<business id>/grant    { plan, endsOn, note } gives a free Plus or Pro grant, or changes the open one
//   POST stores/<business id>/grant/end   ends the open grant now
//   GET  stores/<store id>/products    one store's products as its seller saved them, read only (product editor, selling step 2)
import { adminGate, serverCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STORE_ID = /^[a-z0-9][a-z0-9-]{0,62}$/; // a store: "st-" and 12 letters and digits, or "giddys"
const SHOWS = ['open', 'closed', 'all'];
const BASE = '/v1/commerce/staff/stores';

/** The commerce path for a request, or null when it isn't one of these routes. */
export function routeFor(method, parts, search = '') {
  const [id, what, end, ...rest] = parts;
  if (rest.length) return null;
  if (method === 'GET' && !id) {
    const show = new URLSearchParams(search).get('show') || 'open';
    return SHOWS.includes(show) ? `${BASE}?show=${show}` : null;
  }
  if (method === 'GET' && STORE_ID.test(id || '') && what === 'products' && !end) return `${BASE}/${id}/products`;
  if (method !== 'POST' || !ID.test(id || '') || what !== 'grant') return null;
  if (!end) return `${BASE}/${id}/grant`;
  return end === 'end' ? `${BASE}/${id}/grant/end` : null;
}

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Stores-Panel');
  if (stop) return stop;
  if (!env.COMMERCE_URL) return fail(503, 'Not set up yet (COMMERCE_URL).');
  const path = routeFor(request.method, [].concat(params?.path || []).map(String), new URL(request.url).search);
  if (!path) return fail(404, 'Not found');
  let body;
  if (request.method === 'POST') {
    body = await readBody(request, 2000);
    if (body instanceof Response) return body;
  }
  return serverCall(request, env.COMMERCE_URL, 'The commerce service', request.method, path, body);
}
