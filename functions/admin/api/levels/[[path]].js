// The Builder levels page's server side: admin.giddys.ca/admin/api/levels/... (Madden, Dec 29: "The blinko builder needs an option to
// submit level to admin for review"). The page is admin/levels.html.
//
// Players send levels from Blinko's world builder (blinko.giddys.ca/builder/, js/submit.js) to the points engine (POST /v1/levels/submissions,
// src/levelSubmissions.js there), which keeps each level as it was sent. Here a reviewer reads the list, opens one with its level, plays it
// in the builder and approves or rejects it with a note the player sees. Approving changes nothing in the game.
//
// Locks: the shared ones in cloudflare/functions-lib/admin-api.js (only on admin.giddys.ca, the Cloudflare Access sign-in checked again,
// changes only from the page itself with X-Levels-Panel and an admin.giddys.ca Origin). This file only says which requests may pass.
//
//   GET    ''?status=pending|approved|rejected|all   the list (no level data)
//   GET    <id>                                      one level, with its pieces
//   POST   <id>/decide  { decision, note }           approved or rejected, only while it waits
import { adminGate, engineCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

const ID = /^lv_[A-Za-z0-9_-]{6,40}$/;
const STATUSES = ['pending', 'approved', 'rejected', 'all'];

/** The engine path for this request, or null when it isn't one of the allowed ones (pure, tested in cloudflare/admin-levels.test.mjs). */
export function routeFor(method, parts, search = '') {
  const [id, what, extra] = [].concat(parts || []).map(String);
  if (extra) return null;
  if (method === 'GET' && !id) {
    const status = new URLSearchParams(search).get('status');
    return `/v1/panel/levels${STATUSES.includes(status) ? `?status=${status}` : ''}`;
  }
  if (!ID.test(id || '')) return null;
  if (method === 'GET' && !what) return `/v1/panel/levels/${id}`;
  if (method === 'POST' && what === 'decide') return `/v1/panel/levels/${id}/decide`;
  return null;
}

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Levels-Panel');
  if (stop) return stop;
  const path = routeFor(request.method, params?.path, new URL(request.url).search);
  if (!path) return fail(404, 'Not found');
  let body;
  if (request.method === 'POST') {
    const text = await readBody(request, 2000);   // a JSON string, or a Response when too big or not JSON
    if (text instanceof Response) return text;
    const got = JSON.parse(text) || {};
    const decision = String(got.decision || '');
    if (decision !== 'approved' && decision !== 'rejected') return fail(400, "decision must be 'approved' or 'rejected'");
    body = JSON.stringify({ decision, note: String(got.note || '').slice(0, 500) });   // only these two fields reach the engine
  }
  return engineCall(request, env, request.method, path, body);
}
