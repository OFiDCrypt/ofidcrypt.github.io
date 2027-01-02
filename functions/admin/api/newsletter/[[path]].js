// The Newsletter page's server side: admin.ofidcrypt.com/admin/api/newsletter/test for admin.ofidcrypt.com/newsletter (Tokin,
// Jan 2 2027: "Build the admin button"). The account service (points-engine repo, account-service/src/newsletter) does the sending
// and every guard: owner only, exactly one address, 5 test sends an hour, one activity line without the address. This function only
// lets the one request through, after the shared sign-in, host and change checks (cloudflare/functions-lib/admin-api.js), with the
// Access sign-in passed on.
//
// Pages settings: ACCOUNTS_URL (the account service), as for Team and roles.
//   POST newsletter/test   { to }   sends the test copy of issue 1 to that one address
import { adminGate, panelSite, serverCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

/** The account service path for a request, or null when it isn't the one route. */
export function routeFor(method, parts) {
  return method === 'POST' && parts.length === 1 && parts[0] === 'test' ? '/v1/staff/newsletter/test' : null;
}

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Newsletter-Panel');
  if (stop) return stop;
  if (panelSite(request) !== 'ofidcrypt') return fail(404, 'Not found');   // the newsletter is the OFiDCrypt admin's
  if (!env.ACCOUNTS_URL) return fail(503, 'Not set up yet (ACCOUNTS_URL).');
  const path = routeFor(request.method, [].concat(params?.path || []).map(String));
  if (!path) return fail(404, 'Not found');
  const body = await readBody(request, 1000);
  if (body instanceof Response) return body;
  return serverCall(request, env.ACCOUNTS_URL, 'The account service', 'POST', path, body);
}
