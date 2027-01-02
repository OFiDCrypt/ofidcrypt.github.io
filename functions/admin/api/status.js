// The System status page's server side: admin.giddys.ca/admin/api/status (Madden, Dec 25: "a system status area ... where all
// Cloudflare services are listed and Codemagic etc."). GET only: it changes nothing anywhere.
//
// Runs every check in cloudflare/functions-lib/status-checks.js at once, each with its own time limit, and answers
// { checkedAt, groups: [{ id, name, about, items: [{ name, state, detail, ms, link }] }], keys: [{ env, name, allows, how, set }] }.
// state: up, slow, down, key (needs a key that isn't set yet) or info. Keys come from the Pages settings and never leave here.
// About 30 outside requests a check, under the 50 a Pages function may make.
import { adminGate, withRole, json, fail } from '../../../cloudflare/functions-lib/admin-api.js';
import { GROUPS, KEYS, SLOW_MS, TIMEOUT_MS, RAILWAY_PROJECTS } from '../../../cloudflare/functions-lib/status-checks.js';

const timed = async (fn) => { const t = Date.now(); try { return { ...(await fn()), ms: Date.now() - t }; } catch (e) { return { state: 'down', detail: e.name === 'TimeoutError' ? `no answer in ${TIMEOUT_MS / 1000} s` : 'could not be reached', ms: Date.now() - t }; } };
const get = (url, opts = {}) => fetch(url, { redirect: 'manual', ...opts, signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': 'giddys-admin-status', ...(opts.headers || {}) } });
const speed = (ms, state = 'up') => (state === 'up' && ms > SLOW_MS ? 'slow' : state);
const short = s => String(s || '').slice(0, 7);
const when = iso => (iso ? new Date(iso).toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : '');

// ---------- one check of each kind ----------
async function http(c) {
  const t = Date.now();
  const r = await get(c.url, { method: 'GET' });
  const ok = c.expect === 'answers' ? r.status < 500 : r.status < 400;
  let detail = `HTTP ${r.status}`;
  if (c.json && ok) { const j = await r.json().catch(() => ({})); detail = `${c.json}: ${j[c.json] ?? 'unknown'}`; if (j[c.json] && !/ok|healthy|up/i.test(String(j[c.json]))) return { state: 'slow', detail }; }
  return { state: speed(Date.now() - t, ok ? 'up' : 'down'), detail };
}
async function health(c) {
  const t = Date.now();
  let r = await get(c.url);
  if (r.status === 404 && c.fallback) { r = await get(c.fallback); return { state: speed(Date.now() - t, r.status < 500 ? 'up' : 'down'), detail: `HTTP ${r.status} (no health details yet: the bot's /api/health is on a side branch)` }; }
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) return { state: 'down', detail: `HTTP ${r.status}` };
  const bits = [];
  if (j.commit) bits.push(`commit ${short(j.commit)}`);
  if (j.db) bits.push(`database ${j.db}`);
  if (j.version) bits.push(`version ${j.version}`);
  if (j.uptimeSec != null) bits.push(`up ${Math.round(j.uptimeSec / 3600)} h`);
  const p = j.parts || {};
  if (p.telegram) bits.push(p.telegram.polling === false ? 'Telegram: not polling' : 'Telegram: polling');
  if (p.trivia) bits.push(`trivia from ${p.trivia.source} (${p.trivia.questions} questions${p.trivia.points ? ', points on' : ''})`);
  const bad = p.telegram && p.telegram.polling === false;
  return { state: speed(Date.now() - t, bad ? 'slow' : 'up'), detail: bits.join(' · ') };
}
async function r2binding(c, env) {
  if (!env[c.binding]) return { state: 'down', detail: `the ${c.binding} binding is missing on this Pages project` };
  const l = await env[c.binding].list({ limit: 1 });
  return { state: 'up', detail: l.objects.length ? 'reads fine' : 'reads fine (empty)' };
}
async function access(c, env) {
  if (!env.ACCESS_TEAM_DOMAIN) return { state: 'down', detail: 'ACCESS_TEAM_DOMAIN is not set' };
  const r = await get(`https://${String(env.ACCESS_TEAM_DOMAIN).replace(/^https?:\/\//, '')}/cdn-cgi/access/certs`);
  return { state: r.ok ? 'up' : 'down', detail: r.ok ? 'signing keys answer; this page opened, so the sign-in works' : `HTTP ${r.status}` };
}

// Cloudflare's API (CF_STATUS_TOKEN, read-only). One function per "what", each returning one or more rows.
async function cf(path, env) {
  const r = await get(`https://api.cloudflare.com/client/v4${path}`, { headers: { Authorization: `Bearer ${env.CF_STATUS_TOKEN}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.success) throw Object.assign(new Error('cf'), { name: 'CloudflareError', status: r.status });
  return j.result;
}
async function cfapi(c, env) {
  if (!env.CF_STATUS_TOKEN || !env.CF_ACCOUNT_ID) return [{ state: 'key', detail: 'Needs CF_STATUS_TOKEN and CF_ACCOUNT_ID (see the keys below)' }];
  const a = `/accounts/${env.CF_ACCOUNT_ID}`;
  try {
    if (c.what === 'pages') {
      const projects = await cf(`${a}/pages/projects`, env);
      return Promise.all(projects.map(async p => {
        const d = (await cf(`${a}/pages/projects/${p.name}/deployments?per_page=1&env=production`, env))[0];
        const st = d?.latest_stage?.status;
        return { name: `Pages ${p.name}`, state: st === 'success' ? 'up' : st === 'failure' ? 'down' : 'slow', detail: d ? `last deploy ${st} ${when(d.created_on)}, ${d.deployment_trigger?.metadata?.branch || ''} ${short(d.deployment_trigger?.metadata?.commit_hash)}` : 'no deploys' };
      }));
    }
    if (c.what === 'workers') {
      const ws = await cf(`${a}/workers/scripts`, env);
      return ws.length ? ws.map(w => ({ name: `Worker ${w.id}`, state: 'up', detail: `last changed ${when(w.modified_on)}` })) : [{ state: 'info', detail: 'no Workers' }];
    }
    if (c.what === 'r2') {
      const b = (await cf(`${a}/r2/buckets`, env)).buckets || [];
      return [{ state: 'up', detail: b.map(x => x.name).join(', ') || 'no buckets' }];
    }
    if (c.what === 'd1kv') {
      const [d1, kv] = await Promise.all([cf(`${a}/d1/database`, env), cf(`${a}/storage/kv/namespaces`, env)]);
      return [{ state: 'info', detail: `${d1.length} D1 databases, ${kv.length} KV namespaces${d1.length + kv.length ? `: ${[...d1.map(x => x.name), ...kv.map(x => x.title)].join(', ')}` : ''}` }];
    }
    if (c.what === 'zones') {
      const z = await cf('/zones?per_page=50', env);
      const off = z.filter(x => x.status !== 'active');
      return [{ state: off.length ? 'down' : 'up', detail: off.length ? `not active: ${off.map(x => `${x.name} (${x.status})`).join(', ')}` : `${z.length} active: ${z.map(x => x.name).join(', ')}` }];
    }
  } catch (e) { return [{ state: 'down', detail: e.status === 403 ? 'the token lacks a permission for this' : 'Cloudflare\'s API did not answer' }]; }
  return [];
}

// Railway's API (RAILWAY_STATUS_TOKEN). One row per service with its latest production deploy.
const RAILWAY_QUERY = 'query($id: String!) { project(id: $id) { name services { edges { node { name serviceInstances { edges { node { latestDeployment { status createdAt } cronSchedule } } } } } } } }';
async function railway(c, env) {
  if (!env.RAILWAY_STATUS_TOKEN) return [{ state: 'key', detail: 'Needs RAILWAY_STATUS_TOKEN (see the keys below)' }];
  const rows = [];
  for (const p of RAILWAY_PROJECTS) {
    const r = await get('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.RAILWAY_STATUS_TOKEN}` }, body: JSON.stringify({ query: RAILWAY_QUERY, variables: { id: p.id } }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.errors) { rows.push({ name: `Railway ${p.name}`, state: 'down', detail: 'Railway\'s API refused the token or did not answer' }); continue; }
    for (const { node: s } of j.data.project.services.edges) {
      const i = s.serviceInstances.edges[0]?.node, d = i?.latestDeployment;
      const st = d?.status;
      rows.push({ name: `${s.name}${i?.cronSchedule ? ' (runs on a schedule)' : ''}`, state: st === 'SUCCESS' ? 'up' : ['FAILED', 'CRASHED'].includes(st) ? 'down' : 'slow', detail: d ? `last deploy ${String(st).toLowerCase()} ${when(d.createdAt)}` : 'no deploy', link: `https://railway.com/project/${p.id}` });
    }
  }
  return rows;
}

// Codemagic's API (CODEMAGIC_TOKEN). One row per app with its last build.
async function codemagic(c, env) {
  if (!env.CODEMAGIC_TOKEN) return [{ state: 'key', detail: 'Needs CODEMAGIC_TOKEN (see the keys below)' }];
  const h = { 'x-auth-token': env.CODEMAGIC_TOKEN };
  const apps = ((await (await get('https://api.codemagic.io/apps', { headers: h })).json().catch(() => ({}))).applications) || [];
  if (!apps.length) return [{ state: 'down', detail: 'Codemagic refused the token or has no apps' }];
  return Promise.all(apps.map(async app => {
    const b = (((await (await get(`https://api.codemagic.io/builds?appId=${encodeURIComponent(app._id)}`, { headers: h })).json().catch(() => ({}))).builds) || [])[0];
    const st = b?.status;
    return { name: app.appName, state: st === 'finished' ? 'up' : ['failed', 'timeout', 'canceled'].includes(st) ? 'down' : b ? 'slow' : 'info', detail: b ? `build ${b.index ?? ''} ${st} ${when(b.finishedAt || b.startedAt)}${b.branch ? `, ${b.branch}` : ''}` : 'no builds yet', link: `https://codemagic.io/app/${app._id}` };
  }));
}

const RUN = { http, health, r2binding, access, cfapi, railway, codemagic };

export async function onRequest({ request, env }) {
  const stop = await adminGate(request, env, 'X-Status-Page');
  if (stop) return stop;
  if (request.method !== 'GET') return fail(405, 'GET only');
  return withRole(request, env, 'status.view', () => checkAll(env));
}

async function checkAll(env) {
  const groups = await Promise.all(GROUPS.map(async g => ({
    id: g.id, name: g.name, about: g.about,
    items: (await Promise.all(g.checks.map(async c => {
      const r = await timed(async () => ({ list: await RUN[c.kind](c, env) }));
      const list = r.list ? [].concat(r.list) : [{ state: r.state, detail: r.detail }];
      return list.map(x => ({ name: x.name || c.name, state: x.state, detail: x.detail || '', ms: r.ms, link: x.link || c.link }));
    }))).flat(),
  })));
  return json({ checkedAt: new Date().toISOString(), groups, keys: KEYS.map(k => ({ ...k, set: !!env[k.env] })) });
}
