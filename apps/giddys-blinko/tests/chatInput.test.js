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
