// The cash links admin page's server side: admin.giddys.ca/admin/api/cashlinks (security review, Dec 26: the links leave the
// public cashlinks-data.json and live in the points engine, src/cashLinks.js there). This function only passes two requests on,
// after the checks in cloudflare/functions-lib/admin-api.js; the engine checks the Access sign-in again. No secret is shared.
//
//   GET   ''   { links: { id: url }, claimsHere }   claimsHere: the engine answers claims (RECAPTCHA_SECRET set on Railway)
//   POST  ''   { links: { id: url } }               replaces the whole set
import { adminGate, engineCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Cashlinks-Panel');
  if (stop) return stop;
  if ([].concat(params?.path || []).length) return fail(404, 'Not found');
  if (request.method === 'GET') return engineCall(request, env, 'GET', '/v1/panel/cashlinks');
  if (request.method !== 'POST') return fail(405, 'Use GET or POST.');
  const body = await readBody(request, 32000);
  if (body instanceof Response) return body;
  return engineCall(request, env, 'POST', '/v1/panel/cashlinks', body);
}
