'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GB } = require('./helpers');

test('Rng gives the same sequence for the same seed', () => {
  const a = new GB.Rng(123), b = new GB.Rng(123);
  for (let i = 0; i < 1000; i++) assert.equal(a.next(), b.next());
});

test('Rng gives different sequences for different seeds', () => {
  assert.notEqual(new GB.Rng(1).next(), new GB.Rng(2).next());
});

test('Rng values stay in range and between() includes both ends', () => {
  const r = new GB.Rng(99);
  const seen = new Set();
  for (let i = 0; i < 5000; i++) {
    const f = r.next();
    assert.ok(f >= 0 && f < 1);
    const n = r.between(-3, 3);
    assert.ok(Number.isInteger(n) && n >= -3 && n <= 3);
    seen.add(n);
  }
  assert.equal(seen.size, 7);
});

test('Rng matches the known mulberry32 output for seed 1', () => {
  // Locks the generator so a "harmless" edit cannot silently change every replay.
  const r = new GB.Rng(1);
  assert.equal(r.next(), 0.6270739405881613);
  assert.equal(r.next(), 0.002735721180215478);
});

test('detSin and detCos stay within 1e-12 of Math.sin and Math.cos', () => {
  for (let a = -50; a <= 50; a += 0.0137) {
    assert.ok(Math.abs(GB.detSin(a) - Math.sin(a)) < 1e-12, `sin ${a}`);
    assert.ok(Math.abs(GB.detCos(a) - Math.cos(a)) < 1e-12, `cos ${a}`);
  }
});

test('wrapAngle keeps angles in [-pi, pi]', () => {
  for (let a = -100; a <= 100; a += 0.37) {
    const w = GB.wrapAngle(a);
    assert.ok(w >= -GB.PI - 1e-12 && w <= GB.PI + 1e-12);
  }
});

test('FixedStepper runs the same number of steps at any frame rate', () => {
  const step = GB.CONFIG.step;
  for (const hz of [30, 60, 90, 120, 144]) {
    const s = new GB.FixedStepper(step, 0.1);
    let steps = 0;
    for (let i = 0; i < hz * 10; i++) steps += s.advance(1 / hz, () => true);
    assert.ok(Math.abs(steps - 1200) <= 2, `${hz} Hz gave ${steps} steps`);
  }
});

test('FixedStepper caps a long frame instead of catching up', () => {
  const s = new GB.FixedStepper(GB.CONFIG.step, 0.1);
  const steps = s.advance(30, () => true);   // a 30 second stall
  assert.ok(steps <= Math.ceil(0.1 / GB.CONFIG.step));
});

test('FixedStepper stops early when the callback returns false', () => {
  const s = new GB.FixedStepper(GB.CONFIG.step, 0.1);
  let calls = 0;
  s.advance(0.05, () => { calls++; return false; });
  assert.equal(calls, 1);
});
