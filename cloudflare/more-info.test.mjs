// Checks the more-info form's server side (functions/api/more-info.js) and its Worker (cloudflare/workers/more-info-mail),
// and that the Merchant Services page carries the form. Run: node --test cloudflare/more-info.test.mjs (no network).
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'more-info-'));
const load = async (rel, name) => {
  const copy = join(dir, name);
  writeFileSync(copy, readFileSync(new URL(rel, import.meta.url)));
  return import(copy);
};
const fn = await load('../functions/api/more-info.js', 'more-info.mjs');
const worker = (await load('./workers/more-info-mail/index.js', 'worker.mjs')).default;

const good = (extra = {}) => ({ name: 'Dana', email: 'dana@example.com', business: 'Dana Woodcraft', message: 'I need a small shop site.', website: '', startedAt: Date.now() - 20_000, ...extra });
const post = (body, { origin = 'https://www.ofidcrypt.com', type = 'application/json' } = {}) => new Request('https://www.ofidcrypt.com/api/more-info', {
  method: 'POST', headers: { Origin: origin, 'Content-Type': type, 'CF-Connecting-IP': '203.0.113.9', Referer: 'https://www.ofidcrypt.com/pages/merchant-services' },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});
const mailer = (status = 200) => {
  const calls = [];
  return { calls, fetch: async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return new Response('x', { status }); } };
};

test('a real visitor is mailed, with reply-to set to them', async () => {
  const m = mailer();
  const res = await fn.onRequestPost({ request: post(good()), env: { MORE_INFO_MAIL: m } });
  assert.equal(res.status, 200);
  assert.equal(m.calls.length, 1);
  assert.equal(m.calls[0].body.replyTo, 'dana@example.com');
  assert.match(m.calls[0].body.subject, /Dana Woodcraft/);
  assert.match(m.calls[0].body.text, /I need a small shop site\./);
  assert.equal(m.calls[0].init.headers['X-Visitor'], '203.0.113.9');
});

test('bots are answered as sent and nothing is mailed', async () => {
  for (const body of [good({ website: 'http://spam' }), good({ startedAt: Date.now() - 500 }), good({ startedAt: 'x' }), good({ startedAt: Date.now() - 3 * 86400_000 })]) {
    const m = mailer();
    const res = await fn.onRequestPost({ request: post(body), env: { MORE_INFO_MAIL: m } });
    assert.equal(res.status, 200);
    assert.equal(m.calls.length, 0);
  }
});

test('other sites, other content types and big bodies are refused', async () => {
  const m = mailer();
  assert.equal((await fn.onRequestPost({ request: post(good(), { origin: 'https://evil.example' }), env: { MORE_INFO_MAIL: m } })).status, 403);
  assert.equal((await fn.onRequestPost({ request: post(good(), { type: 'text/plain' }), env: { MORE_INFO_MAIL: m } })).status, 415);
  assert.equal((await fn.onRequestPost({ request: post('x'.repeat(9000)), env: { MORE_INFO_MAIL: m } })).status, 413);
  assert.equal((await fn.onRequestPost({ request: post('{nope'), env: { MORE_INFO_MAIL: m } })).status, 400);
  assert.equal(m.calls.length, 0);
});

test('missing or bad fields get a sentence the page can show', async () => {
  const refused = [
    [good({ name: ' ' }), /name/],
    [good({ email: 'nope' }), /email/],
    [good({ message: 'hi' }), /little/],
    [good({ message: 'see https://a https://b https://c https://d' }), /links/],
  ];
  for (const [body, re] of refused) {
    const res = await fn.onRequestPost({ request: post(body), env: { MORE_INFO_MAIL: mailer() } });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, re);
  }
});

test('line breaks in one-line fields cannot add mail headers', () => {
  const out = fn.checkForm(good({ name: 'Dana\r\nBcc: x@example.com', business: 'A\nB' }));
  assert.equal(out.form.name, 'Dana Bcc: x@example.com');
  assert.equal(out.form.business, 'A B');
  assert.ok(!/\n/.test(fn.mailFor(out.form).subject));
});

