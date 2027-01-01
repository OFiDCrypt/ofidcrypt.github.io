'use strict';
// Bluetooth for card swaps nearby (Dec 30): the CabinBle plug-in is what the shared cabin-link link (../vendor/cabin-link/link.js,
// window.CabinLink.ble) calls. Since the family version (Dec 30, Google Play's Families policy) the plug-in is kept out of the Play app
// in android-extras/ (see its README), and the app asks for no Bluetooth or location permission. These checks keep the plug-in and the
// shared link agreeing for when it comes back, and keep the family app free of Bluetooth.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const mobile = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(mobile, f), 'utf8');
const java = read('android-extras/CabinBlePlugin.java');   // kept out of the app (android-extras/README.md)
const link = fs.readFileSync(path.join(mobile, '..', 'vendor', 'cabin-link', 'link.js'), 'utf8');

test('the plug-in is called CabinBle and has every call the shared link uses', () => {
  assert.match(java, /@CapacitorPlugin\(\s*name = "CabinBle"/);
  for (const m of ['isAvailable', 'start', 'stop', 'connect', 'disconnect', 'send']) {
    assert.match(java, new RegExp(`@PluginMethod[^\\n]*\\n\\s*public void ${m}\\(PluginCall call\\)`), `CabinBle.${m}`);
    assert.match(link, new RegExp(`P\\.${m}\\(`), `link.js calls ${m}`);
  }
  for (const ev of ['found', 'connected', 'data', 'disconnected']) {
    assert.match(java, new RegExp(`notifyListeners\\("${ev}"`), `the plug-in sends ${ev}`);
    assert.match(link, new RegExp(`addListener\\('${ev}'`), `link.js listens for ${ev}`);
  }
});

test('the Bluetooth ids: the service is the shared one, and the two lanes sit next to it', () => {
  const service = /SERVICE = '([0-9a-f-]{36})'/.exec(link)[1];
  assert.match(java, new RegExp(`RX = UUID\\.fromString\\("${service.slice(0, -1)}1"\\)`));
  assert.match(java, new RegExp(`TX = UUID\\.fromString\\("${service.slice(0, -1)}2"\\)`));
  const max = +/MAX_BLE = (\d+)/.exec(link)[1];
  assert.ok(max <= 182, 'one write fits the 185 bytes most phones agree to');
});

test('family version: the app has no Bluetooth plug-in and asks for no Bluetooth or location permission', () => {
  assert.doesNotMatch(read('android/app/src/main/java/ca/giddys/blinko/MainActivity.java'), /registerPlugin\(CabinBlePlugin/);
  assert.ok(!fs.existsSync(path.join(mobile, 'android/app/src/main/java/ca/giddys/blinko/CabinBlePlugin.java')), 'not compiled into the app');
  const man = read('android/app/src/main/AndroidManifest.xml');
  assert.doesNotMatch(man, /BLUETOOTH|LOCATION|bluetooth_le/);
});

test('camera (Dec 31, card swap codes): one camera permission, not required to install, no other media permission; iPhone says why', () => {
  const man = read('android/app/src/main/AndroidManifest.xml');
  assert.equal((man.match(/android\.permission\.CAMERA"/g) || []).length, 1);
  assert.match(man, /<uses-feature android:name="android\.hardware\.camera" android:required="false" \/>/);
  assert.doesNotMatch(man, /RECORD_AUDIO|READ_MEDIA|READ_EXTERNAL_STORAGE|ACCESS_BACKGROUND/);
  assert.match(read('ios/App/App/Info.plist'), /<key>NSCameraUsageDescription<\/key>\s*<string>Blinko uses the camera only to read another player's card swap code\. No picture is kept or sent\.<\/string>/);
  const scan = fs.readFileSync(path.join(mobile, '..', 'vendor', 'cabin-link', 'scan.js'), 'utf8');
  assert.match(scan, /audio: false/, 'the scanner never asks for the microphone');
});
