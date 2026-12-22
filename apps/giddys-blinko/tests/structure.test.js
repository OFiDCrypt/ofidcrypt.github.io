'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const listed = [...html.matchAll(/<script src="(src\/[^"]+)"/g)].map(m => m[1]);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
const srcFiles = walk(path.join(root, 'src')).map(f => path.relative(root, f).split(path.sep).join('/')).filter(f => f !== 'src/sim/node.js');

test('index.html loads every source file, and every listed file exists', () => {
  assert.deepEqual([...listed].sort(), [...srcFiles].sort());
});

test('index.html loads files in a safe order (config first, main last, sim before view)', () => {
  // The one exception: core/linkHash.js runs first of all, in the head, so a #link= token leaves the address before any other script sees it.
  assert.equal(listed[0], 'src/core/linkHash.js');
  assert.equal(listed[1], 'src/config.js');
  assert.equal(listed[listed.length - 1], 'src/main.js');
  const lastSim = Math.max(...listed.map((f, i) => (f.startsWith('src/sim/') ? i : -1)));
  const firstView = listed.findIndex(f => f.startsWith('src/view/'));
  assert.ok(lastSim < firstView);
});

test('the simulation and shared data files never touch Phaser or the browser', () => {
  const pure = srcFiles.filter(f => /^src\/(sim|core\/validate|config|levels|themes)/.test(f));
  assert.ok(pure.length > 10);
  pure.forEach(f => {
    const code = fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\b(Phaser|window|document|localStorage|navigator)\b/, f);
  });
});

test('the simulation avoids maths functions that can differ between devices', () => {
  srcFiles.filter(f => f.startsWith('src/sim/')).forEach(f => {
    const code = fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.doesNotMatch(code, /Math\.(sin|cos|tan|atan2?|hypot|pow|exp|log|random)\b/, f);
    assert.doesNotMatch(code, /Date\.now|performance\.now/, f);
  });
});

test('every file in the Node entry point exists and covers all of src/sim', () => {
  const node = fs.readFileSync(path.join(root, 'src/sim/node.js'), 'utf8');
  const entries = [...node.matchAll(/'((?:sim\/|core\/|levels\/)?[\w/]+\.js)'/g)].map(m => 'src/' + m[1]);
  entries.forEach(f => assert.ok(fs.existsSync(path.join(root, f)), f));
  srcFiles.filter(f => f.startsWith('src/sim/')).forEach(f => assert.ok(entries.includes(f), `${f} missing from node.js`));
});

test('every image a theme points to exists', () => {
  const GB = require('../src/sim/node.js');
  require('../src/themes/default.js');
  Object.values(GB.themes.default.images).filter(Boolean).forEach(p => assert.ok(fs.existsSync(path.join(root, p)), p));
});
