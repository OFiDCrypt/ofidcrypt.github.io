'use strict';
// The account deletion page (delete-account.html, Google Play's web link) and the in-app DELETE ACCOUNT button it points back to.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'delete-account.html'), 'utf8');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('the deletion page talks to the same points engine as the game, and the recovery code goes only in a POST body', () => {
  const engine = read('src/config.js').match(/engine: \{ url: '([^']+)'/)[1];
  assert.ok(page.includes(`var ENGINE = '${engine}';`), 'same engine address as CONFIG.engine.url');
  assert.match(page, /\/v1\/auth\/player-key', \{ method: 'POST'/);
  assert.match(page, /\/v1\/me', \{ method: 'DELETE'/);
  assert.doesNotMatch(page, /localStorage|sessionStorage|console\.log|location\.(search|hash)\s*=/, 'the code is not kept, logged or put in the address');
});

test('the deletion page: in-app steps, the 30-day email promise (Madden), and its own address on blinko.giddys.ca', () => {
  assert.ok(page.includes('<strong>DELETE ACCOUNT</strong>'));
  assert.match(page, /within 30 days of your request/);
  assert.ok(page.includes('<link rel="canonical" href="https://blinko.giddys.ca/delete-account">'));
  assert.doesNotMatch(page, /giddys\.ca\/blinko\/delete-account/, 'the old address was never built');
  const policy = path.join(root, '..', '..', 'docs', 'privacy-policy.html');
  const p = fs.existsSync(policy) ? fs.readFileSync(policy, 'utf8') : '';
  if (p.includes('id="delete-blinko"')) {   // the 1.1.0 policy (redesign); site-beta keeps the site's older page
    assert.ok(p.includes('href="https://blinko.giddys.ca/delete-account"'), 'the privacy policy links to it');
    assert.match(p, /within 30 days/);
  }
});

test('DELETE ACCOUNT stays in the game and in the store build (Google Play wants deletion startable inside the app)', () => {
  assert.match(read('src/engineHost.js'), /canDelete: true/);
  assert.match(read('src/engineHost.js'), /name === 'delete-account'\) \{ deleteAccount\(\); return true; \}/);
  assert.match(read('src/view/accountScreen.js'), /if \(profile\.canDelete\) buttons\.push\(\{ name: 'delete-account', label: 'DELETE ACCOUNT'/);
  const build = path.join(root, 'mobile', 'build-www.js'), native = path.join(root, 'mobile', 'native', 'blinko-native.js');
  if (fs.existsSync(build)) {   // site-beta has no mobile/
    assert.match(fs.readFileSync(build, 'utf8'), /const KEEP = \[[^\]]*'src'/, 'the store build carries src/ (engineHost and the Account drawer)');
    assert.doesNotMatch(fs.readFileSync(native, 'utf8'), /delete-account/, 'the app does not take over the delete tap');
  }
});
