// The bell goes into the header only once notices.css has loaded, so a refresh never shows an unstyled grey button
// (Madden, Jan 2, 2027). Runs site-bell.js and blog-bell.js against a tiny stand-in page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function page() {
  const added = [];
  const mk = (tag) => ({
    tag,
    dataset: {},
    classList: { add() {} },
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
    closest: () => true,
    parentNode: null,
  });
  const kids = [];
  const menu = mk('button'); menu.cls = 'menu-btn';
  const holder = {
    kids, classList: { add() {} }, closest: () => true,
    querySelector: (q) => (q === '.menu-btn' ? menu : q.includes('bell') ? kids.find((k) => k.dataset.tool === 'bell') || null : null),
    insertBefore: (el) => kids.push(el), appendChild: (el) => kids.push(el),
  };
  menu.parentNode = holder;
  const doc = {
    currentScript: { src: 'https://x.test/liquidity/blog-bell.js?v=1' },
    querySelector: (q) => (q.startsWith('.header') ? holder : null),
    createElement: mk,
    head: { appendChild: (el) => added.push(el) },
  };
  const root = { document: doc, LiquidityBlogBrand: { host: 'giddys', get: () => 'giddys', name: (n) => n, set() {} }, addEventListener() {} };
  root.window = root;
  return { root, added, kids };
}
const run = (file, p) => vm.runInNewContext(readFileSync(file, 'utf8'), Object.assign(p.root, { Promise, URL }));
const css = (p) => p.added.find((e) => e.tag === 'link' && String(e.href).includes('notices.css'));

test('blog bell waits for notices.css before it shows', () => {
  const p = page(); run('liquidity/blog-bell.js', p);
  assert.equal(p.kids.length, 0, 'no button before the look loads');
  assert.ok(!p.added.some((e) => String(e.src || '').includes('notices.js')), 'no list before the button');
  css(p).onload();
  assert.equal(p.kids.length, 1); assert.equal(p.kids[0].dataset.tool, 'bell');
  assert.ok(p.added.some((e) => String(e.src).includes('notices.js')));
});

test('website bell waits for notices.css before it shows', async () => {
  const p = page(); run('liquidity/notify/site-bell.js', p);
  assert.equal(p.kids.length, 0, 'no button before the look loads');
  for (const e of p.added) e.onload && e.onload();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(p.kids.length, 1); assert.equal(p.kids[0].attrs['aria-label'], 'Notifications');
  assert.ok(p.added.some((e) => String(e.src).includes('notices.js')));
});
