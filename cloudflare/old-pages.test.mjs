// Every page of the original ofidcrypt.com site still lands somewhere on the Cloudflare site, on every
// domain that serves it, with no loops and no dead ends. Also checks the OLD_PAGES table itself.
// Run: node cloudflare/old-pages.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const copy = join(mkdtempSync(join(tmpdir(), 'old-pages-')), 'middleware.mjs');
writeFileSync(copy, readFileSync(join(root, 'functions/_middleware.js')));
const { onRequest, OLD_PAGES, SITES, oldPagePath } = await import(copy);

// The 46 HTML pages of the original site (main at 5f48c9b, 18 Sep 2026).
const ORIGINAL = `404 bouncyball cadg callback cashlinks-updater cashlinks discover docs/ga1 docs/giddy-data
docs/kin-proposal docs/la1 docs/la2 docs/main docs/pa1 docs/pressrelease1 docs/privacy-policy docs/thewhitepaper
docs/visastablecoins docs/whitepaper docs/whitepaper2 docs/whitepaperloop explore explore/app-featured-hvr
explore/app-featured-phantom game/app-play-backup game/app-play game/blinko game/play index kincommunity ofidkid
ofidtales onegiddy pages/about pages/affiliate pages/kinnected pages/livestream posts-page2 promote
promote/client-directory redeem-backup redeem shop swap-test test-sdk wallet`.split(/\s+/);
assert.equal(ORIGINAL.length, 46, 'original page list');

// What the Cloudflare build serves: every HTML file in the repository, minus what leave-out.mjs drops.
const SKIP = new Set(['node_modules', '.git', 'dist', 'mobile', 'tests', 'vendor']);
const files = new Set();
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.html')) files.add('/' + relative(root, p));
  }
})(root);
const leftOut = [...readFileSync(join(root, 'cloudflare/leave-out.mjs'), 'utf8').matchAll(/'([^']+\.html)'/g)].map((m) => '/' + m[1]);
for (const f of leftOut) files.delete(f);

// A stand-in for Pages' asset server: /x serves x.html, /x/ serves x/index.html, and the other spellings redirect.
const html = (body) => new Response(body, { status: 200, headers: { 'Content-Type': 'text/html' } });
const ASSETS = {
  async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p.endsWith('/index.html') && files.has(p)) return new Response(null, { status: 308, headers: { Location: p.slice(0, -10) } });
    if (p.endsWith('.html') && files.has(p)) return new Response(null, { status: 308, headers: { Location: p.slice(0, -5) } });
    if (p.endsWith('/') && files.has(p + 'index.html')) return html('page ' + p);
    if (!p.endsWith('/') && files.has(p + '.html')) return html('page ' + p);
    if (!p.endsWith('/') && files.has(p + '/index.html')) return new Response(null, { status: 308, headers: { Location: p + '/' } });
    return new Response('not found', { status: 404 });
  },
};
const env = { ASSETS };
const ours = (host) => Object.hasOwn(SITES, host) || host === 'www.ofidcrypt.com' || host.endsWith('.pages.dev');

// Follow an address to where it lands: at most 6 hops, never the same address twice.
async function land(address) {
  const seen = [];
  let url = new URL(address);
  for (let hop = 0; hop < 7; hop++) {
    const key = url.origin + url.pathname + url.search;
    assert.ok(!seen.includes(key), `loop: ${[...seen, key].join(' -> ')}`);
    seen.push(key);
    const request = new Request(url.toString());
    const res = await onRequest({ request, env, next: async () => ASSETS.fetch(request) });
    if (res.status === 200) return { url, hops: hop };
    if (url.hostname === 'admin.giddys.ca' && [403, 503].includes(res.status)) return { url, hops: hop };   // behind the admin sign-in
    assert.ok(res.status >= 300 && res.status < 400, `${address}: ${res.status} at ${url}`);
    const next = new URL(res.headers.get('Location'), url);
    assert.ok(ours(next.hostname), `${address}: leaves the project for ${next}`);
    url = next;
  }
  assert.fail(`${address}: more than 6 hops`);
}

