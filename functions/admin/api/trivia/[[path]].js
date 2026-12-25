// The trivia setup page's server side: admin.giddys.ca/admin/api/trivia/... (Madden, Dec 25: load quizzes and questions, set points,
// nothing in Telegram; Telegram sign-up switch, off; Grok drafts). The quizzes, game settings, points and the sign-up switch live in
// the points engine (src/triviaSetup.js there), and Giddy's bot reads them from it. This function only passes four requests on,
// after the checks in cloudflare/functions-lib/admin-api.js.
//
//   GET    ''          quizzes, game settings, points, sign-up switch, what the bot is using, the trivia change log
//   POST   bank        { quizzes: [...] } the whole bank (the page sends it all; the engine checks every question)
//   PATCH  settings    { game?, points?, signup? }
//   POST   draft       { categories, type, count, difficulty, notes, avoid } a Grok draft, never saved by itself
import { adminGate, engineCall, readBody, fail } from '../../../../cloudflare/functions-lib/admin-api.js';

const ROUTES = {
  'GET ': ['GET', '/v1/panel/trivia', 0],
  'POST bank': ['POST', '/v1/panel/trivia/bank', 1500000],
  'PATCH settings': ['PATCH', '/v1/panel/trivia/settings', 20000],
  'POST draft': ['POST', '/v1/panel/trivia/draft', 60000],
};

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Trivia-Panel');
  if (stop) return stop;
  const parts = [].concat(params?.path || []).map(String);
  const route = parts.length <= 1 && ROUTES[`${request.method} ${parts[0] || ''}`];
  if (!route) return fail(404, 'Not found');
  const [method, path, maxBytes] = route;
  let body;
  if (method !== 'GET') {
    body = await readBody(request, maxBytes);
    if (body instanceof Response) return body;
  }
  return engineCall(request, env, method, path, body, { timeoutMs: path.endsWith('/draft') ? 70000 : 15000 });
}
