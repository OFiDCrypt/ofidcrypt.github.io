// Checks the built docs: every page builds, every link inside the docs points to a real page and section,
// and pages keep the old Mintlify addresses. Run: node learn/src/check.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, blocks, inline } from './build.mjs';

const LEARN = join(dirname(fileURLToPath(import.meta.url)), '..');
const n = build();
const nav = JSON.parse(readFileSync(join(LEARN, 'src/nav.json'), 'utf8'));
const pages = nav.groups.flatMap((g) => g.pages.map((p) => p.path));

// Every address that Mintlify served still has a page.
const MINTLIFY = ['introduction', 'what-is-ofidcrypt', 'getting-started', 'tokens/overview', 'tokens/bouncy-ball', 'tokens/giddy-dollar', 'tokens/the-perfect-loop', 'wallets/overview', 'wallets/kinnected', 'wallets/phantom', 'wallets/getting-tokens', 'microeconomies/overview', 'microeconomies/how-it-works', 'microeconomies/digital-gifts', 'community/one-kin', 'community/partner-tokens', 'community/affiliates', 'resources/faq', 'resources/white-papers', 'resources/privacy-policy'];
// A page that was replaced instead keeps its address as a 301 on docs.ofidcrypt.com (functions/_middleware.js).
const MOVED = { 'wallets/phantom': 'wallets/solflare' };
for (const p of MINTLIFY) assert.ok(pages.includes(p) || pages.includes(MOVED[p]), `old Mintlify page /${p} is missing`);

let links = 0;
const ids = (html) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
for (const page of ['index', ...pages]) {
  const file = join(LEARN, page + '.html');
  assert.ok(existsSync(file), `${page}.html was not built`);
  assert.ok(existsSync(join(LEARN, (page === 'index' ? 'introduction' : page) + '.md')), `${page}.md was not built`);
  const html = readFileSync(file, 'utf8');
  // No "View this page as Markdown" link on any page (Madden, Dec 23: never needed on any OFiDCrypt site)
  assert.ok(!/as markdown/i.test(html) && !/<a\b[^>]*href="[^"]*\.md"/.test(html), `${page}: links its Markdown copy`);
  assert.doesNotMatch(html, /:::|\{(live|soon):/, `${page}: a block or badge was not turned into HTML`);
  const here = new URL('https://docs.example/' + page);
  for (const [, raw] of html.matchAll(/href="([^"]+)"/g)) {
    const href = raw.replace(/&amp;/g, '&');
    if (/^(https?:|mailto:|tel:)/.test(href) || href.startsWith('/')) continue; // outside the docs, or shared site files
    const u = new URL(href, here);
    let path = u.pathname.replace(/^\//, '');
    if (path.startsWith('docs-assets/') || /\.(css|js|json|png|webp)$/.test(path)) continue;
    if (path.endsWith('.md')) { assert.ok(existsSync(join(LEARN, path)), `${page}: link to missing ${path}`); continue; }
    if (path === '' ) path = 'index';
    assert.ok(path === 'index' || pages.includes(path), `${page}: link to missing page /${path}`);
    if (u.hash) assert.ok(ids(readFileSync(join(LEARN, path + '.html'), 'utf8')).has(u.hash.slice(1)), `${page}: link to missing section ${path}${u.hash}`);
    links++;
  }
}

// The Markdown reader
assert.equal(inline('a **b** *c* `d<e` [f](/tokens/overview)', { prefix: '../' }), 'a <strong>b</strong> <em>c</em> <code>d&lt;e</code> <a href="../tokens/overview">f</a>');
assert.equal(inline('[x](/)', { prefix: '' }), '<a href="./">x</a>');
assert.match(blocks('::: note\nHi\n:::'), /<aside class="callout callout-note"><p class="callout-label">Note<\/p><p>Hi<\/p><\/aside>/);
assert.match(blocks('::: steps\n### One\nA\n### Two\n::: tip\nB\n:::\n:::'), /<ol class="doc-steps"><li><h3 id="one">One<\/h3><p>A<\/p><\/li><li><h3 id="two">Two<\/h3><aside class="callout callout-tip">/);
assert.match(blocks('::: cards\n### [A](/x) {soon: Soon}\nText\n:::'), /<a class="card doc-card" href="x"><h3>A<\/h3><span class="badge badge-soon">Soon<\/span><p>Text<\/p><\/a>/);
assert.match(blocks('| a | b |\n| --- | --- |\n| 1 | 2 |'), /<th>a<\/th><th>b<\/th><\/tr><\/thead><tbody><tr><td>1<\/td><td>2<\/td>/);
assert.throws(() => blocks('::: note\nopen'), /not closed/);

const idx = JSON.parse(readFileSync(join(LEARN, 'search-index.json'), 'utf8'));
assert.equal(idx.length, pages.length);
assert.match(readFileSync(join(LEARN, 'sitemap.xml'), 'utf8'), /<loc>https:\/\/docs\.ofidcrypt\.com\/tokens\/cadg<\/loc>/);

console.log(`docs: ${n} pages built, ${links} links inside the docs checked, all ${MINTLIFY.length} Mintlify addresses kept`);
