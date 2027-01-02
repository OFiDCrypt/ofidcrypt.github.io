'use strict';
// The store apps' secure storage (native/secure-store.js), the recovery code (native/blinko-native.js) and the Android backup rules.
// Runs with the game's own tests (`node --test` in apps/giddys-blinko) and needs no packages: the Keychain / Keystore plugin is faked here.
// What a fake can't show (the real Keychain and Keystore, reinstalling, backups) is in mobile/README.md, "Checking on a phone".
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const mobile = path.join(__dirname, '..');
const game = path.join(mobile, '..');
const KEY = 'giddys-blinko.engine.v1';
const read = f => fs.readFileSync(f, 'utf8');

function fakeLocalStorage(init) {
  const m = new Map(Object.entries(init || {}));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m };
}

/** The plugin's contract: get rejects when nothing is saved; set / remove resolve. `fail` makes set reject; `hang` makes get never answer. */
function fakePlugin(init, opts) {
  opts = opts || {};
  const m = new Map(Object.entries(init || {}));
  const calls = [];
  return {
    _m: m, calls,
    get: ({ key }) => (opts.hang ? new Promise(() => {}) : m.has(key) ? Promise.resolve({ value: m.get(key) }) : Promise.reject(new Error('Item with given key does not exist'))),
    set: ({
      key,
      value,
    }) => { calls.push(['set', key]); if (opts.fail) return Promise.reject(new Error('keystore broken')); m.set(key, value); return Promise.resolve({ value: true }); },
    remove: ({ key }) => { calls.push([
      'remove',
      key,
    ]); if (!m.has(key)) return Promise.reject(new Error('Item with given key does not exist')); m.delete(key); return Promise.resolve({ value: true }); },
  };
}

function load({ web, plugin, native = true, timeoutMs, platform = 'android', fetch, withEngine } = {}) {
  const win = {
    localStorage: web || fakeLocalStorage(),
    Capacitor: native ? { isNativePlatform: () => true, getPlatform: () => platform } : undefined,
    __blinkoSecurePlugin: plugin,
    __blinkoSecureTimeoutMs: timeoutMs,
    __blinkoNoAutoPrompt: true,
    document: { readyState: 'complete', getElementById: () => null, addEventListener() {} },
    navigator: {},
    fetch,
    setTimeout, clearTimeout, Promise, JSON, Object, Array, Number, String, Math, Date, Error,
    GBlinko: { CONFIG: { engine: { url: 'https://engine.test' } } },
  };
  win.window = win;
  win.globalThis = win;
  const ctx = vm.createContext(win);
  vm.runInContext(read(path.join(mobile, 'native', 'secure-store.js')), ctx, { filename: 'secure-store.js' });
  vm.runInContext(read(path.join(mobile, 'native', 'blinko-native.js')), ctx, { filename: 'blinko-native.js' });
  if (withEngine) vm.runInContext(read(path.join(game, 'src', 'engineHost.js')), ctx, { filename: 'engineHost.js' });
  return win;
}

const secureNames = { playerKey: 'giddys-blinko.playerKey', refreshToken: 'giddys-blinko.refreshToken' };
const tick = () => new Promise(r => setTimeout(r, 0));

test('in a plain browser nothing changes: no storage object, so the engine host keeps localStorage', async () => {
  const w = load({ native: false });
  assert.equal(w.BlinkoSecure.engineStorage, null);
  assert.equal(await w.BlinkoSecure.ready, false);
  assert.equal(w.BlinkoNative.recovery.shouldShowRecovery(), false);
});

test('an older build\'s secrets move from web storage into the secure store, and only then leave web storage', async () => {
  const web = fakeLocalStorage({ [KEY]: JSON.stringify({ playerKey: 'pk_long_secret_value_123', refreshToken: 'rt_1', tickets: [{ roundId: 'r1' }], outbox: [] }) });
  const plugin = fakePlugin();
  const w = load({ web, plugin });
  assert.equal(await w.BlinkoSecure.ready, true);
  assert.equal(plugin._m.get(secureNames.playerKey), 'pk_long_secret_value_123');
  assert.equal(plugin._m.get(secureNames.refreshToken), 'rt_1');
  const left = JSON.parse(web.getItem(KEY));
  assert.equal('playerKey' in left, false);
  assert.equal('refreshToken' in left, false);
  assert.deepEqual(left.tickets, [{ roundId: 'r1' }]);
  // The engine host still sees one whole entry.
  const seen = JSON.parse(w.BlinkoSecure.engineStorage.getItem(KEY));
  assert.equal(seen.playerKey, 'pk_long_secret_value_123');
  assert.equal(seen.refreshToken, 'rt_1');
  assert.deepEqual(seen.tickets, [{ roundId: 'r1' }]);
});

