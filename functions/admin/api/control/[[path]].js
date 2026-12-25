// The control panel's server side: admin.giddys.ca/admin/api/control/... (Madden, Dec 25: display switches and testers in the panel;
// anything that moves real value or holds a secret stays in Railway).
//
// Only on admin.giddys.ca, only after the Cloudflare Access sign-in (checked again here, as the blog editor does), and changes only from the
// control panel itself (its own header and an admin.giddys.ca Origin). It passes four requests on to the points engine's /v1/panel routes
// with the Access sign-in itself (X-Panel-Access), which the engine checks again; those routes change display switches and testers only
// (no keys, no main-network awards, no points). No secret is shared between Cloudflare and Railway.
//
// Pages settings on giddys-ofidcrypt (Production):
//   ENGINE_URL   the points engine, e.g. https://points-engine-production-7298f7d8.up.railway.app
//   PANEL_KEY    optional secret: the same value as PANEL_KEY on the engine, if one is ever set there
//
//   GET    ''                  switches, testers, the Railway-only facts and the change log
//   PATCH  switches            { nftCards?: ['web','android','ios'], testOneIn?: n }
//   PATCH  testers/<playerId>  { enabled?, awardWallet? }
//   DELETE testers/<playerId>

import { accessCheck, ADMIN_HOST } from '../../../_middleware.js';

function accessToken(request) {
  const h = request.headers.get('Cf-Access-Jwt-Assertion');
  if (h) return h.trim();
  const m = /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(request.headers.get('Cookie') || '');
  return m ? m[1] : '';
}

const NO_STORE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...NO_STORE } });
const fail = (status, error) => json({ error }, status);
const PLAYER = /^p_[A-Za-z0-9]{8,32}$/;

export async function onRequest({ request, env, params }) {
  const url = new URL(request.url);
  if (url.hostname !== (env.ADMIN_HOST_OVERRIDE || ADMIN_HOST)) return fail(404, 'Not found');
  const check = await accessCheck(request, env);
  if (!check.ok) return fail(check.status, 'Sign in through Cloudflare Access first.');
  const method = request.method;
  if (method !== 'GET' && (request.headers.get('X-Control-Panel') !== '1' || request.headers.get('Origin') !== url.origin)) return fail(403, 'Changes are only accepted from the control panel.');
  if (!env.ENGINE_URL) return fail(503, 'The control panel is not set up yet (ENGINE_URL).');

  const [what, id] = [].concat(params?.path || []).map(String);
  let path = null;
  if (method === 'GET' && !what) path = '/v1/panel';
  else if (method === 'PATCH' && what === 'switches' && !id) path = '/v1/panel/switches';
  else if ((method === 'PATCH' || method === 'DELETE') && what === 'testers' && PLAYER.test(id || '')) path = `/v1/panel/testers/${id}`;
  if (!path) return fail(404, 'Not found');

  let body;
  if (method === 'PATCH') {
    const text = await request.text();
    if (text.length > 4000) return fail(413, 'Too large');
    try { body = JSON.stringify(JSON.parse(text || '{}')); } catch { return fail(400, 'Not JSON'); }
  }
  const res = await fetch(String(env.ENGINE_URL).replace(/\/+$/, '') + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Panel-Access': accessToken(request), ...(env.PANEL_KEY ? { 'X-Panel-Key': env.PANEL_KEY } : {}), 'X-Panel-User': 'admin' },
    body,
  }).catch(() => null);
  if (!res) return fail(502, 'The points engine did not answer.');
  const data = await res.json().catch(() => ({ error: 'bad answer' }));
  return json(data, res.status);
}
