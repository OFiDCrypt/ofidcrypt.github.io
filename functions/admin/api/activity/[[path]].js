// The Activity log page's server side: <admin address>/admin/api/activity for the Activity log page (staff roles step 3, Jan 2,
// 2027). Read only: the log lives in the account service and nothing in it can be changed. The account service shows everyone's
// changes to a role with activity.all and a person's own to activity.own (cloudflare/functions-lib/admin-api.js passes the sign-in on).
//
//   GET  activity?before=<id>&limit=<n>   newest first, 50 at a time (at most 100)
import { adminGate, panelSite, serverCall, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Activity-Panel');
  if (stop) return stop;
  if (request.method !== 'GET' || [].concat(params?.path || []).length) return fail(404, 'Not found');
  if (!env.ACCOUNTS_URL) return fail(503, 'Not set up yet (ACCOUNTS_URL).');
  const q = new URL(request.url).searchParams, out = new URLSearchParams({ site: panelSite(request) });
  if (/^\d{1,18}$/.test(q.get('before') || '')) out.set('before', q.get('before'));
  if (/^\d{1,3}$/.test(q.get('limit') || '')) out.set('limit', q.get('limit'));
  return serverCall(request, env.ACCOUNTS_URL, 'The account service', 'GET', `/v1/staff/activity?${out}`);
}
