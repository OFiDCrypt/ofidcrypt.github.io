#!/usr/bin/env node
'use strict';
/**
 * BLINKO'S PLAYER GUIDES, in Trip Sheet's format (Madden, Dec 29: "a user guide ... 1 page quick start and 5 minute guide same as trip sheet"):
 *   guides/Blinko-One-Minute-Card.html        one page, six tiles: every round, in order (Trip Sheet's "One-Minute Card")
 *   guides/Blinko-Five-Minute-Quick-Start.html two pages: first time, every round, points and cards, good habits (Trip Sheet's "Five-Minute Quick Start")
 * Each page has a light and a dark look (?mode=dark, or the phone's own setting); tools/guides-pdf.py prints both looks to PDF, like Trip Sheet's.
 *
 * Every number on the pages comes from the game's config through tools/blinko-rules.js (the same rules sheet Ask Giddy answers from), so a
 * guide can't say one thing while the game or Giddy says another. Nothing here types a rule number of its own. Prices, unlock costs and daily
 * limits are the points engine's: the guides send players to the game, where those show (the price pill under a locked character, the theme store).
 *
 *   node tools/guides.js           write both pages
 *   node tools/guides.js --check   exit 1 if a page is not what the game says now (tests/guides.test.js runs the same check)
 */
const fs = require('fs');
const path = require('path');
const { loadGame } = require('./giddy-facts.js');
const { rulesFrom } = require('./blinko-rules.js');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'guides');
const FILES = { card: 'Blinko-One-Minute-Card.html', five: 'Blinko-Five-Minute-Quick-Start.html' };

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** **bold** in our own copy becomes <b>; everything else is escaped. */
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const n0 = n => Number(n).toLocaleString('en-US');

/** The look shared by both pages: Trip Sheet's layout (title, rule under it, numbered steps, tiles) in Blinko's purple and gold. */
const STYLE = `
:root { --bg: #fdfbff; --ink: #1d1530; --soft: #5a4f73; --rule: #7b5bd6; --tile: #f1ebff; --tile-edge: #7b5bd6; --accent: #ffd34d; }
@media (prefers-color-scheme: dark) { :root:not(.light) { --bg: #160e28; --ink: #f4efff; --soft: #b9aed6; --rule: #9b7cf0; --tile: #241843; --tile-edge: #9b7cf0; } }
:root.dark { --bg: #160e28; --ink: #f4efff; --soft: #b9aed6; --rule: #9b7cf0; --tile: #241843; --tile-edge: #9b7cf0; }
@page { size: letter; margin: 0.55in 0.6in; }
* { box-sizing: border-box; }
html { background: var(--bg); }
body { margin: 0 auto; max-width: 7.3in; padding: 0; color: var(--ink); background: var(--bg);
  font: 10.5pt/1.45 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 20pt; margin: 0; }
.head { display: flex; align-items: center; gap: 10pt; padding-bottom: 6pt; margin-bottom: 6pt; border-bottom: 3pt solid var(--rule); }
.head img { width: 0.62in; height: 0.62in; flex: none; }
h2 { font-size: 13pt; margin: 16pt 0 6pt; padding-bottom: 4pt; border-bottom: 1.5pt solid var(--rule); }
.sub { color: var(--soft); margin: 0 0 10pt; }
ol { margin: 0; padding-left: 18pt; } li { margin: 0 0 5pt; }
ul.habits { margin: 0; padding-left: 16pt; } ul.habits li { margin-bottom: 5pt; }
.tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 9pt; margin: 10pt 0; }
.tile { background: var(--tile); border-top: 3pt solid var(--tile-edge); border-radius: 6pt; padding: 7pt 9pt 9pt; break-inside: avoid; }
.tile h3 { margin: 0 0 3pt; font-size: 11pt; } .tile p { margin: 0; }
.big { color: var(--rule); font-weight: 800; }
.shots { display: flex; justify-content: center; gap: 14pt; margin: 10pt 0 4pt; break-inside: avoid; }
.shots figure { margin: 0; text-align: center; color: var(--soft); font-size: 8.5pt; }
.shots img { width: 1.55in; border-radius: 8pt; border: 1pt solid var(--tile-edge); display: block; margin-bottom: 3pt; }
.foot { display: flex; align-items: center; gap: 6pt; margin-top: 10pt; padding-top: 6pt; border-top: 0.75pt solid var(--soft); color: var(--soft); font-size: 8.5pt; }
.foot img { width: 0.24in; height: 0.24in; flex: none; }
.keys { font-size: 9.5pt; margin-top: 6pt; }
.page-break { break-before: page; }
`;

