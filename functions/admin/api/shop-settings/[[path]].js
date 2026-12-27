// The shop settings pages' server side: admin.giddys.ca/admin/api/shop-settings/... for admin.giddys.ca/tax, /test-shop, /testers and /giddy
// (Madden, Dec 27: "Don't forget to add admin control panel items if they are low risk"). The settings live on the swap server
// (giddy-key-swaps tax/ and testShop/); this function only lets these reads and saves through, after the shared sign-in, host and
// change checks in cloudflare/functions-lib/admin-api.js. The swap server checks the Access sign-in again (accessGate.js).
// Neither page moves money or touches card keys: tax is a setting the totals read, and the test shop only takes Square sandbox
// cards and Solana devnet tokens.
//
// Pages settings on giddys-ofidcrypt (Production):
//   SWAP_SERVER_URL   optional, the swap server's address (default https://api.giddys.ca)
//
//   GET  tax         the sales tax settings        PUT  tax         { settings }: saves them
//   GET  test-shop   the test shop's on/off and products   PUT  test-shop   { settings }: saves them
//   GET  giddy-guard the GIDDY guards and what checkout would do now   PUT  giddy-guard  { settings }: saves them
//   GET  test-swap   the devnet test swap wallet's address and what it holds (Demo mode swaps, giddy-key-swaps testSwap/); read only
//   GET  testers     the tester list Demo mode reads (giddy-key-swaps testers/)   PUT  testers  { testers }: saves the whole list
import { adminGate, serverCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

const PATHS = { tax: '/api/tax/admin', 'test-shop': '/api/test-shop/admin', testers: '/api/testers/admin', 'giddy-guard': '/api/giddy-guard/admin', 'test-swap': '/api/test-swap/admin' };

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Shop-Settings-Panel');
  if (stop) return stop;
  const method = request.method;
  const [name, ...rest] = [].concat(params?.path || []).map(String);
  const path = Object.hasOwn(PATHS, name || '') && !rest.length ? PATHS[name] : null;
  if (!path || !['GET', 'PUT'].includes(method)) return fail(404, 'Not found');
  let body;
  if (method === 'PUT') {
    body = await readBody(request, 40000);   // the tester list: up to 50 rows with notes
    if (body instanceof Response) return body;
  }
  return serverCall(request, env.SWAP_SERVER_URL || 'https://api.giddys.ca', 'The swap server', method, path, body);
}
