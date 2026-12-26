// The orders page's server side: admin.giddys.ca/admin/api/orders/... (Madden, Dec 26: "Refunds and receipts"). The orders live on the
// swap server (giddy-key-swaps orders.js); this function only lets two requests through, after the shared sign-in, host and change
// checks in cloudflare/functions-lib/admin-api.js. The swap server checks the Access sign-in again (accessGate.js), so no secret is
// shared between Cloudflare and Railway.
//
// Pages settings on giddys-ofidcrypt (Production):
//   SWAP_SERVER_URL   optional, the swap server's address (default https://api.giddys.ca)
//
//   GET   ''              the newest orders, token and card, with delivery details, receipts and refunds
//   POST  <id>/refund     { amount?: "12.50", reason?, requestKey }: refunds all or part of a card order through the card processor
import { adminGate, serverCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

const ORDER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Orders-Panel');
  if (stop) return stop;
  const method = request.method;
  const [id, what, ...rest] = [].concat(params?.path || []).map(String);
  let path = null;
  if (method === 'GET' && !id) path = '/api/payments/admin/orders';
  else if (method === 'POST' && ORDER.test(id || '') && what === 'refund' && !rest.length) path = `/api/payments/admin/orders/${id}/refund`;
  if (!path) return fail(404, 'Not found');
  let body;
  if (method === 'POST') {
    body = await readBody(request, 2000);
    if (body instanceof Response) return body;
  }
  return serverCall(request, env.SWAP_SERVER_URL || 'https://api.giddys.ca', 'The swap server', method, path, body);
}
