// Checks every sitemap the sites serve: www.ofidcrypt.com's sitemap.xml, the one functions/_middleware.js writes for giddys.ca,
// and the docs and blog builds' own (learn/sitemap.xml, blog/sitemap.xml). Each address must be a real page in the repo that is
// not a retired page (OLD_PAGES), not kept out of search (HIDDEN_PAGES or a robots noindex tag) and not blocked in robots.txt.
// The docs and blog sitemaps must also list every page their builds write. Run: node cloudflare/sitemaps.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadMiddleware } from './load-middleware.mjs';
import { HIDDEN_PAGES, pageKey } from './page-homes.mjs';

const root = new URL('..', import.meta.url).pathname;
const { SITES, OLD_PAGES, oldPagePath, sitemapFor } = await loadMiddleware();
let passed = 0;
const ok = (name, fn) => { fn(); passed++; console.log('ok -', name); };

const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]));
/** The repo file a site path is served from, or null. */
function fileFor(folder, path) {
  const p = (folder + path.replace(/^\//, '')).replace(/\/$/, '');
  for (const f of [`${p}.html`, `${p}/index.html`, p]) if (f && existsSync(join(root, f)) && f.endsWith('.html')) return f;
  return null;
}
function indexable(folder, url) {
  const file = fileFor(folder, url.pathname);
  assert.ok(file, `${url}: no page in the repo`);
  const html = readFileSync(join(root, file), 'utf8');
  assert.doesNotMatch(html, /<meta name="robots" content="[^"]*noindex/, `${url}: the page says noindex`);
  assert.ok(!HIDDEN_PAGES.includes(pageKey(url.pathname)), `${url}: kept out of search (HIDDEN_PAGES)`);
  const old = OLD_PAGES[oldPagePath(url.pathname)];   // a line that points at this very address is skipped, so it doesn't count
  assert.ok(!old || old.to.replace(/\/$/, '') === url.href.replace(/\/$/, ''), `${url}: a retired page (OLD_PAGES) redirects to ${old && old.to}`);
}

ok('www.ofidcrypt.com: every address is a live, indexable page and robots.txt blocks none', () => {
  const robots = readFileSync(join(root, 'robots.txt'), 'utf8');
  const blocked = [...robots.matchAll(/^Disallow:\s*(\S+)/gm)].map((m) => m[1]);
  for (const url of locs(readFileSync(join(root, 'sitemap.xml'), 'utf8'))) {
    assert.equal(url.host, 'www.ofidcrypt.com');
    assert.ok(!blocked.some((b) => url.pathname.startsWith(b)), `${url}: blocked in robots.txt`);
    indexable('', url);
  }
});

ok('giddys.ca: the front page and each listed page are live and indexable', () => {
  const site = SITES['giddys.ca'];
  const xml = sitemapFor(site, 'giddys.ca');
  for (const url of locs(xml)) indexable('', url.pathname === '/' ? new URL('https://giddys.ca/giddys/') : url);
});

for (const [folder, host] of [['learn/', 'docs.ofidcrypt.com'], ['blog/', 'blog.ofidcrypt.com']]) {
  ok(`${host}: lists every page the build writes, and only those`, () => {
    const listed = locs(readFileSync(join(root, folder, 'sitemap.xml'), 'utf8'));
    listed.forEach((url) => { assert.equal(url.host, host); indexable(folder, url); });
    const paths = new Set(listed.map((u) => u.pathname.replace(/\/$/, '') || '/'));
    const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
      if (e.isDirectory()) return e.name === 'src' || e.name === 'media' ? [] : walk(`${dir}${e.name}/`);
      return e.name.endsWith('.html') ? [`${dir}${e.name}`] : [];
    });
    const pages = walk(folder).filter((f) => !/<meta name="robots" content="[^"]*noindex/.test(readFileSync(join(root, f), 'utf8')));
    for (const f of pages) {
      const path = '/' + f.slice(folder.length).replace(/\.html$/, '').replace(/(^|\/)index$/, '');
      assert.ok(paths.has(path.replace(/\/$/, '') || '/'), `${host}${path}: a built page the sitemap leaves out`);
    }
  });
}

console.log(`\n${passed} checks passed`);