/** ?mode=dark or ?mode=light picks a look (the PDF step uses it); otherwise the phone's own setting decides. */
const MODE_SCRIPT = `<script>(function(){var m=new URLSearchParams(location.search).get('mode');if(m==='dark'||m==='light')document.documentElement.classList.add(m);})();</script>`;

function page(title, body) {
  return `<!DOCTYPE html>
<!-- Made by tools/guides.js from the game's own rules (tools/blinko-rules.js). Do not edit by hand: change the game or the script, then run
     node tools/guides.js. -->
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><style>${STYLE}</style>${MODE_SCRIPT}</head>
<body>
${body}
</body></html>
`;
}

/** Everything the pages say, with every number from the game. */
function content(GB) {
  const N = rulesFrom(GB).numbers, C = GB.CONFIG, R = C.rules;
  const stamp = `Giddy's Blinko v${GB.VERSION} \u00b7 build ${GB.BUILD}`;
  const tiers = C.streak.tiers;
  const swing = R.chestSwing, coinSwing = R.coinChestSwing, sheepSwing = R.bahbrehSwing;
  const plinko = N.plinkoOneIn ? `A finished round sometimes (1 in ${N.plinkoOneIn}) ends with a Plinko bonus round in the browser, just for fun: its prizes don't count.` : '';
  return {
    stamp, ballsToWin: N.ballsToWin, lives: N.lives,
    tiles: [
      ['1 Pick', `Swipe on the home screen (or press \u2190 \u2192 on a computer) to choose a character, then tap START.`],
      ['2 Drop', `Tap the sky at the top to drop a ball. Your character slides along the ground by themselves.`],
      [`3 Catch ${N.ballsToWin}`, `Catch **${N.ballsToWin} balls** to win. It's catches, not points. Balls on the ground still count.`],
      ['4 Watch out', `Spikes and the Armoured Bahbreh pop balls. **${N.lives} popped** and the round is over.`],
      ['5 Crates', `Hit crates for balls, coins and cards. A good one means ${swing.toWin} fewer to win and ${swing.lives} more life. A sheep makes it harder.`],
      ['\u2713 Streaks', `Catch balls ${N.streakGap} second apart or less: ${tiers[0].x}x points from ${N.streakFrom} in a row, up to ${N.streakTop}x. Win under ${N.par} seconds for a time bonus.`],
    ],
    keys: `**Home screen:** your picture (Account) \u00b7 ? Help \u00b7 gear Settings \u00b7 easel Theme store \u00b7 trophy Leaderboard \u00b7 CARDS. **Ask Giddy:** ? \u203a CHAT. **Save your progress:** your picture \u203a sign in with email \u203a 6-digit code.`,
    first: [
      `**Open the game.** Play in the browser at blinko.giddys.ca. On Android, the app is in early access testing on Google Play. On iPhone or iPad, open it in Safari, tap Share, then **Add to Home Screen** so it opens like an app.`,
      `**Choose a character.** Swipe on the home screen (\u2190 \u2192 on a computer). Giddy is open to everyone. Buster and Rex start locked: what they cost in points shows under their name. Every character plays by the same rules.`,
      `**Save your progress (optional).** Tap your picture at the top left and sign in with your email: the game sends a 6-digit code. Kids, ask a parent. Without an account, your scores and cards stay on this device only.`,
    ],
    round: [
      `**Tap START.** The top of the screen shows **Balls 0/${N.ballsToWin}** (caught / needed to win), **Lost 0/${N.lives}** (popped / allowed), the timer and your points.`,
      `**Tap the sky to drop a ball.** Your character slides left and right on their own: you choose where and when to drop. Spinning bars and shelves bounce balls around.`,
      `**Don't worry about the ground.** A ball that lands on the ground waits there until your character slides past and picks it up. It still counts as a catch.`,
      `**Watch for poppers.** Only the moving spikes and the Armoured Bahbreh pop balls. Each popped ball is a life gone; at **${N.lives} popped** the round is over.`,
      `**Hit the crates.** A crate gives ${N.crateBalls} balls, ${N.crateCoins} coins, a card or a sheep. Balls or a card: ${swing.toWin} fewer to win and ${swing.lives} more life. Coins: ${coinSwing.toWin} fewer and ${coinSwing.lives} more lives. The first touch on a Bahbreh: ${sheepSwing.toWin} more to win and ${sheepSwing.lives} life fewer. Crates come back after ${N.crateBack} seconds.`,
      `**Catch ${N.ballsToWin} to win.** The results show your balls, coins, streak, cards and total, then any face-down cards turn over. ${plinko}`.trim(),
    ],
    points: [
      `**Points.** Each ball ${N.ballPoints}, silver coin ${n0(N.silver)}, gold coin ${n0(N.gold)}, a card up to ${n0(N.cardTop)}. A win adds ${N.perSecond} points for every second under ${N.par} seconds. A lost round keeps the points it earned.`,
      `**Streaks.** Catch balls ${N.streakGap} second apart or less. Each ball pays ${tiers.map((t, i) => `${t.x}x from the ${t.from}th${i ? '' : ' in a row'}`).join(', ').replace(/, ([^,]*)$/, ' and $1')}. Streaks count balls only.`,
      `**Cards.** ${N.cardsInRounds} cards drop from crates in rounds. Common cards flip over when caught; Uncommon and Rare stay face down until the end. Find them all in **CARDS**.${N.emoteTotal ? ` Series 1 Bouncy emote cards (${N.emoteTotal} of them) and boost cards are coming soon.` : ''}`,
      `**Points open things.** Unlock Buster and Rex, card backs and app looks in the theme store (the easel), and climb the leaderboard (the trophy). Your level grows with all the points you have ever earned.`,
    ],
    habits: [
      `**It's ${N.ballsToWin} catches, not ${N.ballsToWin} points.** Points are your score; only catches win the round.`,
      `**Go for crates early.** Each good crate lowers the target and adds a life.`,
      `**Drop away from sheep.** A Bahbreh makes the round longer, and an Armoured Bahbreh pops balls.`,
      `**Stuck?** Tap ? for Help, or tap CHAT there to Ask Giddy.`,
    ],
  };
}

