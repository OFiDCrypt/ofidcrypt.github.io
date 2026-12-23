// Checks the shared brand footers (brands/ofidcrypt/footer.mjs). Run: node cloudflare/footer.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BRANDS, PAGES, applyFooter, footerHtml } from '../brands/ofidcrypt/footer.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

ok(BRANDS.giddys.email === 'hello@giddys.ca' && BRANDS.ofidcrypt.email === 'me@ofidcrypt.com', 'emails per brand (Madden, Dec 23)');
for (const [key, b] of Object.entries(BRANDS)) {
  ok(Object.keys(b.social).every((k) => ['x', 'facebook', 'linkedin'].includes(k)), `${key}: only X, Facebook and LinkedIn`);
  for (const v of Object.values(b.social)) if (v) ok(/^https:\/\/(www\.)?(x\.com|facebook\.com|linkedin\.com)\//.test(v.url), `${key}: ${v.url}`);
  const html = footerHtml(key);
  for (const [, href] of html.matchAll(/href="([^"]+)"/g)) ok(/^(https:\/\/|mailto:)/.test(href), `${key}: absolute link ${href}`);
  ok(html.includes(`mailto:${b.email}`) && html.includes(`aria-label="Email ${b.email}"`), `${key}: email icon and line`);
  ok(!/<h[1-6]\b/.test(html), `${key}: no headings in the footer (keeps the page's own headings first)`);
  ok(/id="year"/.test(html), `${key}: year kept for liquidity/core.js`);
}
// Static pages are up to date and have one footer each, of the right brand.
for (const [file, brand] of Object.entries(PAGES)) {
  const html = read(file);
  ok(applyFooter(html, file) === html, `${file}: footer up to date (run node brands/ofidcrypt/footer-apply.mjs)`);
  ok((html.match(/<footer\b/g) || []).length === 1, `${file}: one footer`);
  ok(html.includes(`data-brand="${brand}"`), `${file}: ${brand} footer`);
}
ok(read('pages/kinnected.html').includes('owned and operated by GFDevSoft'), 'Kinnected ownership note kept');
// Docs and blog builds use it.
for (const f of ['learn/index.html', 'learn/tokens/bouncy-ball.html', 'blog/index.html', 'blog/readme-welcome.html']) ok(read(f).includes('data-brand="ofidcrypt"'), `${f}: shared footer`);
console.log(`footer: ${n} checks passed`);
