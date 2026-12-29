'use strict';
/**
 * An Original dropped in play (Madden, Dec 25): the engine's ticket says a round drops Golden Giddy; it falls out of a chest like a card,
 * she catches it like a rare card, and the engine hears whether it was caught. The simulation itself never changes.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const GB = require('../src/sim/node.js');
global.GBlinko = GB;
require(path.join(__dirname, '..', 'src', 'view', 'originalDrop.js'));

function fakeScene(heroX = 180) {
  const seen = [];
  const scene = {
    theme: { id: 't' }, textures: { exists: () => false }, load: null,
    world: { tick: 5, hero: { x: heroX, y: GB.CONFIG.height - GB.CONFIG.layout.groundHeight - 30, catchesCoin(c) { return c.y > this.y - 40 && Math.abs(c.x - this.x) < 30; } } },
    worldView: { onEvent: e => seen.push(e) },
    bridge: { getCards: () => ({}), emit: (type, tick, data) => seen.push({ type, data }) },
  };
  return { scene, seen };
}

test('no Original on the ticket: nothing drops and nothing is reported', () => {
  const { scene } = fakeScene();
  const d = new GB.OriginalDrop(scene);
  d.arm(null);
  for (let i = 0; i < 2000; i++) d.step(GB.CONFIG.step);
  assert.equal(d.armed, false);
  assert.equal(d.report(), null);
  assert.deepEqual(d.caughtIds(), []);
});

test('the ticket\'s Original drops out of a chest that opens, she catches it like a rare card, and the engine hears it was caught', () => {
  const { scene, seen } = fakeScene(180);
  const rnd = Math.random; Math.random = () => 0.5;   // straight up out of the chest, onto her
  const d = new GB.OriginalDrop(scene);
  d.arm({ card: 'golden-giddy' });
  assert.equal(d.armed, true);
  assert.deepEqual(d.report(), { card: 'golden-giddy', caught: false });
  d.onEvent({ type: 'chest_revealed', entity: { x: 180, y: 300 } });
  assert.equal(d.dropped, false, 'not in the first seconds');
  for (let i = 0; i < Math.round(5 / GB.CONFIG.step); i++) d.step(GB.CONFIG.step);
  d.onEvent({ type: 'chest_revealed', entity: { x: 180, y: 300 } });
  assert.equal(d.dropped, true, 'the next chest lets it out');
  for (let i = 0; i < Math.round(4 / GB.CONFIG.step) && !d.caught; i++) d.step(GB.CONFIG.step);
  assert.equal(d.caught, true);
  const caught = seen.find(e => e.type === 'card_collected');
  assert.equal(caught.data.card, 'golden-giddy');
  assert.equal(caught.entity.kind.rarity, 'legendary', 'caught the way a card of its rarity is (Golden Giddy is Legendary, Madden Dec 29)');
  assert.deepEqual(d.caughtIds(), ['golden-giddy'], 'on the end screens with the round\'s cards');
  assert.deepEqual(d.report(), { card: 'golden-giddy', caught: true });
  Math.random = rnd;
});

test('with no chest in time it falls from above; left on the ground it is not caught', () => {
  const { scene } = fakeScene(20);
  const d = new GB.OriginalDrop(scene);
  d.arm({ card: 'golden-giddy' });
  for (let i = 0; i < Math.round(30 / GB.CONFIG.step); i++) d.step(GB.CONFIG.step);
  assert.equal(d.dropped, true);
  assert.deepEqual(d.report(), { card: 'golden-giddy', caught: d.caught });
});

test('an unknown card on a ticket drops nothing, and the test switch never works on the live hosts', () => {
  const { scene } = fakeScene();
  const d = new GB.OriginalDrop(scene);
  d.arm({ card: 'not-a-card' });
  assert.equal(d.armed, false);
  try {
    for (const hostname of ['blinko.giddys.ca', 'www.ofidcrypt.com', 'giddys.ca', 'pages.dev.evil.com', 'localhost']) { global.location = { hostname, search: '?original=1' }; assert.equal(GB.testOriginalOn(), false, hostname); }
    global.location = { hostname: 'golden-giddy-card.giddys-ofidcrypt.pages.dev', search: '?original=1' };
    assert.equal(GB.testOriginalOn(), true, 'a preview build');
  } finally { delete global.location; }
});