const HOSTS = ['www.ofidcrypt.com', 'ofidcrypt.com', 'giddys.ca', 'shop.giddys.ca', 'wallet.giddys.ca', 'commerce.ofidcrypt.com', 'cadgold.ca', 'giddys-ofidcrypt.pages.dev'];
let n = 0;
for (const host of HOSTS) {
  for (const page of ORIGINAL) {
    for (const form of page === 'index' ? ['/', '/index.html'] : [`/${page}`, `/${page}.html`]) {
      await land(`https://${host}${form}`);
      n++;
    }
  }
}

// The table itself: known statuses, full https addresses on project domains, old addresses spelled as matched,
// and every line's new address lands without coming back to an old address.
for (const [old, line] of Object.entries(OLD_PAGES)) {
  assert.ok(['decided', 'suggested'].includes(line.status), `${old}: status ${line.status}`);
  assert.equal(old, oldPagePath(old), `${old}: write it lower case, without .html or a closing slash`);
  const to = new URL(line.to);
  assert.equal(to.protocol, 'https:', `${old}: https only`);
  assert.ok(ours(to.hostname), `${old}: ${line.to} is not one of the project's domains`);
  assert.ok(!Object.hasOwn(OLD_PAGES, oldPagePath(to.pathname)) || to.hostname !== 'www.ofidcrypt.com', `${old}: points at another old address`);
  n++;
}
assert.equal(OLD_PAGES['/pages/livestream'].status, 'decided', 'livestream is retired (Madden, 21 Dec)');
assert.equal(OLD_PAGES['/cashlinks'].status, 'decided', 'cash links forward (Madden, 21 Dec)');
assert.ok(!Object.hasOwn(OLD_PAGES, '/shop') && !Object.hasOwn(OLD_PAGES, '/wallet'), "team 1's pages are not redirected here");

// Particular cases.
const hop1 = async (address) => {
  const request = new Request(address);
  const res = await onRequest({ request, env, next: async () => ASSETS.fetch(request) });
  return { status: res.status, location: res.headers.get('Location') };
};
const cases = [
  ['https://www.ofidcrypt.com/cashlinks.html?ref=card7', 'https://giddys.ca/cashlinks?ref=card7'],   // query kept
  ['https://www.ofidcrypt.com/redeem?code=AB12', 'https://giddys.ca/redeem?code=AB12'],
  ['https://www.ofidcrypt.com/pages/livestream.html', 'https://www.ofidcrypt.com/'],
  ['https://www.ofidcrypt.com/bouncyball.html', 'https://giddys.ca/tokens#expb'],
  ['https://giddys.ca/ofidtales?x=1', 'https://giddys.ca/?x=1'],
  ['https://www.ofidcrypt.com/docs/', 'https://docs.ofidcrypt.com/resources/white-papers'],   // the viewers' folder had no page
  ['https://www.ofidcrypt.com/docs', 'https://docs.ofidcrypt.com/resources/white-papers'],
];
for (const stays of ['https://www.ofidcrypt.com/docs/whitepaper', 'https://www.ofidcrypt.com/docs/privacy-policy']) {
  assert.notEqual((await hop1(stays)).status, 301, `${stays} stays where it is`);
  n++;
}
for (const [from, to] of cases) {
  const r = await hop1(from);
  assert.equal(r.status, 301, from);
  assert.equal(r.location, to, from);
  n++;
}
for (const already of ['https://giddys.ca/cashlinks', 'https://giddys.ca/cashlinks.html?ref=1', 'https://giddys.ca/redeem']) {
  assert.notEqual((await hop1(already)).status, 301, `${already} must not redirect to itself`);
  n++;
}
for (const folder of ['https://blinko.giddys.ca/cashlinks', 'https://docs.ofidcrypt.com/docs/main']) {
  const r = await hop1(folder);
  assert.ok(!(r.location || '').startsWith('https://giddys.ca') && !(r.location || '').startsWith('https://docs.ofidcrypt.com/introduction'), `${folder}: folder domains keep their own addresses`);
  n++;
}

console.log(`old pages: ${n} checks passed`);