/** The page header: the Blinko emblem (Madden's latest logo, Dec 29) beside the title, over the purple rule, like Trip Sheet's title rule. */
const head = title => `<div class="head"><img src="img/blinko-logo.webp" alt="Giddy's Blinko"><h1>${esc(title)}</h1></div>`;
/** The footer line: the Giddy's shop mark, then the version stamp and a note. */
const foot = (stamp, note) => `<p class="foot"><img src="img/giddys-logo.webp" alt="Giddy's">${esc(stamp)} \u00b7 ${esc(note)}</p>`;

function cardPage(GB) {
  const c = content(GB);
  return page("Giddy's Blinko: One-Minute Card", `${head("Giddy's Blinko: One-Minute Card")}
<p class="sub">Every round, in order.</p>
<div class="tiles">
${c.tiles.map(([h, p]) => `  <div class="tile"><h3>${md(h)}</h3><p>${md(p)}</p></div>`).join('\n')}
</div>
<p class="keys">${md(c.keys)}</p>
${foot(c.stamp, 'Keep it handy')}`);
}

function fivePage(GB) {
  const c = content(GB), list = a => `<ol>\n${a.map(s => `  <li>${md(s)}</li>`).join('\n')}\n</ol>`;
  return page("Giddy's Blinko: Five-Minute Quick Start", `${head("Giddy's Blinko: Five-Minute Quick Start")}
<p class="sub">${esc(c.stamp)} \u00b7 read it once, then keep the one-minute card.</p>
<h2>1. First time only (about 1 minute)</h2>
${list(c.first)}
<h2>2. Every round (about 2 minutes)</h2>
${list(c.round)}
<div class="shots page-break">
  <figure><img src="img/home.jpg" alt="The home screen with Giddy and the START button">The home screen</figure>
  <figure><img src="img/round.jpg" alt="A round starting: Balls 0/${c.ballsToWin} and Lost 0/${c.lives} at the top">A round: Balls and Lost at the top</figure>
</div>
<h2>3. Points, streaks and cards (about 2 minutes)</h2>
${list(c.points)}
<h2>Good habits</h2>
<ul class="habits">
${c.habits.map(s => `  <li>${md(s)}</li>`).join('\n')}
</ul>
${foot(c.stamp, 'Every number here comes from the game itself.')}`);
}

function pages() {
  const { GB } = loadGame();
  return { [FILES.card]: cardPage(GB), [FILES.five]: fivePage(GB) };
}

if (require.main === module) {
  const want = pages();
  if (process.argv.includes('--check')) {
    const stale = Object.entries(want).filter(([f, html]) => !fs.existsSync(path.join(DIR, f)) || fs.readFileSync(path.join(DIR, f), 'utf8') !== html);
    if (stale.length) { console.error(`out of date: ${stale.map(([f]) => f).join(', ')}: run node tools/guides.js`); process.exit(1); }
    console.log('guides are up to date');
  } else {
    fs.mkdirSync(DIR, { recursive: true });
    for (const [f, html] of Object.entries(want)) fs.writeFileSync(path.join(DIR, f), html);
    console.log(`wrote ${Object.keys(want).join(', ')}`);
  }
}

module.exports = { pages, content, DIR, FILES };
