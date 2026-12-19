'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const mobile = path.join(__dirname, '..', 'mobile');

test('the app copy turns the update banner off, leaves the website source alone, and skips docs, tests and the offline helper', () => {
  try {
    execFileSync(process.execPath, [path.join(mobile, 'build-www.js')], { stdio: 'pipe' });
    const www = path.join(mobile, 'www');
    assert.match(fs.readFileSync(path.join(www, 'src', 'main.js'), 'utf8'), /updateCheck: false, hideSolana: true/);
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8'), /hideSolana/);
    ['docs', 'tests', 'mobile', 'sw.js', 'node_modules'].forEach(n => assert.equal(fs.existsSync(path.join(www, n)), false, n));
    ['index.html', 'src', 'assets', 'vendor', 'app-build.txt'].forEach(n => assert.equal(fs.existsSync(path.join(www, n)), true, n));
    const cfg = fs.readFileSync(path.join(__dirname, '..', 'src', 'config.js'), 'utf8').match(/GB\.BUILD = (\d+)/)[1];
    assert.match(fs.readFileSync(path.join(www, 'app-build.txt'), 'utf8'), new RegExp(`build ${cfg}`));
  } finally {
    fs.rmSync(path.join(mobile, 'www'), { recursive: true, force: true });
  }
});

test('mobile/ holds no keys, certificates, .env files or secrets', () => {
  const bad = /(^\.env)|\.(p12|p8|pem|key|keystore|jks|mobileprovision)$|google-services\.json|GoogleService-Info\.plist/i;
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'www' || e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
  const files = walk(mobile);
  assert.deepEqual(files.filter(f => bad.test(path.basename(f))), []);
  files.forEach(f => assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /BEGIN (RSA |EC )?PRIVATE KEY|api[_-]?key\s*[:=]\s*['"][A-Za-z0-9]{16,}/i, f));
  assert.match(fs.readFileSync(path.join(mobile, '.gitignore'), 'utf8'), /^www\/$/m);
});
