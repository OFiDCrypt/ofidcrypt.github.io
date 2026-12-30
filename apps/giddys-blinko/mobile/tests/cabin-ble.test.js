'use strict';
// The Play app's Bluetooth for card swaps nearby (Dec 30): the CabinBle plug-in (android/.../CabinBlePlugin.java) is what the shared
// cabin-link link (../vendor/cabin-link/link.js, window.CabinLink.ble) calls. These checks keep the two sides agreeing, since the Java side
// only runs on a phone: the plug-in's name, its calls and events, the Bluetooth ids, and the permissions it needs (none of them required).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const mobile = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(mobile, f), 'utf8');
const java = read('android/app/src/main/java/ca/giddys/blinko/CabinBlePlugin.java');
const link = fs.readFileSync(path.join(mobile, '..', 'vendor', 'cabin-link', 'link.js'), 'utf8');

test('the plug-in is called CabinBle, is registered before the app starts, and has every call the shared link uses', () => {
  assert.match(java, /@CapacitorPlugin\(\s*name = "CabinBle"/);
  assert.match(read('android/app/src/main/java/ca/giddys/blinko/MainActivity.java'), /registerPlugin\(CabinBlePlugin\.class\);\s*\/\/[^\n]*\n\s*super\.onCreate/);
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

test('permissions: Bluetooth only, never for location on Android 12 and up, and Bluetooth is not required to install', () => {
  const man = read('android/app/src/main/AndroidManifest.xml');
  assert.match(man, /<uses-feature android:name="android\.hardware\.bluetooth_le" android:required="false" \/>/);
  assert.match(man, /BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation"/);
  ['BLUETOOTH_ADVERTISE', 'BLUETOOTH_CONNECT'].forEach(p => assert.match(man, new RegExp(`android\\.permission\\.${p}"`)));
  ['BLUETOOTH', 'BLUETOOTH_ADMIN', 'ACCESS_FINE_LOCATION'].forEach(p => assert.match(man, new RegExp(`android\\.permission\\.${p}" android:maxSdkVersion="30"`), `${p} only on Android 11 and older`));
  assert.doesNotMatch(man, /ACCESS_BACKGROUND_LOCATION|CAMERA/);
});