test('if the secure store fails, nothing is deleted and no new secret is put in web storage', async () => {
  const web = fakeLocalStorage({ [KEY]: JSON.stringify({ playerKey: 'pk_long_secret_value_123', refreshToken: 'rt_1', outbox: [] }) });
  const plugin = fakePlugin({}, { fail: true });
  const w = load({ web, plugin });
  assert.equal(await w.BlinkoSecure.ready, false);
  const s = w.BlinkoSecure.engineStorage;
  assert.equal(JSON.parse(s.getItem(KEY)).playerKey, 'pk_long_secret_value_123');   // the account still works this visit
  // The engine saves a rotated refresh token: kept in memory, the old web copy stays as it was, nothing new is added there.
  s.setItem(KEY, JSON.stringify({ playerKey: 'pk_long_secret_value_123', refreshToken: 'rt_2', outbox: [1] }));
  const web1 = JSON.parse(web.getItem(KEY));
  assert.equal(web1.playerKey, 'pk_long_secret_value_123');
  assert.equal(web1.refreshToken, 'rt_1');
  assert.deepEqual(web1.outbox, [1]);
  assert.equal(JSON.parse(s.getItem(KEY)).refreshToken, 'rt_2');
  await w.BlinkoSecure.whenWritten();
  assert.equal(plugin.calls.filter(c => c[0] === 'remove').length, 0);
});

test('a phone with no web storage but a saved Keychain item (an iPhone reinstall) gets the account back', async () => {
  const plugin = fakePlugin({ [secureNames.playerKey]: 'pk_kept_in_keychain_0001', [secureNames.refreshToken]: 'rt_k' });
  const w = load({ plugin, platform: 'ios' });
  assert.equal(await w.BlinkoSecure.ready, true);
  const seen = JSON.parse(w.BlinkoSecure.engineStorage.getItem(KEY));
  assert.equal(seen.playerKey, 'pk_kept_in_keychain_0001');
  assert.equal(seen.refreshToken, 'rt_k');
  assert.equal(w.BlinkoNative.platform, 'ios');
});

test('the store never answering in time: the game starts anyway and the secure store is left alone', async () => {
  const plugin = fakePlugin({}, { hang: true });
  const w = load({ plugin, timeoutMs: 30 });
  assert.equal(await w.BlinkoSecure.ready, false);
  w.BlinkoSecure.engineStorage.setItem(KEY, JSON.stringify({ playerKey: 'pk_new_this_visit_00001', refreshToken: 'rt_x' }));
  await w.BlinkoSecure.whenWritten();
  assert.deepEqual(plugin.calls, []);
  assert.equal(JSON.parse(w.localStorage.getItem(KEY)).playerKey, undefined);
});

