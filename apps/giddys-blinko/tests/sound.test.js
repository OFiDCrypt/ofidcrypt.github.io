const test = require('node:test');
const assert = require('node:assert/strict');
const GB = require('../src/sim/node.js');
require('../src/view/sound.js');

/** A stand-in for the browser's audio: counts what is played and lets a test move the clock. */
function fakeAudio() {
  const log = { oscillators: [], noises: 0, clock: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = () => ({ connect() {}, start() {}, stop() {} });
  class FakeContext {
    constructor() { this.state = 'running'; this.sampleRate = 8000; }
    get currentTime() { return log.clock; }
    createGain() { return Object.assign(node(), { gain: param() }); }
    createOscillator() { const o = Object.assign(node(), { frequency: param(), type: '' }); log.oscillators.push(o); return o; }
    createBiquadFilter() { return Object.assign(node(), { frequency: param(), Q: param() }); }
    createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; }
    createBufferSource() { log.noises++; return node(); }
    resume() {} close() { this.state = 'closed'; }
    get destination() { return {}; }
  }
  globalThis.AudioContext = FakeContext;
  return log;
}
const cleanup = () => { delete globalThis.AudioContext; };

test('coin notes climb in a quick run and roll over to the bottom after two octaves', () => {
  const run = Array.from({ length: 12 }, (_, i) => GB.Sound.comboSemitones(i));
  assert.deepEqual(run.slice(0, 5), [0, 2, 4, 7, 9]);
  assert.ok(run[5] > run[4] && run[9] === 21, 'rises through the second octave');
  assert.equal(run[10], 0, 'rolls over');
});

test('a coin goes "cha-ching": the first has the clack, quick ones after it are just bells', () => {
  const log = fakeAudio();
  try {
    const s = new GB.Sound(() => ({ soundEffects: true })); s.unlock();
    s.coin(false); assert.equal(log.noises, 1, 'cha');
    log.clock = 0.2; s.coin(false); log.clock = 0.4; s.coin(true);
    assert.equal(log.noises, 1, 'a quick run has one clack only');
    log.clock = 3; s.coin(true); assert.equal(log.noises, 2, 'a new run starts with a clack again');
  } finally { cleanup(); }
});

test('sounds play only when unlocked and turned on, and a pause starts the coin ladder again', () => {
  const log = fakeAudio();
  try {
    let settings = { soundEffects: true, sheepSounds: true, volume: 0.5 };
    const s = new GB.Sound(() => settings);
    s.ball(); s.coin(true);
    assert.equal(log.oscillators.length, 0, 'silent until the first touch');
    s.unlock();
    s.coin(false); assert.equal(s.coinRun, 0);
    log.clock = 0.3; s.coin(false); assert.equal(s.coinRun, 1);
    log.clock = 0.5; s.coin(true); assert.equal(s.coinRun, 2, 'gold and silver share one ladder');
    log.clock = 3; s.coin(false); assert.equal(s.coinRun, 0, 'a pause starts it again');
    assert.ok(log.oscillators.length >= 6);
    const before = log.oscillators.length;
    const puffs = log.noises; log.clock = 5; s.pop(); assert.equal(log.noises, puffs + 1, 'a pop has a puff of air');
    log.clock = 6; s.baa(); assert.ok(log.oscillators.length > before, 'a bleat plays');
    const n = log.oscillators.length;
    settings = { ...settings, sheepSounds: false }; log.clock = 9; s.baa();
    assert.equal(log.oscillators.length, n, 'sheep sounds can be switched off alone');
    settings = { ...settings, soundEffects: false }; log.clock = 12; s.ball(); s.coin(true); s.pop();
    assert.equal(log.oscillators.length, n, 'everything is silent when sound is off');
  } finally { cleanup(); }
});

test('a good chest and a bad guy chest each have their own sound, and both respect the sound switch', () => {
  const log = fakeAudio();
  try {
    let on = true;
    const s = new GB.Sound(() => ({ soundEffects: on, volume: 0.5 })); s.unlock();
    s.magic(); const magic = log.oscillators.length;
    log.clock = 4; s.doom(); const doom = log.oscillators.length - magic;
    assert.ok(magic >= 10 && doom >= 5 && log.noises >= 2, 'a harp sweep, and a low three-note doom with a crash');
    on = false; log.clock = 8; s.magic(); s.doom(); s.tap();
    assert.equal(log.oscillators.length, magic + doom, 'silent when off');
  } finally { cleanup(); }
});

test('a bleat is refused if another came too recently, and the sky tap is quiet', () => {
  const log = fakeAudio();
  try {
    const s = new GB.Sound(() => ({ soundEffects: true, sheepSounds: true })); s.unlock();
    assert.equal(s.baa(1, 0.45), true);
    log.clock = 0.2; assert.equal(s.baa(1, 0.45), false, 'too soon after the last one');
    log.clock = 0.6; assert.equal(s.baa(1, 5), false, 'an idle bleat waits longer');
    log.clock = 6; assert.equal(s.baa(1, 5), true);
    const n = log.oscillators.length; s.tap(); assert.equal(log.oscillators.length, n + 1, 'a tap is one short blip');
  } finally { cleanup(); }
});

