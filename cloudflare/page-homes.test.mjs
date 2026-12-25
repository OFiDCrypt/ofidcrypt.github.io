// Checks that each page is found under one domain only: cloudflare/page-homes.mjs and how functions/_middleware.js
// uses it (redirects to a page's home, canonical tags, noindex headers, sitemaps and robots.txt).
// Run: node cloudflare/page-homes.test.mjs   (no network: the asset server is a stand-in built from the repo's files)
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { loadMiddleware, copyEsm } from './load-middleware.mjs';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');
const M = await loadMiddleware();
const H = await import(join(copyEsm(['cloudflare/page-homes.mjs']), 'cloudflare/page-homes.mjs'));

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };

// ---------- a stand-in for Pages' asset server, with every HTML file in the repo ----------
const SKIP = new Set(['node_modules', '.git', 'dist', 'mobile', 'tests', 'vendor', 'src']);
const files = new Set();
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.html')) files.add('/' + relative(root, p));
  }
})(root);
const html = (body) => new Response(body, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
const ASSETS = {
  async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p.endsWith('/index.html') && files.has(p)) return new Response(null, { status: 308, headers: { Location: p.slice(0, -10) } });
    if (p.endsWith('.html') && files.has(p)) return new Response(null, { status: 308, headers: { Location: p.slice(0, -5) } });
    if (p.endsWith('/') && files.has(p + 'index.html')) return html('page ' + p);
    if (!p.endsWith('/') && files.has(p + '.html')) return html('page ' + p);
    if (!p.endsWith('/') && files.has(p + '/index.html')) return new Response(null, { status: 308, headers: { Location: p + '/' } });
    if (/\.(css|js|png|webp|json|ico|txt|xml|webmanifest)$/.test(p)) return new Response('file', { status: 200, headers: { 'Content-Type': 'text/css' } });
    return new Response('not found', { status: 404 });
  },
};
const hop = async (address, method = 'GET') => {
  const request = new Request(address, { method });
  const res = await M.onRequest({ request, env: { ASSETS }, next: async () => ASSETS.fetch(request) });
  return { status: res.status, location: res.headers.get('Location'), robots: res.headers.get('X-Robots-Tag') };
};
// Follow redirects (Pages' own 308s too) to where the address lands.
const land = async (address) => {
  let url = new URL(address);
  const seen = [];
  for (let i = 0; i < 6; i++) {
    assert.ok(!seen.includes(url.href), `loop: ${[...seen, url.href].join(' -> ')}`);
    seen.push(url.href);
    const r = await hop(url.href);
    if (r.status !== 301 && r.status !== 308) return { url, status: r.status, hops: i };
    url = new URL(r.location, url);
  }
  assert.fail(`${address}: too many hops`);
};

// ---------- the table itself ----------
const fileFor = (p) => [p + '.html', p + '/index.html'].find((f) => files.has(f));
for (const line of H.HOMES) {
  ok(line.path === line.path.toLowerCase() && !line.path.endsWith('.html'), `${line.path}: written lower case without .html`);
  ok(line.path.endsWith('/') ? files.has(line.path + 'index.html') : Boolean(fileFor(line.path)), `${line.path}: page file exists`);
  ok(/^https:\/\/[a-z.]+\.(ca|com)(\/|$)/.test(line.home), `${line.path}: home is a full https address`);
}
for (const p of H.KEEP) ok(Boolean(fileFor(p)), `KEEP ${p}: page file exists`);
// The page files name the same home as the table (what www serves, where the middleware doesn't retag).
for (const line of H.HOMES.filter((l) => !l.path.endsWith('/'))) {
  const canon = /<link rel="canonical" href="([^"]+)"/.exec(read(fileFor(line.path).slice(1)));
  eq(canon && canon[1], line.home, `${line.path}: file's own canonical is its home`);
}
eq(/<link rel="canonical" href="([^"]+)"/.exec(read('apps/giddys-blinko/index.html'))[1], 'https://blinko.giddys.ca/', 'Blinko game canonical');

