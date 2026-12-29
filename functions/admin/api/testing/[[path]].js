// The Testing pages' server side: admin.giddys.ca/admin/api/testing/... (Madden, Dec 29: tester setup in sub-menus, NFT classes,
// demo versus live, the test switches in one place). The sign-in, host and change checks and the call to the points engine are the
// shared ones in cloudflare/functions-lib/admin-api.js. This file only says which requests may pass to the engine's Testing routes
// (src/testingPanel.js there): testers, test drops, faucet amounts and card series. No keys, no main-network awards, no points.
//
//   GET    ''                          the whole Testing view
//   POST   owner                       { playerId }  the one built-in tester (follows his account)
//   POST   railway-import              copies the old Railway tester list into the panel
//   PATCH  drops                       { on?, oneIn?, holdMax? }
//   PATCH  faucet                      { drip: { <token>: whole } }
//   PATCH  series/<id>                 { state: preview | live | hidden }
//   PATCH  features/<id>               { state: off | testers | everyone }  a game feature (Plinko bonus round, world builder)
//   GET    history/<playerId>          a player's ways in and the joins that moved their id
//   PATCH  testers/<playerId>, DELETE testers/<playerId>   the same tester routes as the Control panel
import { adminGate, engineCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

const PLAYER = /^p_[A-Za-z0-9]{8,32}$/;
const SERIES = /^[a-z0-9-]{1,40}$/;

/** The engine path for this request, or null when it isn't one of the allowed ones (pure, tested in admin/test). */
export function routeFor(method, parts) {
  const [what, id] = [].concat(parts || []).map(String);
  if (method === 'GET' && !what) return '/v1/panel/testing';
  if (method === 'GET' && what === 'history' && PLAYER.test(id || '')) return `/v1/panel/players/${id}/history`;
  if (method === 'POST' && (what === 'owner' || what === 'railway-import') && !id) return `/v1/panel/testing/${what}`;
  if (method === 'PATCH' && (what === 'drops' || what === 'faucet') && !id) return `/v1/panel/testing/${what}`;
  if (method === 'PATCH' && what === 'series' && SERIES.test(id || '')) return `/v1/panel/testing/series/${id}`;
  if (method === 'PATCH' && what === 'features' && SERIES.test(id || '')) return `/v1/panel/testing/features/${id}`;
  if ((method === 'PATCH' || method === 'DELETE') && what === 'testers' && PLAYER.test(id || '')) return `/v1/panel/testers/${id}`;
  return null;
}

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Testing-Panel');
  if (stop) return stop;
  const method = request.method;
  const path = routeFor(method, params?.path);
  if (!path) return fail(404, 'Not found');
  let body;
  if (method === 'PATCH' || method === 'POST') {
    body = await readBody(request, 4000);
    if (body instanceof Response) return body;
  }
  return engineCall(request, env, method, path, body);
}
