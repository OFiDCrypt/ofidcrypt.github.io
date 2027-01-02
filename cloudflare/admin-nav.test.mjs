// Tests for the admin site's shared navigation and icons (admin/admin-nav.js, admin/admin-nav.css): every admin page has the
// admin icons, loads the nav the same way, and is listed once in the nav's table of areas, so no page can be left out of the
// menu or shown twice. Run: node --test cloudflare/admin-nav.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const dir = new URL('../admin/', import.meta.url);
const read = (p) => readFileSync(new URL(p, dir), 'utf8');
const pages = readdirSync(dir).filter((f) => f.endsWith('.html'));
const testPages = ['test/swap.html', 'test/redeem.html'];
const nav = read('admin-nav.js');
const navPaths = [...nav.matchAll(/\{ path: '([^']+)'/g)].map((m) => m[1]);

const ICONS = [
  '<link rel="icon" type="image/x-icon" href="/assets/icons/admin-favicon.ico">',
  '<link rel="icon" type="image/png" sizes="192x192" href="/assets/icons/admin-icon-192.png">',
  '<link rel="apple-touch-icon" sizes="180x180" href="/assets/icons/admin-apple-touch-icon.png">',
];

test('every admin page, the two test pages too, has the admin icons once', () => {
  for (const p of [...pages, ...testPages]) {
    const html = read(p);
    for (const line of ICONS) assert.equal(html.split(line).length - 1, 1, `${p}: ${line}`);
    assert.match(html, /name="robots" content="noindex, nofollow/, `${p}: noindex`);
  }
  for (const f of ['admin-favicon.ico', 'admin-icon-192.png', 'admin-apple-touch-icon.png', 'admin-logo.webp']) {
    assert.ok(existsSync(new URL(`../assets/icons/${f}`, import.meta.url)), f);
  }
});

test('every admin page loads the nav right after its header and before core.js, with its styles', () => {
  for (const p of pages) {
    const html = read(p);
    assert.match(html, /<\/header>\n  <script src="\/admin\/admin-nav\.js"><\/script>\n/, `${p}: nav script after the header`);
    assert.ok(html.indexOf('/admin/admin-nav.js') < html.indexOf('/liquidity/core.js'), `${p}: nav before core.js`);
    assert.ok(html.indexOf('/liquidity/tabs.css') > 0 && html.indexOf('/liquidity/tabs.css') < html.indexOf('/admin/admin-nav.css'), `${p}: tabs.css then admin-nav.css`);
    assert.match(html, /<img src="\/assets\/icons\/admin-logo\.webp"/, `${p}: admin logo in the header`);
    assert.match(html, /<nav class="nav" aria-label="Main"><\/nav>/, `${p}: empty nav for admin-nav.js`);
    assert.equal(html.split('<header class="header">').length - 1, 1, `${p}: one header`);
  }
});

test('the nav lists every admin page once, and nothing that has no page', () => {
  assert.equal(new Set(navPaths).size, navPaths.length, 'a page is listed twice');
  const files = [...pages.filter((p) => p !== 'index.html').map((p) => '/' + p.replace(/\.html$/, '')), ...testPages.map((p) => '/' + p.replace(/\.html$/, ''))];
  assert.deepEqual([...navPaths].sort(), files.sort());
});

test('the blog editor keeps its own dock, so it has no lower nav', () => {
  assert.match(read('blog.html'), /<body data-admin-tabs="off">/);
  assert.match(nav, /dataset\.adminTabs === 'off'/);
});

test('the nav changes nothing about sign-in: it only links to the Access sign-out, and only reads /admin/api/me', () => {
  assert.deepEqual([...nav.matchAll(/fetch\(([^,]+),/g)].map((m) => m[1]), ["'/admin/api/me'"]);
  assert.doesNotMatch(nav, /method:|XMLHttpRequest|localStorage|innerHTML\s*=/);
  assert.match(nav, /const SIGN_OUT = '\/cdn-cgi\/access\/logout'/);
});