// ---------- Giddy's pages opened on OFiDCrypt domains go to giddys.ca (and the other way round) ----------
const cases = [
  // www.ofidcrypt.com -> Giddy's
  ['https://www.ofidcrypt.com/tokens', 'https://giddys.ca/tokens'],
  ['https://www.ofidcrypt.com/collectibles', 'https://giddys.ca/collectibles'],
  ['https://www.ofidcrypt.com/blinko', 'https://giddys.ca/blinko'],
  ['https://www.ofidcrypt.com/giddys/', 'https://giddys.ca/'],
  ['https://www.ofidcrypt.com/shop', 'https://shop.giddys.ca/'],
  ['https://www.ofidcrypt.com/tokens?ref=x2', 'https://giddys.ca/tokens?ref=x2'],          // the query is kept
  // www.ofidcrypt.com -> its own docs and blog subdomains
  ['https://www.ofidcrypt.com/learn/', 'https://docs.ofidcrypt.com/'],
  ['https://www.ofidcrypt.com/learn/introduction', 'https://docs.ofidcrypt.com/introduction'],
  ['https://www.ofidcrypt.com/blog/', 'https://blog.ofidcrypt.com/'],
  ['https://www.ofidcrypt.com/blog/canada-launches-solana-etfs', 'https://blog.ofidcrypt.com/canada-launches-solana-etfs'],
  // giddys.ca -> OFiDCrypt
  ['https://giddys.ca/pages/about', 'https://www.ofidcrypt.com/pages/about'],
  ['https://giddys.ca/kincommunity', 'https://www.ofidcrypt.com/kincommunity'],
  ['https://giddys.ca/docs/privacy-policy', 'https://www.ofidcrypt.com/docs/privacy-policy'],
  ['https://giddys.ca/learn/introduction', 'https://docs.ofidcrypt.com/introduction'],
  ['https://giddys.ca/blog/canada-launches-solana-etfs', 'https://blog.ofidcrypt.com/canada-launches-solana-etfs'],
  ['https://giddys.ca/shop', 'https://shop.giddys.ca/'],
  ['https://giddys.ca/giddys/', 'https://giddys.ca/'],                                       // its own home, one address
  // Subdomains that used to show any page of the site as their own
  ['https://blinko.giddys.ca/pages/about', 'https://www.ofidcrypt.com/pages/about'],
  ['https://blinko.giddys.ca/tokens', 'https://giddys.ca/tokens'],
  ['https://docs.ofidcrypt.com/tokens', 'https://giddys.ca/tokens'],
  ['https://docs.ofidcrypt.com/pages/about', 'https://www.ofidcrypt.com/pages/about'],
  ['https://docs.ofidcrypt.com/learn/introduction', 'https://docs.ofidcrypt.com/introduction'],   // the folder's long address
  ['https://blog.ofidcrypt.com/tokens', 'https://giddys.ca/tokens'],
  ['https://blog.ofidcrypt.com/blog/canada-launches-solana-etfs', 'https://blog.ofidcrypt.com/canada-launches-solana-etfs'],
  ['https://shop.giddys.ca/pages/about', 'https://www.ofidcrypt.com/pages/about'],
  ['https://shop.giddys.ca/tokens', 'https://giddys.ca/tokens'],
  ['https://wallet.giddys.ca/tokens', 'https://giddys.ca/tokens'],
  // The wallet belongs with Giddy's shop: its home is wallet.giddys.ca (Madden, 25 Dec)
  ['https://www.ofidcrypt.com/wallet', 'https://wallet.giddys.ca/'],
  ['https://giddys.ca/wallet', 'https://wallet.giddys.ca/'],
  ['https://shop.giddys.ca/wallet', 'https://wallet.giddys.ca/'],
  ['https://commerce.ofidcrypt.com/pages/about', 'https://www.ofidcrypt.com/pages/about'],
  // Coin domains: their front page shows the tokens page; any other page goes home
  ['https://expb.ca/pages/about', 'https://www.ofidcrypt.com/pages/about'],
  ['https://cadgold.ca/tokens', 'https://giddys.ca/tokens'],
];
for (const [from, to] of cases) {
  const r = await hop(from);
  eq([r.status, r.location], [301, to], from);
}

