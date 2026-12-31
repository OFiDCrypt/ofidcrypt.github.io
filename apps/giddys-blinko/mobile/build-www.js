'use strict';
/**
 * Copies the game's own files into mobile/www, which Capacitor puts inside the iOS and Android apps.
 * Run from this folder: node build-www.js   (npm run build:www)
 * Only what the game needs is copied: index.html, the manifest, src/, assets/, vendor/, and the Plinko round's board (plinko/, with the one
 * file of cards-admin/ it reads for the rare cup's card odds; Madden, Dec 29: "The builder and Plinko can also go in the app"). Not copied: docs, tests, mobile itself,
 * the level builder (builder/ reads ../index.html, which the app changes, so the app's crane button opens the website's builder in the phone's browser),
 * node_modules, and sw.js (the offline helper is for the website; inside an app every file is already on the phone).
 * In mobile/www/src/main.js the mount options updateCheck: false, hideSolana: true, client and the app's onAction hook are added, and the engine host
 * is given native/secure-store.js's storage (the source file is not changed).
 * The app's own extras (native/secure-store.js: Keychain / Keystore; native/blinko-native.js: haptics, share, Game Center, recovery code;
 * native/start-game.js) and Capacitor's runtime are copied into mobile/www/native/ and loaded in place of src/main.js's tag in
 * mobile/www/index.html only; start-game.js then starts src/main.js. The website never loads them.
 * native/family-build.js (Dec 30) turns on the family version (src/familyMode.js: Google Play's Families policy) before the game starts.
 * It is in every store build; BLINKO_FAMILY=0 leaves it out, for a version not meant for children.
 * Writes mobile/www/app-build.txt with the build number so you can tell which build an app contains.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
// BLINKO_WWW_OUT is only for mobile/tests (a copy in a temporary folder, so two tests never build into the same place); Capacitor reads www/.
const out = process.env.BLINKO_WWW_OUT ? path.resolve(process.env.BLINKO_WWW_OUT) : path.join(__dirname, 'www');
const KEEP = ['index.html', 'manifest.webmanifest', 'src', 'assets', 'vendor', 'plinko', 'cards-admin/js/distribution.js'];   // a folder, or one file inside a folder

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
let files = 0, bytes = 0;
const copy = (from, to) => {
  const st = fs.statSync(from);
  if (st.isDirectory()) { fs.mkdirSync(to, { recursive: true }); fs.readdirSync(from).forEach(n => copy(path.join(from, n), path.join(to, n))); return; }
  fs.mkdirSync(path.dirname(to), { recursive: true });   // a single file from a folder that is not copied whole (cards-admin/js/distribution.js)
  fs.copyFileSync(from, to); files++; bytes += st.size;
};
KEEP.forEach(n => { const from = path.join(root, n); if (!fs.existsSync(from)) throw new Error(`missing ${n}`); copy(from, path.join(out, n)); });

// Inside a store app the "NEW VERSION" banner must be off: a store app changes only through a new reviewed version, never by loading newer game files.
const mainPath = path.join(out, 'src', 'main.js');
const mainText = fs.readFileSync(mainPath, 'utf8');
// client tells the points engine which app this is (X-Client: ios or android, not web).
// Only the `const options = { ... level: 'level1' };` line is changed: the comment above it in main.js quotes the same words, and a plain
// replace of the first match would edit the comment and leave the app with the update banner on and the Solana row showing.
const optionsLine = /^(\s*const options = \{[^\n]*level: 'level1') \};$/m;
const appOptions = ", updateCheck: false, hideSolana: true, onAction: (name, data) => !!(window.BlinkoNative && window.BlinkoNative.onAction(name, data)), client: (window.BlinkoNative && window.BlinkoNative.platform) || 'web' };";
if ((mainText.match(new RegExp(optionsLine.source, 'gm')) || []).length !== 1) throw new Error("could not turn the update banner off: src/main.js changed shape, update mobile/build-www.js");
const patched = mainText.replace(optionsLine, (all, head) => head + appOptions);
// The account's secrets (player key, refresh token) go to the phone's Keychain / Keystore through native/secure-store.js, not web storage.
const engineCall = 'EngineHost.create({ client: options.client, onAction: options.onAction })';
const withStorage = patched.replace(engineCall, 'EngineHost.create({ client: options.client, onAction: options.onAction, storage: (window.BlinkoSecure && window.BlinkoSecure.engineStorage) || undefined })');
if (withStorage === patched) throw new Error('could not hand the engine host its secure storage: src/main.js changed shape, update mobile/build-www.js');
fs.writeFileSync(mainPath, withStorage);

// The app's own extras: Capacitor's runtime (from node_modules, so `npm install` must have run) and native/blinko-native.js, loaded before main.js.
const nativeOut = path.join(out, 'native');
fs.mkdirSync(nativeOut, { recursive: true });
const capRuntime = path.join(__dirname, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js');
// BLINKO_NO_CAP_RUNTIME=1 is only for the game's tests on a machine without packages (tests/mobile.test.js); a real app build always needs it.
if (fs.existsSync(capRuntime)) { fs.copyFileSync(capRuntime, path.join(nativeOut, 'capacitor.js')); files++; }
else if (process.env.BLINKO_NO_CAP_RUNTIME !== '1') throw new Error('missing node_modules/@capacitor/core: run npm install (or npm ci) in mobile/ first');
// the family version (src/familyMode.js) is in every store build unless BLINKO_FAMILY=0
const family = process.env.BLINKO_FAMILY !== '0';
['secure-store.js', 'blinko-native.js', 'app-links.js', ...(family ? ['family-build.js'] : []), 'start-game.js'].forEach(n => { fs.copyFileSync(path.join(__dirname, 'native', n), path.join(nativeOut, n)); files++; });
const indexPath = path.join(out, 'index.html');
const indexText = fs.readFileSync(indexPath, 'utf8');
const mainTag = '<script src="src/main.js"></script>';
if (!indexText.includes(mainTag)) throw new Error('could not find the src/main.js script tag in index.html: update mobile/build-www.js');
// src/main.js is started by native/start-game.js once the secure store has been read, so the engine host sees the saved account.
fs.writeFileSync(indexPath, indexText.replace(mainTag, [
  '<script src="native/capacitor.js"></script>',
  '<script src="native/secure-store.js"></script>',
  '<script src="native/blinko-native.js"></script>',
  '<script src="native/app-links.js"></script><!-- Dec 24: Android App Link hand-offs from Trip Sheet -->',
  ...(family ? ['<script src="native/family-build.js"></script><!-- Dec 30: the family version (src/familyMode.js) -->'] : []),
  '<script src="native/start-game.js"></script><!-- starts src/main.js -->',
].join('\n')));

const build = (fs.readFileSync(path.join(root, 'src', 'config.js'), 'utf8').match(/GB\.BUILD\s*=\s*(\d+)/) || [])[1];
fs.writeFileSync(path.join(out, 'app-build.txt'), `Giddy's Blinko build ${build}${family ? ' (family version)' : ''}\n`);
console.log(`mobile/www ready: ${files} files, ${(bytes / 1048576).toFixed(1)} MB, build ${build}${family ? ', family version' : ''}`);