test('the real engine host reads the account from the secure store and writes a rotated refresh token back there only', async () => {
  const plugin = fakePlugin({ [secureNames.playerKey]: 'pk_engine_test_000001', [secureNames.refreshToken]: 'rt_old' });
  const asked = [];
  const fetch = async (url, init) => {
    asked.push([url, init.headers['X-Client'], init.body]);
    if (url.endsWith('/v1/auth/refresh')) return {
      ok: true,
      status: 200,
      json: async () => ({ accessToken: 'at', refreshToken: 'rt_new', expiresIn: 900, me: { profile: { id: 'pl_1' } } }),
    };
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const w = load({ plugin, fetch, withEngine: true });
  await w.BlinkoSecure.ready;
  const engine = w.GBlinko.EngineHost.create({
    client: w.BlinkoNative.platform,
    storage: w.BlinkoSecure.engineStorage,
    fetch,
    ui: { confirm: async () => true, prompt: async () => null, show: async () => true },
  });
  assert.equal(engine.api.state().playerKey, 'pk_engine_test_000001');
  await engine.api.restore();
  await w.BlinkoSecure.whenWritten();
  const refreshCall = asked.find(a => a[0].endsWith('/v1/auth/refresh'));
  assert.ok(refreshCall, 'signed in with the saved refresh token');
  assert.equal(refreshCall[1], 'android');
  assert.match(refreshCall[2], /rt_old/);
  assert.equal(plugin._m.get(secureNames.refreshToken), 'rt_new');
  const web = w.localStorage.getItem(KEY) || '';
  assert.doesNotMatch(web, /rt_new|rt_old|pk_engine_test/);
  // Deleting the account in the app (the engine host forgets the phone's account) removes both secrets from the secure store.
  await new Promise(r => setTimeout(r, 50));   // let the sign-in's own follow-up calls finish
  await engine.api.deleteAccount();
  await new Promise(r => setTimeout(r, 50));
  await w.BlinkoSecure.whenWritten();
  assert.equal(plugin._m.size, 0);
});

test('the recovery code is offered after a few rounds with an account, and LATER asks again later', async () => {
  const plugin = fakePlugin({ [secureNames.playerKey]: 'pk_recovery_0000000001' });
  const w = load({ plugin });
  await w.BlinkoSecure.ready;
  const r = w.BlinkoNative.recovery;
  assert.equal(r.shouldShowRecovery(), false);
  w.localStorage.setItem('giddys-blinko.app.accountRounds', '3');
  assert.equal(r.shouldShowRecovery(), true);
  w.localStorage.setItem('giddys-blinko.app.recoveryLater', '8');
  assert.equal(r.shouldShowRecovery(), false);
  w.localStorage.setItem('giddys-blinko.app.accountRounds', '8');
  assert.equal(r.shouldShowRecovery(), true);
  w.localStorage.setItem('giddys-blinko.app.recoverySaved', '1');
  assert.equal(r.shouldShowRecovery(), false);
  // The counts are plain settings; the code itself is never written to web storage.
  assert.doesNotMatch(JSON.stringify([...w.localStorage._m]), /pk_recovery/);
});

test('a fresh install with no account offers the recovery code once; a typed code is checked with the engine before it is kept', async () => {
  const plugin = fakePlugin();
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.playerKey === 'pk_good_saved_code_0001') return { ok: true, status: 200, json: async () => ({ refreshToken: 'rt_r', accessToken: 'a' }) };
    return { ok: false, status: 401, json: async () => ({ error: { code: 'bad_player_key' } }) };
  };
  const w = load({ plugin, fetch });
  await w.BlinkoSecure.ready;
  const r = w.BlinkoNative.recovery;
  assert.equal(r.shouldOfferRestore(), true);
  assert.equal(await r.restoreFromCode('short'), 'bad');
  assert.equal(await r.restoreFromCode('pk_wrong_code_000000001'), 'bad');
  assert.equal(plugin._m.size, 0);
  assert.equal(await r.restoreFromCode('  pk_good_saved_code_0001 '), 'ok');
  assert.equal(plugin._m.get(secureNames.playerKey), 'pk_good_saved_code_0001');
  assert.equal(plugin._m.get(secureNames.refreshToken), 'rt_r');
  assert.equal(r.shouldOfferRestore(), false);   // there is an account now
});