// ---------- pages already at home, front pages, and pages that stay ----------
const stays = [
  'https://www.ofidcrypt.com/', 'https://www.ofidcrypt.com/pages/about', 'https://www.ofidcrypt.com/kincommunity', 'https://www.ofidcrypt.com/docs/privacy-policy',
  'https://giddys.ca/', 'https://giddys.ca/tokens', 'https://giddys.ca/collectibles', 'https://giddys.ca/redeem', 'https://giddys.ca/cashlinks', 'https://giddys.ca/blinko',
  'https://shop.giddys.ca/', 'https://wallet.giddys.ca/', 'https://commerce.ofidcrypt.com/', 'https://expb.ca/', 'https://cadgold.ca/', 'https://giddydollar.com/',
  'https://blinko.giddys.ca/', 'https://blinko.giddys.ca/delete-account', 'https://docs.ofidcrypt.com/', 'https://docs.ofidcrypt.com/introduction', 'https://blog.ofidcrypt.com/',
  // Blinko stays playable where it is (Trip Sheet frames the www copy; saves belong to the address)
  'https://www.ofidcrypt.com/apps/giddys-blinko/', 'https://giddys.ca/apps/giddys-blinko/', 'https://www.ofidcrypt.com/apps/giddys-blinko',
  // KEEP: sign-in return page, wallet, hidden game page
  'https://www.ofidcrypt.com/callback', 'https://giddys.ca/callback', 'https://shop.giddys.ca/callback', 'https://wallet.giddys.ca/callback',
  'https://www.ofidcrypt.com/game/original', 'https://giddys.ca/game/original',
  // pages.dev previews show every page as it is, so a branch can be checked whole
  'https://giddys-ofidcrypt.pages.dev/tokens', 'https://giddys-ofidcrypt.pages.dev/giddys/', 'https://seo-page-homes.giddys-ofidcrypt.pages.dev/learn/',
];
for (const address of stays) eq((await hop(address)).status, 200, `${address} is served where it is`);

// Shared files never move, on any domain
for (const address of ['https://giddys.ca/brands/ofidcrypt/brand.css', 'https://www.ofidcrypt.com/giddys/site.webmanifest', 'https://blinko.giddys.ca/liquidity/core.css',
  'https://docs.ofidcrypt.com/brands/ofidcrypt/brand.css', 'https://www.ofidcrypt.com/learn/search-index.json', 'https://www.ofidcrypt.com/cashlinks-data.json']) {
  ok((await hop(address)).status !== 301, `${address}: shared file stays`);
}
// Only GET and HEAD move; a form post is left alone
eq((await hop('https://www.ofidcrypt.com/tokens', 'POST')).status, 200, 'POST not redirected');
eq((await hop('https://www.ofidcrypt.com/tokens', 'HEAD')).status, 301, 'HEAD redirected like GET');
// A page that doesn't exist stays a 404 here (no hop to another domain's 404)
eq((await hop('https://giddys.ca/no-such-page')).status, 404, 'missing page stays 404');

// Every HTML page of the site, opened on every domain, lands at its home in at most 3 hops, with no loops.
const HOSTS = ['www.ofidcrypt.com', 'giddys.ca', 'shop.giddys.ca', 'wallet.giddys.ca', 'commerce.ofidcrypt.com', 'expb.ca', 'blinko.giddys.ca', 'docs.ofidcrypt.com', 'blog.ofidcrypt.com'];
const pages = [...files].filter((f) => !f.startsWith('/admin/')).map((f) => f.replace(/\/index\.html$/, '/').replace(/\.html$/, ''));
for (const host of HOSTS) {
  for (const p of pages) {
    const r = await land(`https://${host}${p}`);
    ok(r.hops <= 3, `https://${host}${p}: ${r.hops} hops`);
  }
}

// ---------- previews: ?_as=<domain> on pages.dev only ----------
eq((await hop('https://seo-page-homes.giddys-ofidcrypt.pages.dev/tokens?_as=www.ofidcrypt.com')).location, 'https://giddys.ca/tokens', 'preview as www sends tokens home');
eq((await hop('https://seo-page-homes.giddys-ofidcrypt.pages.dev/pages/about?_as=giddys.ca&ref=1')).location, 'https://www.ofidcrypt.com/pages/about?ref=1', 'preview as giddys.ca, other query kept');
eq((await hop('https://seo-page-homes.giddys-ofidcrypt.pages.dev/tokens?_as=giddys.ca')).status, 200, 'preview as giddys.ca serves its own page');
eq((await hop('https://seo-page-homes.giddys-ofidcrypt.pages.dev/tokens?_as=giddys.ca')).robots, 'noindex', 'preview keeps noindex');
eq((await hop('https://seo-page-homes.giddys-ofidcrypt.pages.dev/?_as=admin.giddys.ca')).status, 200, 'never the admin address');
eq((await hop('https://seo-page-homes.giddys-ofidcrypt.pages.dev/tokens?_as=example.com')).status, 200, 'unknown domain ignored');
eq((await hop('https://giddys.ca/pages/about?_as=www.ofidcrypt.com')).location, 'https://www.ofidcrypt.com/pages/about?_as=www.ofidcrypt.com', 'real domains ignore _as');

