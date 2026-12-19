'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const mobile = path.join(__dirname, '..', 'mobile');

test('the app copy turns the update banner off, leaves the website source alone, and skips docs, tests and the offline helper', () => {
  try {
    // Without `npm install` in mobile/ (the game's own test runs need no packages) Capacitor's runtime is skipped; with it, it must be copied.
    const hasRuntime = fs.existsSync(path.join(mobile, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js'));
    execFileSync(process.execPath, [path.join(mobile, 'build-www.js')], { stdio: 'pipe', env: { ...process.env, BLINKO_NO_CAP_RUNTIME: hasRuntime ? '' : '1' } });
    const www = path.join(mobile, 'www');
    assert.match(fs.readFileSync(path.join(www, 'src', 'main.js'), 'utf8'), /updateCheck: false, hideSolana: true, onAction: /);
    // The app's extras load before main.js in the app copy only; the website's index.html never mentions them.
    const appIndex = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
    assert.ok(appIndex.indexOf('native/blinko-native.js') > 0 && appIndex.indexOf('native/blinko-native.js') < appIndex.indexOf('src/main.js'));
    assert.equal(fs.existsSync(path.join(www, 'native', 'blinko-native.js')), true);
    assert.equal(fs.existsSync(path.join(www, 'native', 'capacitor.js')), hasRuntime);
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), /blinko-native|capacitor\.js/);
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
  // Skipped: packages, generated copies of the game (www/, the iOS and Android public/ folders), build output, and links (the iOS project links into node_modules).
  const skip = new Set(['www', 'node_modules', 'public', 'build', '.gradle', 'DerivedData', 'Pods']);
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isSymbolicLink() ? [] : e.isDirectory() ? (skip.has(e.name) ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
  const files = walk(mobile);
  assert.deepEqual(files.filter(f => bad.test(path.basename(f))), []);
  files.forEach(f => assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /BEGIN (RSA |EC )?PRIVATE KEY|api[_-]?key\s*[:=]\s*['"][A-Za-z0-9]{16,}/i, f));
  assert.match(fs.readFileSync(path.join(mobile, '.gitignore'), 'utf8'), /^www\/$/m);
});

test('the app-only bridge stays points-only: no wallet, token or chain code', () => {
  const src = fs.readFileSync(path.join(mobile, 'native', 'blinko-native.js'), 'utf8');
  assert.doesNotMatch(src, /solana|phantom|wallet|nft|mint|EXPB|GIDDY coin|CADG/i);
  ['Haptics', 'Share', 'GameCenter', "source === 'player'", 'round_ended'].forEach(s => assert.ok(src.includes(s), s));
});
