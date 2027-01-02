// Who is signed in to admin.giddys.ca and what their role lets them do (staff roles, Jan 2, 2027). The admin pages can read it to
// show only what the person can use; the servers behind each page check the role again on their own.
//   GET  { email, role, owner, can }   owner: true means everything (can is then empty)
import { adminGate, whoIs, json, fail } from '../../../cloudflare/functions-lib/admin-api.js';

export async function onRequest({ request, env }) {
  const stop = await adminGate(request, env, 'X-Admin-Me');
  if (stop) return stop;
  if (request.method !== 'GET') return fail(405, 'GET only');
  const who = await whoIs(request, env);
  if (who.error) return fail(who.error.status, who.error.message);
  return json({ email: who.email, role: who.role, owner: who.owner, can: who.can });
}
