'use strict';
/**
 * Copies the game's own files into mobile/www, which Capacitor puts inside the iOS and Android apps.
 * Run from this folder: node build-www.js   (npm run build:www)
 * Only what the game needs is copied: index.html, the manifest, src/, assets/, vendor/. Not copied: docs, tests, mobile itself,
 * node_modules, and sw.js (the offline helper is for the website; inside an app every file is already on the phone).
 * In mobile/www/src/main.js the mount options updateCheck: false, hideSolana: true and the app's onAction hook are added (the source file is not changed).
 * The app's own extras (native/blinko-native.js: haptics, share, Game Center) and Capacitor's runtime are copied into mobile/www/native/
 * and loaded just before src/main.js in mobile/www/index.html only. The website never loads them.
 * Writes mobile/www/app-build.txt with the build number so you can tell which build an app contains.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(__dirname, 'www');
const KEEP = ['index.html', 'manifest.webmanifest', 'src', 'assets', 'vendor'];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
let files = 0, bytes = 0;
const copy = (from, to) => {
  const st = fs.statSync(from);
  if (st.isDirectory()) { fs.mkdirSync(to, { recursive: true }); fs.readdirSync(from).forEach(n => copy(path.join(from, n), path.join(to, n))); return; }
  fs.copyFileSync(from, to); files++; bytes += st.size;
};
KEEP.forEach(n => { const from = path.join(root, n); if (!fs.existsSync(from)) throw new Error(`missing ${n}`); copy(from, path.join(out, n)); });

// Inside a store app the "NEW VERSION" banner must be off: a store app changes only through a new reviewed version, never by loading newer game files.
const mainPath = path.join(out, 'src', 'main.js');
const mainText = fs.readFileSync(mainPath, 'utf8');
const patched = mainText.replace("level: 'level1' }", "level: 'level1', updateCheck: false, hideSolana: true, onAction: (name, data) => !!(window.BlinkoNative && window.BlinkoNative.onAction(name, data)) }");
if (patched === mainText) throw new Error("could not turn the update banner off: src/main.js changed shape, update mobile/build-www.js");
fs.writeFileSync(mainPath, patched);

// The app's own extras: Capacitor's runtime (from node_modules, so `npm install` must have run) and native/blinko-native.js, loaded before main.js.
const nativeOut = path.join(out, 'native');
fs.mkdirSync(nativeOut, { recursive: true });
const capRuntime = path.join(__dirname, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js');
// BLINKO_NO_CAP_RUNTIME=1 is only for the game's tests on a machine without packages (tests/mobile.test.js); a real app build always needs it.
if (fs.existsSync(capRuntime)) { fs.copyFileSync(capRuntime, path.join(nativeOut, 'capacitor.js')); files++; }
else if (process.env.BLINKO_NO_CAP_RUNTIME !== '1') throw new Error('missing node_modules/@capacitor/core: run npm install (or npm ci) in mobile/ first');
fs.copyFileSync(path.join(__dirname, 'native', 'blinko-native.js'), path.join(nativeOut, 'blinko-native.js'));
files++;
const indexPath = path.join(out, 'index.html');
const indexText = fs.readFileSync(indexPath, 'utf8');
const mainTag = '<script src="src/main.js"></script>';
if (!indexText.includes(mainTag)) throw new Error('could not find the src/main.js script tag in index.html: update mobile/build-www.js');
fs.writeFileSync(indexPath, indexText.replace(mainTag, '<script src="native/capacitor.js"></script>\n<script src="native/blinko-native.js"></script>\n' + mainTag));

const build = (fs.readFileSync(path.join(root, 'src', 'config.js'), 'utf8').match(/GB\.BUILD\s*=\s*(\d+)/) || [])[1];
fs.writeFileSync(path.join(out, 'app-build.txt'), `Giddy's Blinko build ${build}\n`);
console.log(`mobile/www ready: ${files} files, ${(bytes / 1048576).toFixed(1)} MB, build ${build}`);