test('menu sounds (click, swipe, flip) have their own switch; win and lose follow the main one', () => {
  const log = fakeAudio();
  try {
    let st = { soundEffects: true, menuSounds: true };
    const s = new GB.Sound(() => st); s.unlock();
    s.click(); s.swipe(); s.flip(); const menu = log.oscillators.length;
    assert.ok(menu >= 3 && log.noises >= 3);
    st = { soundEffects: true, menuSounds: false }; log.clock = 3;
    s.click(); s.swipe(); s.flip();
    assert.equal(log.oscillators.length, menu, 'menu sounds off');
    s.win(); s.lose(); assert.ok(log.oscillators.length > menu, 'results still sound');
    const before = log.oscillators.length; s.flip(true); assert.ok(log.oscillators.length > before, 'a card flipping during a round is a game sound: the menu switch does not silence it');
    const b2 = log.oscillators.length; s.slam(); assert.equal(log.oscillators.length, b2, 'the card slam in the collection is a menu sound');
    const n = log.oscillators.length; st = { soundEffects: false, menuSounds: true }; log.clock = 6;
    s.win(); s.lose(); s.click(); assert.equal(log.oscillators.length, n, 'main switch silences everything');
  } finally { cleanup(); }
});

test('with no Web Audio at all, every call quietly does nothing', () => {
  cleanup();
  const s = new GB.Sound(() => ({}));
  s.unlock(); s.coin(true); s.ball(); s.pop(); s.baa(); s.card(); s.magic(); s.doom(); s.tap(); s.click(); s.swipe(); s.flip(); s.win(); s.lose(); s.destroy();
});

test('the volume setting follows the settings object and stays between 0 and 1', () => {
  let v = 0.3;
  const s = new GB.Sound(() => ({ volume: v }));
  assert.equal(s.volume, 0.3); v = 9; assert.equal(s.volume, 1); v = -2; assert.equal(s.volume, 0);
  assert.equal(new GB.Sound(() => ({})).volume, 0.65);
});

test('ball notes climb with quick catches, roll over, and start low again after a pause', () => {
  const GB2 = globalThis.GBlinko, Sound = GB2.Sound;
  const freqs = [];
  const s = new Sound(() => ({}));
  let clock = 0;
  s.now = () => clock;
  s.tone = o => { if (o.type === 'sine' && o.to) freqs.push(o.freq); };   // the first chime of each catch
  for (let i = 0; i < 12; i++) { clock += 0.3; s.ball(); }
  assert.ok(freqs[1] > freqs[0] && freqs[4] > freqs[1], 'climbs');
  assert.ok(freqs[10] < freqs[9], 'rolls over to the bottom after two octaves, not ever higher');
  clock += Sound.BALL_GAP + 0.1; s.ball();
  assert.equal(freqs[freqs.length - 1], freqs[0], 'a pause starts again from the lowest note');
});

test('extra-life and lost-life sounds play, and stay silent when sound is off', () => {
  const Sound = globalThis.GBlinko.Sound;
  const on = new Sound(() => ({})), off = new Sound(() => ({ soundEffects: false }));
  let n = 0; [on, off].forEach(s => { s.now = () => (s === on ? 0 : null); s.tone = () => { n++; }; s.noise = () => { n++; }; });
  on.lifeUp(); const up = n; on.lifeLoss(); const down = n - up;
  assert.ok(up >= 6 && down >= 3);
  n = 0; off.lifeUp(); off.lifeLoss();
  assert.equal(n, 0);
});

test('the streak start is a whoosh with a crackle and a chime, and it grows with each new multiple', () => {
  const log = fakeAudio();
  try {
    const s = new GB.Sound(() => ({ soundEffects: true })); s.unlock();
    s.streakStart(0); const first = log.noises;
    assert.ok(first >= 18, 'a whoosh and a crackle of ticks');
    log.noises = 0; s.streakStart(3);
    assert.ok(log.noises > first, 'more crackle at 5x');
    const off = new GB.Sound(() => ({ soundEffects: false })); off.unlock(); log.noises = 0; off.streakStart(0);
    assert.equal(log.noises, 0, 'silent with sound effects off');
  } finally { cleanup(); }
});

test('the card fanfare is a wooden xylophone run that grows with rarity, and a new card is applauded', () => {
  const log = fakeAudio();
  try {
    const s = new GB.Sound(() => ({ soundEffects: true })); s.unlock();
    const run = (rarity, isNew) => { log.oscillators.length = 0; log.noises = 0; s.cardFlare(rarity, isNew); return { osc: log.oscillators.length, noises: log.noises, saws: log.oscillators.filter(o => o.type === 'sawtooth').length }; };
    const common = run('common'), uncommon = run('uncommon'), rare = run('rare');
    assert.equal(common.saws + uncommon.saws + rare.saws, 0, 'wooden bars, no brass');
    assert.ok(common.osc >= 9, 'common: three notes, three tones each');
    assert.ok(uncommon.osc >= 27 && uncommon.osc > common.osc, 'uncommon: nine notes');
    assert.ok(rare.osc >= 45 && rare.osc > uncommon.osc, 'rare: fifteen notes and a swell');
    assert.ok(run('uncommon', true).noises > uncommon.noises + 30, 'a new card is applauded (lots of clap pops)');
    assert.ok(run('rare', true).noises > run('common', true).noises, 'longer applause for a rarer card');
  } finally { cleanup(); }
});
