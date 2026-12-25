// The control panel's server side: admin.giddys.ca/admin/api/control/... (Madden, Dec 25: display switches and testers in the panel;
// anything that moves real value or holds a secret stays in Railway).
//
// The sign-in, host and change checks and the call to the points engine are the shared ones in cloudflare/functions-lib/admin-api.js
// (Dec 25 tidy-up; behaviour unchanged). This file only says which four requests may pass to the engine's /v1/panel routes, which
// change display switches and testers only (no keys, no main-network awards, no points). No secret is shared between Cloudflare
// and Railway: the engine checks the Access sign-in again.
//
// Pages settings on giddys-ofidcrypt (Production):
//   ENGINE_URL   the points engine, e.g. https://points-engine-production-7298f7d8.up.railway.app
//   PANEL_KEY    optional secret: the same value as PANEL_KEY on the engine, if one is ever set there
//
//   GET    ''                  switches, testers, the Railway-only facts and the change log
//   PATCH  switches            { nftCards?: ['web','android','ios'], testOneIn?: n }
//   PATCH  testers/<playerId>  { enabled?, awardWallet? }
//   DELETE testers/<playerId>
import { adminGate, engineCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

const PLAYER = /^p_[A-Za-z0-9]{8,32}$/;

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Control-Panel');
  if (stop) return stop;
  const method = request.method;
  const [what, id] = [].concat(params?.path || []).map(String);
  let path = null;
  if (method === 'GET' && !what) path = '/v1/panel';
  else if (method === 'PATCH' && what === 'switches' && !id) path = '/v1/panel/switches';
  else if ((method === 'PATCH' || method === 'DELETE') && what === 'testers' && PLAYER.test(id || '')) path = `/v1/panel/testers/${id}`;
  if (!path) return fail(404, 'Not found');
  let body;
  if (method === 'PATCH') {
    body = await readBody(request, 4000);
    if (body instanceof Response) return body;
  }
  return engineCall(request, env, method, path, body);
}