test('Android backups leave the secure store\'s file out, and the manifest points at both rule files', () => {
  const xml = path.join(mobile, 'android', 'app', 'src', 'main', 'res', 'xml');
  const manifest = read(path.join(mobile, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'));
  assert.match(manifest, /android:fullBackupContent="@xml\/backup_rules"/);
  assert.match(manifest, /android:dataExtractionRules="@xml\/data_extraction_rules"/);
  const full = read(path.join(xml, 'backup_rules.xml'));
  const extract = read(path.join(xml, 'data_extraction_rules.xml'));
  assert.match(full, /<exclude domain="sharedpref" path="cap_sec.xml" \/>/);
  assert.equal((extract.match(/<exclude domain="sharedpref" path="cap_sec.xml" \/>/g) || []).length, 2);
  assert.match(extract, /<cloud-backup>[\s\S]*<device-transfer>/);
  // The file name must match the plugin's own (PasswordStorageHelper PREFERENCES_FILE) when the plugin is installed.
  const helper = path.join(mobile, 'node_modules', 'capacitor-secure-storage-plugin', 'android', 'src', 'main', 'java', 'com', 'whitestein', 'securestorage', 'PasswordStorageHelper.java');
  if (fs.existsSync(helper)) assert.match(read(helper), /PREFERENCES_FILE = "cap_sec"/);
});

test('the plugin is pinned and registered in both native projects', () => {
  const pkg = JSON.parse(read(path.join(mobile, 'package.json')));
  assert.equal(pkg.dependencies['capacitor-secure-storage-plugin'], '0.15.0');
  assert.match(pkg.dependencies['@capacitor/core'], /^\^9\./);
  assert.match(read(path.join(mobile, 'android', 'capacitor.settings.gradle')), /capacitor-secure-storage-plugin/);
  assert.match(read(path.join(mobile, 'android', 'app', 'capacitor.build.gradle')), /project\(':capacitor-secure-storage-plugin'\)/);
  assert.match(read(path.join(mobile, 'ios', 'App', 'CapApp-SPM', 'Package.swift')), /CapacitorSecureStoragePlugin/);
});

test('the app copy hands the engine host the secure storage and its client, and starts main.js after the secure store', () => {
  const src = read(path.join(mobile, 'build-www.js'));
  assert.match(src, /storage: \(window\.BlinkoSecure && window\.BlinkoSecure\.engineStorage\)/);
  assert.match(src, /client: \(window\.BlinkoNative && window\.BlinkoNative\.platform\)/);
  const order = ['native/capacitor.js', 'native/secure-store.js', 'native/blinko-native.js', 'native/app-links.js', 'native/family-build.js', 'native/start-game.js'].map(s => src.lastIndexOf(s));
  assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), order.join(','));
  // The website's own files never load the app's storage.
  assert.doesNotMatch(read(path.join(game, 'index.html')), /secure-store|start-game/);
  assert.doesNotMatch(read(path.join(game, 'src', 'main.js')), /BlinkoSecure/);
});

test('the account\'s secrets never reach a log line', () => {
  ['secure-store.js', 'blinko-native.js', 'start-game.js'].forEach(f => assert.doesNotMatch(read(path.join(mobile, 'native', f)), /console\./, f));
});

// Keep node from waiting on the fakes' timers.
test.after(() => tick());

