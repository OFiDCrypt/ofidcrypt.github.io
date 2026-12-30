#!/usr/bin/env node
'use strict';
/**
 * Ask Giddy's facts about this game: writes giddy-facts.json (served at https://blinko.giddys.ca/giddy-facts.json) from the game's own files, so
 * the chat server (team 2's giddy-key-swaps, place "blinko") answers from what the game really has. A removable build step: run it with each
 * build (node tools/giddy-facts.js); tests/giddyFacts.test.js fails when the file in the folder is older than the game it describes.
 * Delete this file, giddy-facts.json and that test and nothing else changes.
 *
 * Plain facts only: the characters you can play (and which start locked), the cards and how rare they are, the Originals, how a round and its
 * points work, the full rules sheet (tools/blinko-rules.js: every rule, in sentences, with its numbers), the theme store, the Pulse box on
 * the account screen, settings and the Help guide's text. No prices, no token names and no money
 * advice. The file's sections, in order: about, game, home, version, build, characters, round, points, cards, originals, looks, pulse, settings,
 * help, rules. The chat server reads it (giddy-key-swaps blinkoFacts.js) and turns each section into a few plain lines for Ask Giddy.
 *
 *   node tools/giddy-facts.js            write giddy-facts.json
 *   node tools/giddy-facts.js --check    exit 1 if giddy-facts.json is not what the game says now
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { rulesFrom } = require('./blinko-rules.js');   // the full rules sheet, from the same config (Dec 29)

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'giddy-facts.json');

/** The game's own files, run in a small sandbox (no Phaser, no page): its config, its characters and the Help guide's pages. */
function loadGame() {
  const GB = { clamp: (v, a, b) => Math.min(b, Math.max(a, v)), texKey: (theme, slot) => slot, OverlayScreen: class {} };
  const box = { GBlinko: GB, console };
  box.globalThis = box;
  vm.createContext(box);
  const run = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), box, { filename: f });
  run('src/config.js');
  const main = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  const playable = JSON.parse((main.match(/themes:\s*(\[[^\]]*\])/) || [, '[]'])[1].replace(/'/g, '"'));
  playable.forEach(id => run(`src/themes/${id}.js`));
  run('src/view/helpScreen.js');
  return { GB, playable };
}

