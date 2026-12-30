'use strict';
// The card collection's pages (Tokin, Dec 30): a swipe never fires a card's tap first, and the cards wave in (top row left to right, then
// the next row, settling down into place) and out the same way. Shared Liquidity modules: src/liquidity/gestures.js and src/liquidity/wave.js.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
['src/liquidity/gestures.js', 'src/liquidity/wave.js'].forEach(f => vm.runInThisContext(read(f), { filename: f }));
const G = globalThis.LiquidityGestures, W = globalThis.LiquidityWave;

test('a tap is the same finger, down and up on the same card, never further than the slop on the way', () => {
  const t = G.tap({ slop: 10 }), a = {}, b = {};
  t.down(100, 100, 1, a); t.move(104, 102, 1); assert.equal(t.up(103, 101, 1, a), true, 'a small wobble is still a tap');
  t.down(100, 100, 1, a); t.move(160, 100, 1); assert.equal(t.up(160, 100, 1, b), false, 'a swipe that lifts over another card');
  t.down(100, 100, 1, a); t.move(150, 100, 1); t.move(102, 100, 1); assert.equal(t.up(101, 100, 1, a), false, 'out and back is a swipe, not a tap');
  t.down(100, 100, 1, a); t.cancel(); assert.equal(t.up(100, 100, 1, a), false, 'the page turned or a hold fired');
  assert.equal(t.up(100, 100, 1, a), false, 'no finger down, no tap');
  t.down(100, 100, 1, a); t.move(300, 300, 2); assert.equal(t.up(100, 100, 1, a), true, 'another finger\u2019s moves don\u2019t count');
});

test('the wave runs in reading order: the top row left to right, then the next row; it leaves the same way, quicker', () => {
  const p = W.plan(6, 3, 'in');
  assert.deepEqual(p.map(x => x.index), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(p.map(x => x.row), [0, 0, 0, 1, 1, 1]);
  assert.ok(p.every((x, i) => !i || x.delay > p[i - 1].delay), 'each card after the one before');
  assert.ok(W.total(6, 'in') <= 450, 'quick: six cards in under half a second');
  assert.ok(W.total(6, 'out') < W.total(6, 'in'), 'leaving is quicker still');
});

test('the wave moves each card and its words together, from raised to in place, and back the same way', () => {
  const tw = [], scene = { tweens: { add: o => { tw.push(o); if (o.onComplete) o.onComplete(); } } };
  const obj = () => ({ scene: 1, x: 0, y: 50, alpha: 1, scaleX: 1, scaleY: 1, setY(v) { this.y = v; return this; }, setAlpha(v) { this.alpha = v; return this; }, setScale(a, b) { this.scaleX = a; this.scaleY = b; return this; } });
  const g = [[obj(), obj()], [obj()]];
  let done = 0;
  W.phaser(scene, g, { dir: 'in', cols: 3, done: () => done++ });
  assert.equal(tw.length, 3); assert.equal(done, 1);
  assert.equal(g[0][0].y, 50 - W.TIMING.lift, 'starts raised'); assert.equal(tw[0].y, 50, 'settles down into its place');
  assert.equal(tw[0].delay, tw[1].delay, 'a card and its words move together'); assert.ok(tw[2].delay > tw[0].delay);
});

test('wired in: the collection uses both, every finger move reaches it, off with motion effects off and in Lite mode', () => {
  const book = read('src/view/cardBook.js'), scene = read('src/scenes/gameScene.js'), html = read('index.html');
  assert.ok(html.includes('src/liquidity/gestures.js') && html.includes('src/liquidity/wave.js'));
  assert.match(book, /if \(guard\) \{ if \(!guard\.up\(/, 'a card taps only on a real tap');
  assert.match(book, /if \(dir && this\.tapGuard\) this\.tapGuard\.cancel\(\);/, 'a page turn cancels the tap');
  assert.match(book, /if \(GB\.Motion && !GB\.Motion\.on\(s\)\) return false;/);
  assert.match(book, /if \(s\.settings && s\.settings\.liteMode\) return false;/);
  assert.match(book, /LiquidityWave\.phaser\(this\.scene, this\.tiles, \{ dir: 'out'/);
  assert.match(book, /LiquidityWave\.phaser\(this\.scene, this\.tiles, \{ dir: 'in'/);
  assert.match(scene, /if \(this\.cardBook && this\.cardBook\.isOpen\) this\.cardBook\.pointerMove\(pointer\);/);
});
