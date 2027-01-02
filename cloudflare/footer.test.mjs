// Checks the shared brand footers (brands/ofidcrypt/footer.mjs). Run: node cloudflare/footer.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BRANDS, PAGES, applyFooter, footerHtml } from '../brands/ofidcrypt/footer.mjs';
import { VIEWERS, viewerHtml } from '../docs/src/viewers.mjs';

const root = new URL('../', import.meta.url);
// The middleware is written for Pages (an ES module in a .js file); load-middleware.mjs loads a copy.
import { loadMiddleware } from './load-middleware.mjs';
const { OLD_PAGES, oldPagePath } = await loadMiddleware();
const read = (p) => readFileSync(new URL(p, root), 'utf8');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

ok(BRANDS.giddys.email === 'hello@giddys.ca' && BRANDS.ofidcrypt.email === 'me@ofidcrypt.com', 'emails per brand (Madden, Dec 23)');
for (const [key, b] of Object.entries(BRANDS)) {
  ok(Object.keys(b.social).every((k) => ['x', 'facebook', 'linkedin'].includes(k)), `${key}: only X, Facebook and LinkedIn`);
  for (const v of Object.values(b.social)) if (v) ok(/^https:\/\/(www\.)?(x\.com|facebook\.com|linkedin\.com)\//.test(v.url), `${key}: ${v.url}`);
  const html = footerHtml(key);
  for (const [, href] of html.matchAll(/href="([^"]+)"/g)) ok(/^(https:\/\/|mailto:)/.test(href), `${key}: absolute link ${href}`);
  // The Questions line opens the brand's contact form, not the mail app (Madden, Jan 1); no email link anywhere in the
  // footer, the social row included (Madden, Dec 23: no email icon there).
  ok(html.includes(`Questions? <a href="${b.contact}"`), `${key}: contact form on the Questions line`);
  ok(!/mailto:/.test(html), `${key}: no email link in the footer`);
  ok(!/<h[1-6]\b/.test(html), `${key}: no headings in the footer (keeps the page's own headings first)`);
  ok(/id="year"/.test(html), `${key}: year kept for liquidity/core.js`);
  ok(!/id="year"/.test(footerHtml(key, { yearId: false })) && /class="sf-year"/.test(footerHtml(key, { yearId: false })), `${key}: second footer leaves the year id off`);
}
// Static pages are up to date and have one footer each, of the right brand.
for (const [file, brand] of Object.entries(PAGES)) {
  const html = read(file);
  const brands = [].concat(brand);
  ok(applyFooter(html, file) === html, `${file}: footer up to date (run node brands/ofidcrypt/apply.mjs)`);
  ok((html.match(/<footer\b/g) || []).length === brands.length, `${file}: one footer per brand`);
  ok(brands.every((b) => html.includes(`data-brand="${b}"`)), `${file}: ${brands.join(' and ')} footer`);
  ok((html.match(/id="year"/g) || []).length === 1, `${file}: one year id`);
}
// 404.html is shown on every domain: OFiDCrypt's footer first, Giddy's hidden, and its script shows the domain's.
const notFound = read('404.html');
ok(/data-brand="giddys" hidden>/.test(notFound) && !/data-brand="ofidcrypt" hidden/.test(notFound), '404: Giddy\'s footer starts hidden');
ok(notFound.includes("querySelectorAll('.site-footer')"), '404: script picks the footer');
ok((notFound.match(/brand: 'giddys'/g) || []).length === 4 && notFound.includes("brand: 'ofidcrypt'"), '404: every domain names its brand');
ok(!notFound.includes('id="owner"') && !notFound.includes('site.owner'), '404: old one-line footer gone');
// Document viewers (docs/src/viewers.mjs): built, one OFiDCrypt footer, no old-look leftovers, PDF on disk.
for (const v of VIEWERS) {
  const file = `docs/${v.page}.html`;
  const html = read(file);
  ok(html === viewerHtml(v), `${file}: up to date (run node docs/src/build.mjs)`);
  ok((html.match(/<footer\b/g) || []).length === 1 && html.includes('data-brand="ofidcrypt"'), `${file}: one OFiDCrypt footer`);
  ok(html.includes(`<link rel="canonical" href="https://www.ofidcrypt.com/docs/${v.page}">`), `${file}: same address`);
  // The paper's own text (THE White Paper names Kraken) is left out of the check for the old ad strip.
  const chrome = html.replace(/<article class="card doc">[\s\S]*?<\/article>/, '');
  ok(!/assets\/css\/main\.css|recaptcha|googletagmanager|ad-banner|kraken|ledger/i.test(chrome), `${file}: no old-look parts`);
  ok(readFileSync(new URL(`docs/files/${v.pdf}`, root)).length > 1000, `${file}: PDF there`);
  ok(html.includes(`/docs/files/${encodeURIComponent(v.pdf)}`), `${file}: links its PDF`);
}
ok(read('pages/kinnected.html').includes('owned and operated by GFDevSoft'), 'Kinnected ownership note kept');
// Docs and blog builds use it.
for (const f of ['learn/index.html', 'learn/tokens/bouncy-ball.html', 'blog/index.html', 'blog/readme-welcome.html']) ok(read(f).includes('data-brand="ofidcrypt"'), `${f}: shared footer`);
// Every page with a site footer gets the shared one, so no page keeps an old hand-written footer
// (Madden, Dec 24: "Some pages still have old footer"). Covered: PAGES above, the document viewers, the docs and
// blog builds (learn/, blog/), and retired pages that functions/_middleware.js only ever redirects (OLD_PAGES).
// The Blinko user guides (apps/giddys-blinko/docs/) are printable documents with a one-line credit, not site pages.
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'admin', 'mobile']);
const htmlFiles = (dir = '') => readdirSync(new URL(dir || './', root), { withFileTypes: true }).flatMap((e) => {
  const p = dir + e.name;
  if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : htmlFiles(p + '/');
  return p.endsWith('.html') ? [p] : [];
});
const viewerFiles = new Set(VIEWERS.map((v) => `docs/${v.page}.html`));
const covered = (f) => Object.hasOwn(PAGES, f) || viewerFiles.has(f) || /^(learn|blog)\//.test(f)
  || Object.hasOwn(OLD_PAGES, oldPagePath('/' + f)) || f.startsWith('apps/giddys-blinko/docs/');
const strays = htmlFiles().filter((f) => /<footer\b/.test(read(f)) && !covered(f));
ok(strays.length === 0, `pages with their own footer, not the shared one (add them to PAGES in brands/ofidcrypt/footer.mjs): ${strays.join(', ')}`);
for (const f of htmlFiles().filter((f) => /^(learn|blog)\//.test(f) && /<footer\b/.test(read(f)))) ok(/<footer class="footer site-footer" data-brand="ofidcrypt"/.test(read(f)), `${f}: shared footer`);
console.log(`footer: ${n} checks passed`);
