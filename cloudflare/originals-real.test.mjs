// The real Golden Giddy's lookup (functions/api/originals/real.js): the holder and the on-chain name, from a stand-in node.
// Run: node cloudflare/originals-real.test.mjs   (no network)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const copy = join(mkdtempSync(join(tmpdir(), 'real-')), 'real.mjs');
writeFileSync(copy, readFileSync(new URL('../functions/api/originals/real.js', import.meta.url)));
const { holderOf, nameOf, REAL } = await import(copy);

const node = answers => async (url, init) => {
  const { method, params } = JSON.parse(init.body);
  return { ok: true, json: async () => ({ result: answers[method](params) }) };
};

test('the holder is the owner of the one account holding the token', async () => {
  const f = node({
    getTokenLargestAccounts: () => ({ value: [{ address: 'ACC', amount: '1' }] }),
    getAccountInfo: p => (p[0] === 'ACC' ? { value: { data: { parsed: { info: { owner: 'OWNER' } } } } } : null),
  });
  assert.equal(await holderOf(f), 'OWNER');
  assert.equal(await holderOf(node({ getTokenLargestAccounts: () => ({ value: [] }) })), null, 'nobody holds it');
});

test('the name comes from the metadata account', async () => {
  const name = 'GOLDEN GIDDY', bytes = new Uint8Array(36); bytes.set([name.length, 0, 0, 0]); bytes.set(new TextEncoder().encode(name), 4);
  const f = node({ getAccountInfo: p => (p[0] === REAL.meta ? { value: { data: [Buffer.from(bytes).toString('base64'), 'base64'] } } : null) });
  assert.equal(await nameOf(f), 'GOLDEN GIDDY');
});
