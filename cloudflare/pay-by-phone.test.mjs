// Tests for pay by phone, the website's side (liquidity/pay-by-phone/): the sheet's words and clock, its server calls, the
// shared QR maker copy (cabin-link shared/qr.js, unedited), and that a code it draws reads back as the same link (with jsQR,
// the same reader the cabin-link scanner falls back to). The sheet itself needs a browser; the server is a stand-in here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { KEEP, HIDDEN_PAGES } from './page-homes.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// The site's .js files load as modules in the browser; Node reads this repo's .js as CommonJS, so the test imports a .mjs copy
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pay-by-phone-'));
fs.copyFileSync(path.join(ROOT, 'liquidity/pay-by-phone/pay-by-phone.js'), path.join(tmp, 'pay-by-phone.mjs'));
const { stateText, timeLeft, money, call, METHOD_LABELS } = await import(pathToFileURL(path.join(tmp, 'pay-by-phone.mjs')).href);
const QR = path.join(ROOT, 'liquidity/vendor/cabin-link/qr.js');
const HEADER = new RegExp(
  '^/\\* cabin-link shared/([a-z]+\\.js) · sha256:([0-9a-f]{64}) · copied by cabin-link tools/sync\\.js: ' +
    'edit the shared file, then copy again \\*/\n',
);

test('words: each state says what to do next, for tokens and for card', () => {
    assert.match(stateText('waiting', 'tokens'), /Giddy Key, Kinnected or your phone/);
    assert.match(stateText('waiting', 'card'), /pay by card/);
    assert.match(stateText('signing', 'tokens'), /Approve the payment on your phone/);
    assert.equal(stateText('paid', 'tokens'), 'Paid. Thank you!');
    assert.equal(stateText('expired'), 'This code ran out.');
    assert.equal(stateText('nonsense'), '');
    assert.deepEqual(Object.keys(METHOD_LABELS), ['tokens', 'card']);
});

test('clock: minutes and seconds left, never below 0:00', () => {
    const now = Date.parse('2027-01-02T01:00:00Z');
    assert.equal(timeLeft('2027-01-02T01:10:00Z', now), '10:00');
    assert.equal(timeLeft('2027-01-02T01:00:09Z', now), '0:09');
    assert.equal(timeLeft('2027-01-02T00:59:00Z', now), '0:00');
    assert.equal(money(25), '$25.00');
});

test('server calls: the answer, or the server\'s own words and code', async () => {
    const seen = [];
    const ok = async (url, opts) => { seen.push({ url, opts }); return { ok: true, json: async () => ({ success: true, key: 'k' }) }; };
    assert.equal((await call('https://api.giddys.ca', '/api/pay-by-phone', { method: 'POST', body: { method: 'tokens' }, fetchImpl: ok })).key, 'k');
    assert.equal(seen[0].url, 'https://api.giddys.ca/api/pay-by-phone');
    assert.equal(JSON.parse(seen[0].opts.body).method, 'tokens');
    const no = async () => ({ ok: false, json: async () => ({ success: false, error: 'Token checkout is not open yet.', code: 'closed' }) });
    await assert.rejects(call('https://api.giddys.ca', '/api/pay-by-phone', { fetchImpl: no }), (e) => e.message === 'Token checkout is not open yet.' && e.code === 'closed');
});

test('the sheet only uses GET and POST (the order server\'s CORS list takes no other method)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'liquidity/pay-by-phone/pay-by-phone.js'), 'utf8');
    assert.doesNotMatch(src, /method: '(DELETE|PUT|PATCH)'/);
    assert.match(src, /\/cancel`, \{ method: 'POST'/);
});

test('QR maker: the copy is cabin-link shared/qr.js byte for byte (edit it there, then copy again)', () => {
    const text = fs.readFileSync(QR, 'utf8'), m = HEADER.exec(text);
    assert.ok(m, 'starts with the cabin-link header');
    assert.equal(m[1], 'qr.js');
    assert.equal(crypto.createHash('sha256').update(text.slice(m[0].length)).digest('hex'), m[2]);
    assert.equal(text, fs.readFileSync(path.join(ROOT, 'apps/giddys-blinko/vendor/cabin-link/qr.js'), 'utf8'), 'the same copy as Blinko\'s');
});

test('QR maker: a pay-by-phone code and its Solana Pay twin read back as the same links', () => {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(QR, 'utf8'), sandbox);
    const jsQR = createRequire(import.meta.url)(path.join(ROOT, 'apps/giddys-blinko/vendor/cabin-link/jsqr.js'));
    for (const link of ['https://api.giddys.ca/p/AbCdEfGhIjKlMnOpQrStUv', 'solana:https://api.giddys.ca/p/AbCdEfGhIjKlMnOpQrStUv']) {
        const rows = sandbox.window.kcQR.matrix(link, 'M'), S = rows.length, scale = 6, q = 4, W = (S + 2 * q) * scale;
        const px = new Uint8ClampedArray(W * W * 4).fill(255);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (rows[y][x]) {
            for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
                const i = (((y + q) * scale + dy) * W + (x + q) * scale + dx) * 4;
                px[i] = px[i + 1] = px[i + 2] = 0;
            }
        }
        assert.equal(jsQR(px, W, W)?.data, link);
        assert.ok(S <= 37, `small enough for a quick scan (version ${(S - 17) / 4})`);
    }
});

test('the phone\'s pay page stays where it is opened (the sign-in wallet works there) and out of search', () => {
    assert.ok(KEEP.includes('/pay'));
    assert.ok(HIDDEN_PAGES.includes('/pay'));
    const page = fs.readFileSync(path.join(ROOT, 'pay.html'), 'utf8');
    assert.match(page, /<meta name="robots" content="noindex">/);
    assert.match(page, /src="\/liquidity\/pay-by-phone\/phone\.js"/);
    assert.doesNotMatch(page, /View this page as markdown/);
    assert.match(fs.readFileSync(path.join(ROOT, 'vite.config.js'), 'utf8'), /'pay\.html'/, 'the build copies pay.html (root pages are listed one by one)');
});