test('a known topic names the mail; any other value is ignored', () => {
  const commerce = fn.checkForm(good({ topic: 'commerce' })).form;
  assert.match(fn.mailFor(commerce).subject, /^Commerce interest: /);
  assert.match(fn.mailFor(commerce).text, /store on OFiDCrypt Commerce/);
  for (const topic of ['toString', '__proto__', 'nope', 7]) {
    const form = fn.checkForm(good({ topic })).form;
    assert.equal(form.topic, '');
    assert.match(fn.mailFor(form).subject, /^More info request: /);
  }
});

test('with no mail binding the page is told to show the email address (fails closed)', async () => {
  const res = await fn.onRequestPost({ request: post(good()), env: {} });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).fallback, true);
});

test('a failed or slowed send is reported', async () => {
  assert.equal((await fn.onRequestPost({ request: post(good()), env: { MORE_INFO_MAIL: mailer(502) } })).status, 502);
  assert.equal((await fn.onRequestPost({ request: post(good()), env: { MORE_INFO_MAIL: mailer(429) } })).status, 429);
});

// Stand-ins for the two dashboard variables (the real inboxes are never in this public repo).
const INBOXES = { INBOX_OFIDCRYPT: 'ofid-inbox@example.com', INBOX_GIDDYS: 'giddys-inbox@example.com' };

test('the Worker sends only to the two inbox variables, and keeps the inboxes out of the repo', async () => {
  const sent = [];
  const env = { ...INBOXES, MAIL: { send: async (m) => { sent.push(m); } }, LIMIT: { limit: async () => ({ success: true }) } };
  const res = await worker.fetch(new Request('https://more-info-mail/send', { method: 'POST', body: JSON.stringify({ subject: 'S', text: 'T', replyTo: 'dana@example.com', to: 'other@example.com' }) }), env);
  assert.equal(res.status, 200);
  assert.equal(sent[0].to, 'ofid-inbox@example.com');
  // No inbox set: refuse (503, the form shows its email fallback) rather than guess
  const none = await worker.fetch(new Request('https://more-info-mail/send', { method: 'POST', body: JSON.stringify({ subject: 'S', text: 'T', brand: 'giddys' }) }), { MAIL: env.MAIL });
  assert.equal(none.status, 503);
  assert.equal(sent.length, 1);
  // Public files never hold a personal inbox
  for (const f of ['./workers/more-info-mail/wrangler.jsonc', './workers/more-info-mail/index.js']) {
    assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /@gmail\.com/i);
  }
  const slow = await worker.fetch(new Request('https://more-info-mail/send', { method: 'POST', body: '{}' }), { ...env, LIMIT: { limit: async () => ({ success: false }) } });
  assert.equal(slow.status, 429);
});

test('the Merchant Services page has the button, the form below its card, and the script', () => {
  const html = readFileSync(new URL('../pages/merchant-services.html', import.meta.url), 'utf8');
  assert.match(html, /data-more-info aria-controls="more-info"/);
  assert.match(html, /<div class="card more-info" id="more-info" hidden>/);
  for (const name of ['name', 'email', 'business', 'message', 'website']) assert.match(html, new RegExp(`name="${name}"`));
  assert.match(html, /\/liquidity\/contact\/more-info\.js/);
  assert.ok(html.indexOf('data-more-info') < html.indexOf('id="more-info"'));
});

