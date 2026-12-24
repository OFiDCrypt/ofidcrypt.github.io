// Checks the shared page headers (brands/ofidcrypt/header.mjs). Run: node cloudflare/header.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PAGES, BRANDS, applyHeader, headerHtml } from '../brands/ofidcrypt/header.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

for (const [file, page] of Object.entries(PAGES)) {
  const html = read(file);
  ok(applyHeader(html, file) === html, `${file}: header up to date (run node brands/ofidcrypt/apply.mjs)`);
  ok((html.match(/<header class="header">/g) || []).length === 1 && (html.match(/id="menu"/g) || []).length === 1, `${file}: one header and one menu sheet`);
  ok(html.includes(`src="${page.logo || BRANDS[page.brand].logo}"`), `${file}: ${page.brand} logo`);
  // The header never writes into <head>: each domain's title, canonical and share tags stay the page's own.
  ok(!/<title>|rel="canonical"|og:/.test(headerHtml(file)), `${file}: header holds no SEO tags`);
  if (page.current) ok((headerHtml(file).match(/aria-current="page"/g) || []).length === 2, `${file}: its link marked in the bar and the menu`);
}
// Giddy's pages keep Giddy's SEO, OFiDCrypt pages OFiDCrypt's.
for (const [file, page] of Object.entries(PAGES)) {
  const head = read(file).split('</head>')[0];
  const canonical = (head.match(/rel="canonical" href="([^"]+)"/) || [])[1] || '';
  if (page.brand === 'giddys') ok(canonical.startsWith('https://giddys.ca/'), `${file}: giddys.ca canonical`);
  if (page.brand === 'ofidcrypt') ok(canonical.startsWith('https://www.ofidcrypt.com/'), `${file}: www.ofidcrypt.com canonical`);
}
console.log(`header: ${n} checks passed`);
