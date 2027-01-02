// The store plans page's server side: admin.ofidcrypt.com/admin/api/plans for admin.ofidcrypt.com/plans (Madden, Jan 2, 2027: "lay
// that out and keep it for testers only for now so I can see and amend as needed"). The plans live in OFiDCrypt Commerce
// (points-engine repo, account-service/src/commerce/plans.js); this function only lets these two requests through, after the shared
// sign-in, host and change checks (cloudflare/functions-lib/admin-api.js), with the Access sign-in passed on. Commerce checks the
// role itself (plans.view: owner and admins; plans.edit: owner only) and logs every save in the shared activity log.
//
// Pages settings: COMMERCE_URL (the commerce service), as for Concierge.
//   GET  plans   the three plans with prices, fees, what's included, Coming soon, and whether prices are public
//   PUT  plans   { plans: [...], pricesPublic } saves them all
import { adminGate, serverCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

const PATH = '/v1/commerce/staff/plans';

/** The commerce path for a request, or null when it isn't one of the two. */
export function routeFor(method, parts) {
  if (parts.length) return null;
  return method === 'GET' || method === 'PUT' ? PATH : null;
}

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Plans-Panel');
  if (stop) return stop;
  if (!env.COMMERCE_URL) return fail(503, 'Not set up yet (COMMERCE_URL).');
  const path = routeFor(request.method, [].concat(params?.path || []).map(String));
  if (!path) return fail(404, 'Not found');
  let body;
  if (request.method === 'PUT') {
    body = await readBody(request, 8000);
    if (body instanceof Response) return body;
  }
  return serverCall(request, env.COMMERCE_URL, 'The commerce service', request.method, path, body);
}