test('giddys.ca forms go to hello@giddys.ca, everything else to me@ofidcrypt.com', async () => {
  assert.equal(fn.brandFor('https://giddys.ca'), 'giddys');
  assert.equal(fn.brandFor('https://www.giddys.ca'), 'giddys');
  assert.equal(fn.brandFor('https://www.ofidcrypt.com'), 'ofidcrypt');
  assert.equal(fn.brandFor('nonsense'), 'ofidcrypt');
  const m = mailer();
  await fn.onRequestPost({ request: post(good({ business: '' }), { origin: 'https://giddys.ca' }), env: { MORE_INFO_MAIL: m } });
  assert.equal(m.calls[0].body.brand, 'giddys');
  assert.match(m.calls[0].body.subject, /^Giddy's message: Dana/);
  // A visitor can't pick the inbox: a brand in the form is ignored
  const m2 = mailer();
  await fn.onRequestPost({ request: post(good({ brand: 'giddys' })), env: { MORE_INFO_MAIL: m2 } });
  assert.equal(m2.calls[0].body.brand, 'ofidcrypt');
  const sent = [];
  const env = { ...INBOXES, MAIL: { send: async (x) => { sent.push(x); } } };
  for (const brand of ['giddys', 'ofidcrypt', 'evil@example.com']) {
    await worker.fetch(new Request('https://more-info-mail/send', { method: 'POST', body: JSON.stringify({ subject: 'S', text: 'T', brand }) }), env);
  }
  assert.deepEqual(sent.map((x) => x.to), ['giddys-inbox@example.com', 'ofid-inbox@example.com', 'ofid-inbox@example.com']);
  assert.equal(sent[0].from.name, "Giddy's website");
});

test('the Giddy\'s home has its note form below the Say hello card, with the shared styles and script', () => {
  const html = readFileSync(new URL('../giddys/index.html', import.meta.url), 'utf8');
  assert.match(html, /data-more-info aria-controls="giddys-note"/);
  assert.match(html, /<div class="card more-info" id="giddys-note" hidden>/);
  for (const name of ['name', 'email', 'message', 'website']) assert.match(html, new RegExp(`id="gn-[a-z]+" name="${name}"`));
  assert.match(html, /\/liquidity\/contact\/more-info\.css/);
  assert.match(html, /\/liquidity\/contact\/more-info\.js/);
  assert.ok(!/gmail\.com/i.test(html), 'no Gmail address on the page');
  for (const f of ['../blinko.html', '../apps/giddys-blinko/delete-account.html']) {
    const page = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(!/href="mailto:me@ofidcrypt\.com/.test(page), `${f}: Giddy's mail links use hello@giddys.ca`);
  }
});

// Web forms in place of links that open the mail app (Madden, Jan 1).
test('topics name the mail, on either site, and never pick the inbox', () => {
  assert.match(fn.mailFor({ name: 'Dana', email: 'd@example.com', message: 'Please add me to the test', topic: 'blinko-test' }, '', 'giddys').subject, /^Blinko Android test: Dana/);
  assert.match(fn.mailFor({ name: 'Dana', email: 'd@example.com', message: 'List my shop please', topic: 'listing' }).subject, /^Patrons stores listing: Dana/);
  assert.equal(fn.mailFor({ name: 'Dana', email: 'd@example.com', message: 'Hello there everyone' }, '', 'giddys').subject, "Giddy's message: Dana");
  for (const t of ['build', 'partner', 'listing', 'link', 'commerce', 'blinko-test']) assert.ok(fn.TOPICS[t], t);
  const checked = fn.checkForm({ name: 'Dana', email: 'd@example.com', message: 'A long enough note', topic: 'me@evil.example', startedAt: Date.now() - 10000 });
  assert.equal(checked.form.topic, '');
  assert.equal(fn.mailFor(checked.form).brand, 'ofidcrypt');
});

test('the Contact page has an always-open form with the topic list, and Blinko asks to join the test with a form', () => {
  const contact = readFileSync(new URL('../pages/contact.html', import.meta.url), 'utf8');
  assert.match(contact, /class="card more-info" id="contact-form" data-more-info-open/);
  for (const t of ['build', 'partner', 'listing', 'commerce', 'link']) assert.match(contact, new RegExp(`<option value="${t}">`));
  assert.match(contact, /\/liquidity\/contact\/more-info\.js/);
  const blinko = readFileSync(new URL('../blinko.html', import.meta.url), 'utf8');
  assert.match(blinko, /data-more-info aria-controls="blinko-test"/);
  assert.match(blinko, /name="topic" value="blinko-test"/);
  assert.doesNotMatch(blinko, /href="mailto:[^"]*"[^>]*>Ask to join the test/);
  for (const page of ['index.html', 'pages/about.html', 'kincommunity.html', 'promote/client-directory.html', 'pages/signup.html', 'pages/concierge.html', 'pages/concierge-request.html']) {
    const html = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /mailto:/, page + ' has no email links left');
  }
});
