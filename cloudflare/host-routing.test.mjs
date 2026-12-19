// Checks functions/_middleware.js with a stand-in for Cloudflare's asset server.
// Run: node cloudflare/host-routing.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The repo's package.json says CommonJS, but Pages Functions are ES modules: load a copy as .mjs.
const copy = join(mkdtempSync(join(tmpdir(), 'hosts-')), 'middleware.mjs');
writeFileSync(copy, readFileSync(new URL('../functions/_middleware.js', import.meta.url)));
const { onRequest, plan, siteFor } = await import(copy);

// Pretend build: a few files, and Pages' habit of redirecting /x/index.html to /x/ and serving /shop for shop.html.
const FILES = new Set(['/', '/shop', '/brands/ofidcrypt/brand.css', '/apps/giddys-blinko/', '/apps/giddys-blinko/src/main.js', '/apps/giddys-blinko/sw.js', '/favicon.png']);
const ASSETS = {
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname.endsWith('/index.html')) return new Response(null, { status: 308, headers: { Location: u.pathname.replace(/index\.html$/, '') } });
    return FILES.has(u.pathname) ? new Response('file ' + u.pathname, { status: 200 }) : new Response('not found', { status: 404 });
  },
};
const run = async (address) => {
  const request = new Request(address);
  let passed = null;
  const res = await onRequest({ request, env: { ASSETS }, next: async () => { passed = new URL(request.url).pathname; return ASSETS.fetch(request); } });
  return { status: res.status, body: res.status === 200 ? await res.text() : null, location: res.headers.get('Location'), passed };
};

const checks = [
  ['https://blinko.giddys.ca/', 200, 'file /apps/giddys-blinko/'],
  ['https://blinko.giddys.ca/src/main.js', 200, 'file /apps/giddys-blinko/src/main.js'],
  ['https://blinko.giddys.ca/sw.js', 200, 'file /apps/giddys-blinko/sw.js'],
  ['https://blinko.giddys.ca/favicon.png', 200, 'file /favicon.png'],          // not in the folder: shared file
  ['https://blinko.giddys.ca/apps/giddys-blinko/src/main.js', 200, 'file /apps/giddys-blinko/src/main.js'],
  ['https://shop.giddys.ca/', 200, 'file /shop'],
  ['https://shop.giddys.ca/brands/ofidcrypt/brand.css', 200, 'file /brands/ofidcrypt/brand.css'],
  ['https://SHOP.giddys.ca/', 200, 'file /shop'],
  ['https://giddys.ca/', 200, 'file /'],
  ['https://commerce.ofidcrypt.com/', 200, 'file /'],
  ['https://ofidcrypt.com/', 200, 'file /'],
  ['https://www.ofidcrypt.com/shop', 200, 'file /shop'],
  ['https://ofidcrypt-github-io.pages.dev/', 200, 'file /'],
  ['https://blinko.giddys.ca/nothing-here', 404, null],
];
for (const [address, status, body] of checks) {
  const r = await run(address);
  assert.equal(r.status, status, address);
  if (body) assert.equal(r.body, body, address);
}

// A redirect inside the folder comes back without the folder in it
const r = await run('https://blinko.giddys.ca/index.html');
assert.equal(r.status, 308);
assert.equal(r.location, '/');

// POST and other methods are never rewritten
const post = await onRequest({ request: new Request('https://shop.giddys.ca/', { method: 'POST' }), env: { ASSETS }, next: async () => new Response('next', { status: 200 }) });
assert.equal(await post.text(), 'next');

assert.equal(siteFor('blinko.giddys.ca.').folder, '/apps/giddys-blinko/');
assert.equal(plan(null, '/'), null);
console.log(`host routing: ${checks.length + 3} checks passed`);