// ---------- canonical tags name the home ----------
const canon = (host, path, sitePath) => M.tagsFor(M.siteFor(host), host, path, sitePath).canonical;
eq(canon('giddys.ca', '/blinko'), 'https://giddys.ca/blinko', 'giddys.ca/blinko is Giddy\'s (was www.ofidcrypt.com/blinko)');
eq(canon('giddys.ca', '/apps/giddys-blinko/'), 'https://blinko.giddys.ca/', 'Blinko game on giddys.ca names blinko.giddys.ca');
eq(canon('blinko.giddys.ca', '/'), 'https://blinko.giddys.ca/', 'blinko home');
eq(canon('blinko.giddys.ca', '/delete-account'), 'https://blinko.giddys.ca/delete-account', 'blinko page in its folder');
eq(canon('docs.ofidcrypt.com', '/introduction'), 'https://docs.ofidcrypt.com/introduction', 'docs page in its folder');
eq(canon('docs.ofidcrypt.com', '/tokens', '/tokens'), 'https://giddys.ca/tokens', 'docs falling back to the tokens page names giddys.ca');
eq(canon('expb.ca', '/'), 'https://giddys.ca/tokens', 'coin domain front page');
eq(canon('expb.ca', '/pages/about'), 'https://www.ofidcrypt.com/pages/about', 'coin domain other page (was giddys.ca/tokens)');
eq(canon('wallet.giddys.ca', '/'), 'https://wallet.giddys.ca/', 'wallet front page is its own home');
eq(canon('giddys.ca', '/callback'), 'https://www.ofidcrypt.com/callback', 'KEEP page: tags as before');
eq(canon('wallet.giddys.ca', '/callback'), 'https://www.ofidcrypt.com/callback', 'KEEP page on wallet: tags as before');

// ---------- noindex headers ----------
for (const address of ['https://www.ofidcrypt.com/callback', 'https://giddys.ca/callback', 'https://www.ofidcrypt.com/promote', 'https://www.ofidcrypt.com/promote/client-directory',
  'https://giddys-ofidcrypt.pages.dev/', 'https://giddys-ofidcrypt.pages.dev/tokens', 'https://seo-page-homes.giddys-ofidcrypt.pages.dev/brands/ofidcrypt/brand.css']) {
  eq((await hop(address)).robots, 'noindex', `${address}: noindex header`);
}
for (const address of ['https://www.ofidcrypt.com/', 'https://giddys.ca/', 'https://giddys.ca/tokens', 'https://blinko.giddys.ca/', 'https://docs.ofidcrypt.com/', 'https://www.ofidcrypt.com/promote.css']) {
  eq((await hop(address)).robots, null, `${address}: no noindex`);
}

// ---------- sitemaps list only home addresses; robots.txt blocks nothing that has a tag or redirect to read ----------
const giddysMap = [...M.sitemapFor(M.siteFor('giddys.ca'), 'giddys.ca').matchAll(/<loc>([^<]+)/g)].map((m) => m[1]);
ok(giddysMap.includes('https://giddys.ca/blinko'), 'giddys.ca sitemap lists /blinko');
for (const loc of [...giddysMap, ...[...read('sitemap.xml').matchAll(/<loc>([^<]+)/g)].map((m) => m[1])]) {
  eq((await hop(loc)).status, 200, `${loc}: sitemap address is served at home`);
}
const blocked = read('robots.txt').split('\n').filter((l) => /^Disallow:/i.test(l)).map((l) => l.split(':')[1].trim());
eq(blocked, ['/admin/'], 'www robots.txt blocks only admin');
for (const p of H.HIDDEN_PAGES) ok(!blocked.some((d) => p === d || p.startsWith(d)), `${p}: not blocked, so Google reads its noindex`);
ok(existsSync(join(root, 'cloudflare/page-homes.mjs')), 'table file present');

console.log(`page homes: ${n} checks passed`);
