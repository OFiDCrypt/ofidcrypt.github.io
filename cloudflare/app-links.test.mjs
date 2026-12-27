// Checks the phone apps' App Link files and sign-in return page (cloudflare/app-links.mjs, apps/giddys-shop/site/).
// Run: node cloudflare/app-links.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { loadMiddleware } from './load-middleware.mjs';

const { onRequest } = await loadMiddleware();

// Pretend build: the two shop app files, plus a page of the same name elsewhere to prove other domains don't get them.
const FILES = new Map([
  ['/apps/giddys-shop/site/assetlinks.json', 'statement'],
  ['/apps/giddys-shop/site/app-signin/', 'return page'],
  ['/shop', 'shop page'],
]);
const ASSETS = {
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname.endsWith('/index.html')) return new Response(null, { status: 308, headers: { Location: u.pathname.replace(/index\.html$/, '') } });
    return FILES.has(u.pathname) ? new Response(FILES.get(u.pathname), { status: 200 }) : new Response('not found', { status: 404 });
  },
};
const run = async (address) => {
  const request = new Request(address);
  const res = await onRequest({ request, env: { ASSETS }, next: async () => ASSETS.fetch(request) });
  return { status: res.status, body: res.status === 200 ? await res.text() : null, location: res.headers.get('Location') };
};

// shop.giddys.ca answers with the shop app's files, straight (no redirect: Android won't follow one for assetlinks.json).
assert.deepEqual(await run('https://shop.giddys.ca/.well-known/assetlinks.json'), { status: 200, body: 'statement', location: null });
for (const address of ['https://shop.giddys.ca/app-signin', 'https://shop.giddys.ca/app-signin/',
  'https://shop.giddys.ca/app-signin?privy_oauth_code=abc&privy_oauth_state=def&privy_oauth_provider=google']) {
  assert.deepEqual(await run(address), { status: 200, body: 'return page', location: null }, address);
}
// Other domains don't claim the shop app's links.
for (const host of ['giddys.ca', 'www.ofidcrypt.com', 'blinko.giddys.ca', 'wallet.giddys.ca']) {
  const r = await run(`https://${host}/.well-known/assetlinks.json`);
  assert.notEqual(r.body, 'statement', host);
  assert.notEqual((await run(`https://${host}/app-signin`)).body, 'return page', host);
}
// The shop's own front page is unchanged.
assert.equal((await run('https://shop.giddys.ca/')).body, 'shop page');

// The statement names the shop app and only the link-handling permission.
const statement = JSON.parse(readFileSync(new URL('../apps/giddys-shop/site/assetlinks.json', import.meta.url), 'utf8'));
assert.equal(statement.length, 1);
assert.deepEqual(statement[0].relation, ['delegate_permission/common.handle_all_urls']);
assert.equal(statement[0].target.package_name, 'ca.giddys.shop');
for (const fp of statement[0].target.sha256_cert_fingerprints) assert.match(fp, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/, 'SHA-256 as Play Console shows it');
if (!statement[0].target.sha256_cert_fingerprints.length) console.log('note: assetlinks.json has no Play app signing SHA-256 yet, so Android uses the return page\'s intent: link');

// The return page: keeps only Privy's values, takes them out of the address, and hands them to the app on Android.
const html = readFileSync(new URL('../apps/giddys-shop/site/app-signin/index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function openPage(search, userAgent = 'Mozilla/5.0 (Linux; Android 15) Chrome/140') {
  const els = { open: { href: 'https://shop.giddys.ca/' }, msg: { textContent: '' } };
  const seen = { replaced: null, address: null };
  const win = {
    location: { search, pathname: '/app-signin', replace: (to) => { seen.replaced = to; } },
    history: { replaceState: (a, b, to) => { seen.address = to; } },
    navigator: { userAgent },
    document: { getElementById: (id) => els[id] },
    URLSearchParams,
  };
  vm.runInNewContext(script, { ...win, window: win });
  return { els, seen };
}
const ok = openPage('?privy_oauth_code=AbC-123_x&privy_oauth_state=st.ate~1&privy_oauth_provider=google&next=https://evil.example');
assert.equal(ok.seen.address, '/app-signin', 'code taken out of the address');
assert.equal(ok.els.open.href, 'intent://shop.giddys.ca/app-signin?privy_oauth_code=AbC-123_x&privy_oauth_state=st.ate%7E1&privy_oauth_provider=google#Intent;scheme=https;package=ca.giddys.shop;end');
assert.equal(ok.seen.replaced, ok.els.open.href, 'straight back to the app');
assert.ok(!ok.els.open.href.includes('evil'), 'nothing but Privy\'s values goes to the app');
const cancelled = openPage('?privy_oauth_error=access_denied');
assert.match(cancelled.els.open.href, /^intent:.*privy_oauth_error=access_denied/, 'a cancelled sign-in still goes back to the app');
const bare = openPage('');
assert.equal(bare.seen.replaced, null);
assert.match(bare.els.msg.textContent, /Start the sign-in again/);
const desktop = openPage('?privy_oauth_code=abc', 'Mozilla/5.0 (Macintosh)');
assert.equal(desktop.seen.replaced, null, 'not Android: no intent link');

console.log('app-links: all checks passed');
