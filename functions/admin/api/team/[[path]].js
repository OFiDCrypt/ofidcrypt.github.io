// The Team and roles page's server side: <admin address>/admin/api/team/... for the Team and roles page (staff roles step 3, Jan 2,
// 2027). The staff list lives in the account service (points-engine repo, account-service/src/staff); this function only lets these
// requests through, after the shared sign-in, host and change checks (cloudflare/functions-lib/admin-api.js), with the Access
// sign-in passed on. The account service checks the role itself (team.view to see, team.edit to change: owners only) and logs
// every change.
//
// Pages settings: ACCOUNTS_URL (the account service), as for staff roles.
//   GET    team            the staff list (with ownersSet: whether PANEL_OWNER_EMAILS is set, which adding staff needs)
//   GET    team/roles      the roles and what each may do
//   POST   team            { email, name, role, scope }: adds someone
//   PUT    team/<id>       { name?, role?, scope? }
//   DELETE team/<id>      removes someone (the log still names them)
import { adminGate, panelSite, serverCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The account service path for a request, or null when it isn't one of the five. */
export function routeFor(method, parts, site = 'giddys') {
  const [what, ...rest] = parts;
  if (rest.length) return null;
  if (method === 'GET' && !what) return `/v1/staff?site=${site}`;
  if (method === 'GET' && what === 'roles') return '/v1/staff/roles';
  if (method === 'POST' && !what) return `/v1/staff?site=${site}`;
  if ((method === 'PUT' || method === 'DELETE') && ID.test(what || '')) return `/v1/staff/${what}?site=${site}`;
  return null;
}

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Team-Panel');
  if (stop) return stop;
  if (!env.ACCOUNTS_URL) return fail(503, 'Not set up yet (ACCOUNTS_URL).');
  const path = routeFor(request.method, [].concat(params?.path || []).map(String), panelSite(request));
  if (!path) return fail(404, 'Not found');
  let body;
  if (request.method === 'POST' || request.method === 'PUT') {
    body = await readBody(request, 2000);
    if (body instanceof Response) return body;
  }
  return serverCall(request, env.ACCOUNTS_URL, 'The account service', request.method, path, body);
}
