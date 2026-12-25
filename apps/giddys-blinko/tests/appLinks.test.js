'use strict';
/** The Android app's links (mobile/native/app-links.js): a wallet app coming back after linking or Return to vault (Dec 25) is kept for the game. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load() {
  let listener = null;
  const events = [];
  const win = {
    Capacitor: { isNativePlatform: () => true },
    capacitorExports: { registerPlugin: () => ({ getLaunchUrl: () => Promise.resolve({ url: null }), addListener: (n, fn) => { listener = fn; } }) },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    dispatchEvent: e => { events.push(e); return true; },
    URL,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'mobile', 'native', 'app-links.js'), 'utf8'), { window: win, URL });
  return { win, open: url => listener({ url }), events };
}

test('a wallet app\u2019s answer on the game\u2019s app link is kept for the game and announced once', () => {
  const { win, open, events } = load();
  const url = 'https://blinko.giddys.ca/?phantom_encryption_public_key=abc&nonce=n&data=d';
  open(url); open(url);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'blinko-wallet-answer');
  assert.equal(win.BlinkoAppLinks.takeWalletAnswer(), url);
  assert.equal(win.BlinkoAppLinks.takeWalletAnswer(), null, 'handed over once');
});

test('only our own address counts as a wallet answer', () => {
  const { win } = load();
  const A = win.BlinkoAppLinks.walletAnswer;
  assert.equal(A('https://blinko.giddys.ca/?errorCode=4001'), true);
  assert.equal(A('https://evil.example/?nonce=n&data=d'), false);
  assert.equal(A('http://blinko.giddys.ca/?nonce=n&data=d'), false);
  assert.equal(A('https://blinko.giddys.ca/#signin=ABC234'), false);
});