// The phone apps against the web source, file by file: run before every store build (Madden, 21 Dec 2026).
test('the app copy is the web source file for file, except the two lines build-www.js changes and the app-only native/ files', () => {
  const { execFileSync } = require('child_process');
  const os = require('os');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'blinko-www-'));
  try {
    const hasRuntime = fs.existsSync(path.join(mobile, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js'));
    execFileSync(
      process.execPath,
      [path.join(mobile, 'build-www.js')],
      { stdio: 'pipe', env: { ...process.env, BLINKO_WWW_OUT: out, BLINKO_NO_CAP_RUNTIME: hasRuntime ? '' : '1' } },
    );
    const walk = (root, d = '') => fs.readdirSync(path.join(root, d), { withFileTypes: true })
      .flatMap(e => (e.isDirectory() ? walk(root, path.join(d, e.name)) : [path.join(d, e.name)]));
    const KEEP = ['index.html', 'manifest.webmanifest', 'src', 'assets', 'vendor', 'plinko', 'cards-admin/js/distribution.js'];   // as mobile/build-www.js
    const source = KEEP.flatMap(n => (fs.statSync(path.join(game, n)).isDirectory() ? walk(game, n) : [n])).sort();
    const app = walk(out).sort();
    const appOnly = app.filter(f => !source.includes(f));
    const expectedAppOnly = ['app-build.txt', 'native/app-links.js', 'native/blinko-native.js', 'native/family-build.js', 'native/secure-store.js', 'native/start-game.js'].concat(hasRuntime ? ['native/capacitor.js'] : []).map(f => f.split('/').join(path.sep)).sort();
    assert.deepEqual(appOnly.sort(), expectedAppOnly);
    assert.deepEqual(source.filter(f => !app.includes(f)), []);
    const changed = source.filter(f => !fs.readFileSync(path.join(game, f)).equals(fs.readFileSync(path.join(out, f))));
    assert.deepEqual(changed, ['index.html', path.join('src', 'main.js')]);
    // main.js: exactly the options line and the engine host line differ, and the options line (not the comment above it) carries the app's options.
    const a = read(path.join(game, 'src', 'main.js')).split('\n'), b = read(path.join(out, 'src', 'main.js')).split('\n');
    assert.equal(a.length, b.length);
    const lines = a.map((l, i) => (l === b[i] ? null : i)).filter(i => i !== null);
    assert.equal(lines.length, 2);
    assert.match(b[lines[0]], /^\s*const options = \{.*updateCheck: false, hideSolana: true, onAction: .*client: /);
    assert.match(b[lines[1]], /EngineHost\.create\(\{ client: options\.client, onAction: options\.onAction, storage: /);
    execFileSync(process.execPath, ['--check', path.join(out, 'src', 'main.js')]);
    // index.html: only the main.js tag is swapped for the app's six scripts (the sixth, Dec 30: native/family-build.js).
    const ia = read(path.join(game, 'index.html')).split('\n'), ib = read(path.join(out, 'index.html')).split('\n');
    assert.equal(ib.length, ia.length + 5);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

// The app ID set in Google Play Console (Madden, 22 Dec 2026). Every place that names it must agree, or the store refuses the upload.
test('the app ID is ca.giddys.blinko everywhere: Capacitor, Android, iOS and Codemagic', () => {
  const ID = 'ca.giddys.blinko';
  assert.equal(JSON.parse(read(path.join(mobile, 'capacitor.config.json'))).appId, ID);
  const gradle = read(path.join(mobile, 'android', 'app', 'build.gradle'));
  assert.match(gradle, new RegExp(`namespace = "${ID.replace(/\./g, '\\.')}"`));
  assert.match(gradle, new RegExp(`applicationId "${ID.replace(/\./g, '\\.')}"`));
  const activity = path.join(mobile, 'android', 'app', 'src', 'main', 'java', ...ID.split('.'), 'MainActivity.java');
  assert.match(read(activity), new RegExp(`^package ${ID.replace(/\./g, '\\.')};`, 'm'));
  const strings = read(path.join(mobile, 'android', 'app', 'src', 'main', 'res', 'values', 'strings.xml'));
  assert.match(strings, new RegExp(`<string name="package_name">${ID}</string>`));
  const pbx = read(path.join(mobile, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj'));
  assert.equal((pbx.match(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g) || []).every(l => l.endsWith(`= ${ID};`)), true);
  assert.match(read(path.join(mobile, '..', '..', '..', 'codemagic.yaml')), new RegExp(`bundle_identifier: ${ID.replace(/\./g, '\\.')}\\s`));
  ['capacitor.config.json', path.join('android', 'app', 'build.gradle'), path.join('native', 'blinko-native.js')].forEach(f => assert.doesNotMatch(read(path.join(mobile, f)), /giddysblinko\.app/, f));
});

test('the release build targets the current Android version, numbers itself from the game build and never holds the upload key', () => {
  const gradle = read(path.join(mobile, 'android', 'app', 'build.gradle'));
  assert.match(gradle, /targetSdkVersion rootProject\.ext\.targetSdkVersion/);
  assert.match(read(path.join(mobile, 'android', 'variables.gradle')), /targetSdkVersion = (3[5-9]|[4-9]\d)/);
  assert.match(gradle, /versionCode blinkoVersionCode/);
  assert.match(gradle, /GB\\\.BUILD/);
  assert.match(gradle, /CM_KEYSTORE_PATH/);
  assert.doesNotMatch(gradle, /storePassword\s+['"][^'"]+['"]/);   // no password written into the file
  const ignore = read(path.join(mobile, 'android', '.gitignore'));
  ['keystore.properties', '*.jks', '*.keystore'].forEach(n => assert.ok(ignore.split('\n').includes(n), n));
  const cm = read(path.join(mobile, '..', '..', '..', 'codemagic.yaml'));
  assert.match(cm, /giddys-blinko-android:[\s\S]*android_signing:[\s\S]*bundleRelease/);
  assert.match(cm, /google_play:\s*\n\s*credentials: \$GOOGLE_PLAY_SERVICE_ACCOUNT_CREDENTIALS\s*\n\s*track: internal\s*\n\s*submit_as_draft: true/);   // drafts only: nothing reaches testers without Madden's rollout
});
