// The cash links admin page's server side: admin.giddys.ca/admin/api/cashlinks (security review, Dec 26). The links live in the
// points engine (src/cashLinks.js there); the rest of each card (ticker, title, picture) lives in the public cashlinks-data.json,
// saved here with the site's own GitHub token (cloudflare/functions-lib/github.js), so no token is typed into or kept by the page.
// Runs only after the checks in cloudflare/functions-lib/admin-api.js; the engine checks the Access sign-in again.
//
//   GET   ''   { cards, links: { id: url }, claimsHere }   cards: the file on the build branch, each with the engine's link
//                                                         (or the file's own until the first save moves it)
//   POST  ''   { cards }   1. the links go to the points engine (the whole set); if that fails, nothing else changes.
//                          2. the cards go to cashlinks-data.json on the build branch and on cloudflare-domains, with no
//                             links in them once the engine answers claims (RECAPTCHA_SECRET set on Railway).
//                          Answers { claimsHere, saved: [branches], failed: [branches] }
import { adminGate, engineCall, withRole, fail, json } from '../../../../cloudflare/functions-lib/admin-api.js';
import { gh, readFile, writeFile } from '../../../../cloudflare/functions-lib/github.js';

const FILE = 'cashlinks-data.json';
// cloudflare-domains is the older Cloudflare branch; it still holds a copy of the file on GitHub, so each save clears it there too.
const ALSO = ['cloudflare-domains'];
const ARCHIVE = 'main'; // the old site's archive: never saved to
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const FIELDS = ['id', 'ticker', 'title', 'imageSrc', 'imageHref', 'cashLink', 'extraClass'];
const MAX_CARDS = 60, MAX_FIELD = 600, MAX_BODY = 64000;

/** The cards the page sent, checked and cut to the known fields. Throws a plain message when something is wrong. */
export function cleanCards(cards) {
  if (!Array.isArray(cards) || !cards.length) throw new Error('There are no cards to save. Press Load Live first.');
  if (cards.length > MAX_CARDS) throw new Error(`At most ${MAX_CARDS} cards can be saved.`);
  const seen = new Set();
  return cards.map((c, i) => {
    if (!c || typeof c !== 'object') throw new Error(`Card ${i + 1} is empty.`);
    const out = {};
    for (const f of FIELDS) {
      const v = c[f] === undefined || c[f] === null ? '' : String(c[f]).trim();
      if (v.length > MAX_FIELD) throw new Error(`The ${f} of card ${i + 1} is too long.`);
      if (v) out[f] = v;
    }
    if (!ID.test(out.id || '')) throw new Error(`Card ${i + 1} needs an ID of small letters, numbers and dashes.`);
    if (seen.has(out.id)) throw new Error(`Two cards have the ID ${out.id}.`);
    seen.add(out.id);
    return out;
  });
}

// On the new site the old eXPB, GIDDY and CADG pages are sections of the tokens page.
export function forNewSite(list) {
  const moved = { bouncyball: 'expb', onegiddy: 'giddy', cadg: 'cadg' };
  return list.map((t) => {
    const m = /^(?:\.\.\/|\/)?(bouncyball|onegiddy|cadg)(?:\.html)?(?:#.*)?$/.exec(t.imageHref || '');
    return m ? { ...t, imageHref: '/tokens#' + moved[m[1]] } : t;
  });
}

async function engine(request, env, method, body) {
  const res = await engineCall(request, env, method, '/v1/panel/cashlinks', body);
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
const message = (data, status) => (data?.error && (data.error.message || data.error)) || `HTTP ${status}`;

async function load(request, env, g) {
  const kept = await engine(request, env, 'GET');
  if (!kept.ok) return fail(kept.status, 'The points engine did not answer: ' + message(kept.data, kept.status));
  const file = await readFile(g, FILE);
  const cards = file ? JSON.parse(file.text) : [];
  const links = kept.data.links || {};
  return json({ cards: cards.map((t) => ({ ...t, cashLink: links[t.id] || t.cashLink || '' })), links, claimsHere: !!kept.data.claimsHere });
}

async function save(request, env, g) {
  const text = await request.text();
  if (text.length > MAX_BODY) return fail(413, 'Too large');
  let body;
  try { body = JSON.parse(text || '{}'); } catch { return fail(400, 'Not JSON'); }
  let cards;
  try { cards = cleanCards(body.cards); } catch (e) { return fail(400, e.message); }

  // 1. The links go to the points engine first. If that fails, nothing is saved anywhere.
  const links = {};
  for (const c of cards) if (c.cashLink) links[c.id] = c.cashLink;
  const kept = await engine(request, env, 'POST', JSON.stringify({ links }));
  if (!kept.ok) return fail(kept.status, 'The links were not saved: ' + message(kept.data, kept.status) + '. Nothing was changed.');
  const claimsHere = !!kept.data.claimsHere;

  // 2. The cards go to GitHub. Once the engine answers claims, the public file carries no cash links.
  const list = forNewSite(claimsHere ? cards.map(({ cashLink, ...rest }) => rest) : cards);
  const out = JSON.stringify(list, null, 2) + '\n';
  const saved = [], failed = [];
  for (const branch of [...new Set([g.branch, ...ALSO])].filter((b) => b !== ARCHIVE)) {
    try {
      const now = await readFile(g, FILE, branch);
      if (now && now.text === out) { saved.push(branch); continue; }
      const r = await writeFile(g, FILE, branch, out, 'Update via CashLinks Manager\n\nSaved at admin.giddys.ca/cashlinks.', now?.sha);
      (r.status === 200 || r.status === 201 ? saved : failed).push(branch);
    } catch {
      failed.push(branch);
    }
  }
  return json({ claimsHere, saved, failed }, failed.length && !saved.length ? 502 : 200);
}

export async function onRequest({ request, env, params }) {
  const stop = await adminGate(request, env, 'X-Cashlinks-Panel');
  if (stop) return stop;
  if ([].concat(params?.path || []).length) return fail(404, 'Not found');
  if (request.method !== 'GET' && request.method !== 'POST') return fail(405, 'Use GET or POST.');
  const g = gh(env, 'giddys-cashlinks-admin');
  if (!g.token) return fail(503, 'Saving is not set up yet: the Pages project needs the BLOG_GITHUB_TOKEN secret.');
  return withRole(request, env, request.method === 'GET' ? 'cashlinks.view' : 'cashlinks.edit', async () => {
    try {
      return request.method === 'GET' ? await load(request, env, g) : await save(request, env, g);
    } catch (e) {
      return fail(502, String(e?.message || e));
    }
  });
}
