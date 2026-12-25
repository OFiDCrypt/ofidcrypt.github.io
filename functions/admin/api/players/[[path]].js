// The player table's server side: admin.giddys.ca/admin/api/players (Madden, Dec 25: "I need access to player table and full IDs too
// with a copy button for ID"; and a predictive player field everywhere a player is chosen). Read only: one GET, passed to the points
// engine's /v1/panel/players (src/playersPanel.js there) after the shared sign-in and host checks in cloudflare/functions-lib/admin-api.js.
// The Players page and the shared player picker (admin/player-picker.js) on the Gifts and Control pages use it.
//
//   GET ''?find=text&page=n    50 players a page, newest first; find: part of a name, or an account ending or a whole id
import { adminGate, engineCall, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Players-Panel');
  if (stop) return stop;
  if (request.method !== 'GET' || [].concat(params?.path || []).length) return fail(404, 'Not found');
  const q = new URL(request.url).searchParams;
  const find = (q.get('find') || '').trim().slice(0, 60), page = Math.max(1, Math.min(10000, parseInt(q.get('page') || '1', 10) || 1));
  const qs = new URLSearchParams({ ...(find.length >= 2 ? { find } : {}), ...(page > 1 ? { page: String(page) } : {}) }).toString();
  return engineCall(request, env, 'GET', `/v1/panel/players${qs ? `?${qs}` : ''}`);
}
