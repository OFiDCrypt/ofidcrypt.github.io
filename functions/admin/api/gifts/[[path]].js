// The card gifts page's server side: admin.giddys.ca/admin/api/gifts/... (Madden, Dec 25: "add a collectible card gift ... to admin
// panel where we can set a message and set a card and have user collect on next log in"). The gifts live in the points engine
// (src/cardGifts.js there): this function only lets four requests through, after the shared sign-in, host and change checks in
// cloudflare/functions-lib/admin-api.js. The engine checks the Access sign-in again and logs every change.
//
//   GET    ''                  the cards that can be given, the gifts set so far and the gift lines of the change log
//   GET    players?find=text   the player search (a name, or the "Account ending" the app shows)
//   POST   ''                  { playerId, card, message }
//   DELETE <giftId>            cancels a gift that is still waiting
import { adminGate, engineCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

const GIFT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Gifts-Panel');
  if (stop) return stop;
  const method = request.method;
  const parts = [].concat(params?.path || []).map(String);
  if (parts.length > 1) return fail(404, 'Not found');
  const [what] = parts;
  let path = null;
  if (method === 'GET' && !what) path = '/v1/panel/gifts';
  else if (method === 'GET' && what === 'players') {
    const find = (new URL(request.url).searchParams.get('find') || '').trim().slice(0, 60);
    if (find.length < 2) return fail(400, 'Type at least 2 letters of the name, or 4 characters of the account ending');
    path = `/v1/panel/players?find=${encodeURIComponent(find)}`;
  }
  else if (method === 'POST' && !what) path = '/v1/panel/gifts';
  else if (method === 'DELETE' && GIFT.test(what || '')) path = `/v1/panel/gifts/${what}`;
  if (!path) return fail(404, 'Not found');
  let body;
  if (method === 'POST') {
    body = await readBody(request, 4000);
    if (body instanceof Response) return body;
  }
  return engineCall(request, env, method, path, body);
}