/** The facts, in a stable order, so the file only changes when the game does. */
function build() {
  const { GB, playable } = loadGame();
  const cfg = GB.CONFIG;
  const locked = ((cfg.access || {}).lockedCharacters) || [];   // characters that start locked (unlocked with points or by a partner app)
  const characters = playable.map(id => {
    const t = GB.themes[id];
    return { id, name: t.character.name, goal: t.character.blurb, drops: t.ballPlural ? t.ballPlural.toLowerCase() : `${t.ballName || 'ball'}s`, startsLocked: locked.includes(id) };
  });
  const collections = Object.fromEntries(cfg.card.collections.map(c => [c.id, c.name]));
  const cards = cfg.card.kinds.map(k => ({ id: k.id, name: k.name, collection: collections[k.collection] || k.collection, rarity: k.rarity, power: k.power, defense: k.defense, points: k.points }));
  // the theme store (view/themeStoreScreen.js): a first screen, then two sections. App look: Blinko's own look is the default and open to everyone;
  // Trip Sheet's look comes free with a linked Trip Sheet account (or is unlocked with points). Card backs: Blinko Original is open to everyone,
  // every other card back is locked until the player's account unlocks it
  const looks = (cfg.themeStore.collections || []).map((c, ci) => {
    const menu = c.kind === 'menu', open = c.items.filter((it, i) => (menu ? !it.linkedFree : ci === 0 && i === 0)), linked = c.items.filter(it => it.linkedFree);
    return { section: menu ? 'App look' : 'Card backs', ...(c.tab ? { tab: c.tab.join(' ') } : {}), kind: menu ? 'app look' : 'card back', ...(menu ? {} : { from: c.note }),
      open: open.map(it => it.name), ...(linked.length ? { freeWithTripSheet: linked.map(it => it.name) } : {}),
      comingSoon: c.items.filter(it => !open.includes(it) && !linked.includes(it)).map(it => it.name) };
  });
  // The Originals (config card.walletCollection / walletKinds): only their names and what makes them special; the wallet side stays out
  const wc = cfg.card.walletCollection, walletKinds = cfg.card.walletKinds || [];
  const originals = wc ? {
    name: wc.name,
    cards: walletKinds.map(k => k.name),
    what: 'The rarest cards, made in tiny numbers: a gold frame, a gold back with the ORIGINALS mark, and a strip to peel away that shows who holds the card and its number, like #1 of 1.',
    how: 'Never in the usual chest draws and never sold for points. More are on the way.',
  } : null;
  const sc = cfg.scoring, rules = cfg.rules, tiers = cfg.streak.tiers;
  const HelpScreen = GB.HelpScreen;
  const help = HelpScreen ? HelpScreen.prototype.pages.call({}, GB.themes[playable[0]]).map(p => ({
    title: p.title, rows: p.rows.map(r => ({ lead: r.lead, text: r.body })), ...(p.foot ? { foot: p.foot } : {}),
  })) : [];
  return {
    about: "Facts about Giddy's Blinko, written from the game's own files at each build. Plain game facts only: no prices, tokens or money advice.",
    game: "Giddy's Blinko",
    home: 'https://blinko.giddys.ca/',
    version: GB.VERSION,
    build: GB.BUILD,
    characters: {
      playable: characters,
      choose: 'Swipe on the home screen to choose a character. Each has its own world and its own thing to drop.',
      unlock: 'Characters that start locked unlock with Giddy\'s points.',
    },
    round: {
      win: `Catch ${rules.ballsToWin} balls to win (catches, not points).`, lose: `Lose ${rules.maxLost} and the round is over.`,
      tap: 'Tap the sky at the top of the screen to drop one; the character slides along the ground to catch it.',
    },
    points: {
      perCatch: sc.ballPoints,
      timeBonus: `On a win, ${sc.timeBonus.pointsPerSecond} points for each second under ${sc.timeBonus.parSeconds} seconds.`,
      streak: { gapSeconds: cfg.streak.gapSeconds, multipliers: tiers.map(t => ({ fromCatch: t.from, times: t.x })) },
      coins: cfg.coin.kinds.map(k => ({ name: k.name, points: k.points, rare: !!k.rare })),
      cards: 'A card is worth its Power plus its Defense.',
      counted: "Only rounds the points engine has checked count toward an account. Without an account, scores stay on that phone (\"This phone only\").",
    },
    cards: { total: cards.length, list: cards, how: 'Cards come out of crates during a round. They are kept in CARDS on the home screen. Common cards flip over at the catch; Uncommon and Rare wait for the reveal at the end.' },
    ...(originals ? { originals } : {}),
    looks: { where: 'The easel button on the home screen.', tabs: looks },
    // The Pulse box on the account screen (view/accountScreen.js pulseRows; tests/giddyFacts.test.js checks these names are still there)
    pulse: {
      where: 'The Pulse box on the account screen (tap your picture at the top left).',
      rows: [
        { name: 'Signal', means: "the phone's internet connection (Online or Offline)" },
        { name: 'Giddy HQ', means: 'where the game itself is served from' },
        { name: 'Point Vault', means: 'the points server that checks rounds and keeps accounts' },
        { name: 'Solana Link', means: 'the link the game uses for the Originals' },
      ],
      states: 'Each shows Ready, Can\'t reach, Checking... or Not checked yet.',
    },
    settings: ['Appearance: Dark, Light or Auto', 'Lite mode: switches off heavier effects on phones that struggle', 'Motion effects can be turned off'],
    help,
    // The rules sheet last, so the sections above keep their order for older readers. Ask Giddy answers rule questions from these lines.
    rules: rulesFrom(GB).sections.map(({ title, lines }) => ({ title, lines })),
  };
}

function text() { return JSON.stringify(build(), null, 2) + '\n'; }

if (require.main === module) {
  const want = text();
  if (process.argv.includes('--check')) {
    const have = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (have !== want) { console.error('giddy-facts.json is out of date: run node tools/giddy-facts.js'); process.exit(1); }
    console.log('giddy-facts.json is up to date');
  } else {
    fs.writeFileSync(OUT, want);
    console.log('wrote giddy-facts.json');
  }
}

module.exports = { build, text, OUT, loadGame };
