'use strict';
// The game's Ask Giddy text box (src/view/chatInput.js): laid over the drawer's footer button on the page, sends on Enter, put away on Escape.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

globalThis.GBlinko = globalThis.GBlinko || {};
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src/view/chatInput.js'), 'utf8'), { filename: 'src/view/chatInput.js' });
const CI = globalThis.GBlinko.ChatInput;

function fakeDoc() {
  const make = tag => ({ tagName: tag.toUpperCase(), style: {}, children: [], listeners: {}, value: '', parentNode: null, offsetWidth: 1,
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }, removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; },
    setAttribute() {}, addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }, fire(t, e = {}) { (this.listeners[t] || []).forEach(f => f(Object.assign({ preventDefault() {}, stopPropagation() {} }, e))); },
    focus() { doc.activeElement = this; }, blur() {} });
  const doc = { activeElement: null, body: make('body'), createElement: make };
  return doc;
}
const scene = { cameras: { main: { zoom: 2, worldView: { x: 0, y: -100 } } }, scale: { width: 720, height: 1280, canvasBounds: { x: 10, y: 0, width: 360, height: 640 } } };

test('toPage: world -> page through the camera and the canvas\'s size and place on the page', () => {
  assert.deepEqual(CI.toPage(scene, 100, 0), { x: 10 + 100 * 2 * 0.5, y: (0 + 100) * 2 * 0.5, k: 1 });
});

test('the box: over the button, focused, sends the trimmed question and goes; empty or Escape puts it away', () => {
  const was = globalThis.document;
  const doc = globalThis.document = fakeDoc();
  try {
    const sent = [], closed = [];
    const box = CI.open({ scene, rect: () => ({ x: 20, y: 500, w: 300, h: 44, r: 10 }), placeholder: 'Ask a question', max: 500, onSend: t => sent.push(t), onClose: () => closed.push(1) });
    const form = doc.body.children[0], input = form.children[0];
    assert.equal(form.style.left, '30px'); assert.equal(form.style.top, '600px'); assert.equal(form.style.width, '300px'); assert.equal(form.style.height, '44px');
    assert.equal(form.style.opacity, '1', 'faded in');
    assert.equal(doc.activeElement, input, 'focused, so the phone shows its keyboard');
    assert.equal(input.maxLength, 500);
    const go = form.children[1];
    assert.match(go.innerHTML, /^<svg/, 'the enter-key icon, not a word');
    assert.equal(go.style.height, '36px'); assert.equal(go.style.borderRadius, '6px', 'the box\'s corners (10) less the 4 px gap: the same shape inside it');
    input.value = '  how do I win?  ';
    form.fire('submit');
    assert.deepEqual(sent, ['how do I win?']);
    assert.equal(closed.length, 1); assert.equal(box.open, false);
    assert.equal(form.style.opacity, '0', 'fades out the way it came');
    const again = CI.open({ scene, rect: () => ({ x: 0, y: 0, w: 10, h: 10 }), onSend: t => sent.push(t), onClose: () => closed.push(2) });
    again.input.fire('keydown', { key: 'Escape' });
    assert.equal(again.open, false); assert.deepEqual(closed, [1, 2]); assert.equal(sent.length, 1, 'nothing sent');
  } finally { globalThis.document = was; }
});

test('an iPhone keyboard: the game and the box move up together by what is covered, and back down when the box goes; focus tells the chat', async () => {
  const was = globalThis.document, wasVv = globalThis.visualViewport, wasCore = globalThis.GiddyChatCore;
  const doc = globalThis.document = fakeDoc();
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src/chat/chatCore.js'), 'utf8'), { filename: 'src/chat/chatCore.js' });
  const wasIh = globalThis.innerHeight; globalThis.innerHeight = 800;
  const vv = globalThis.visualViewport = { offsetTop: 0, height: 800, on: {}, addEventListener(t, f) { this.on[t] = f; }, removeEventListener(t) { delete this.on[t]; } };
  try {
    const page = { style: {} }, s2 = Object.assign({}, scene, { game: { canvas: { parentElement: page } } });
    const lifts = [], focus = [];
    const box = CI.open({ scene: s2, rect: () => ({ x: 20, y: 500, w: 300, h: 44, r: 10 }), onSend() {}, onClose() {}, onLift: (px, k) => lifts.push([px, k]), onFocus: on => focus.push(on) });
    const form = doc.body.children[0];
    assert.equal(box.lift, 0, 'a computer or Android: nothing covered');
    vv.height = 500; vv.on.resize();   // the box's bottom is at 644 page px
    assert.equal(box.lift, 0, 'nothing moves while the keyboard is still opening');
    vv.on.resize();   // the keyboard reports again
    await new Promise(r => setTimeout(r, 130));   // the reports have stopped: one move
    assert.equal(box.lift, 644 + 8 - 500);
    assert.equal(page.style.transform, 'translateY(-152px)', 'the game moves up');
    assert.equal(form.style.transform, 'translateY(-152px)', 'with the box');
    assert.match(page.style.transition, /transform 320ms/, 'smoothly');
    assert.deepEqual(lifts.map(l => [l[0], l[1].k, l[1].open]), [[0, 1, false], [152, 1, true]], 'the chat hears the lift and that a keyboard is up');
    box.input.fire('focus');
    assert.deepEqual(focus, [true]);
    box.close();
    assert.equal(page.style.transform, '', 'back down the same way');
    assert.deepEqual(focus, [true, false]);
  } finally { globalThis.document = was; globalThis.visualViewport = wasVv; globalThis.GiddyChatCore = wasCore; globalThis.innerHeight = wasIh; }
});

test('what was typed comes back: value fills the box, and putting it away hands back what was in it', () => {
  const was = globalThis.document;
  globalThis.document = fakeDoc();
  try {
    let left = null;
    const box = CI.open({ scene, rect: () => ({ x: 0, y: 0, w: 10, h: 10 }), value: 'how do I', onSend() {}, onClose: t => { left = t; } });
    assert.equal(box.input.value, 'how do I');
    box.input.value = 'how do I win';
    box.input.fire('keydown', { key: 'Escape' });
    assert.equal(left, 'how do I win');
  } finally { globalThis.document = was; }
});
