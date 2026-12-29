'use strict';
/**
 * THE BLINKO RULES SHEET: every game rule a player can ask about, written out in plain sentences from the game's own config (src/config.js)
 * One place for the rules (Madden, Dec 29: Ask Giddy got "30 to win" wrong and held to it; "more
 * extensive knowledge based on games mechanics needs to be available to her for absolute precise correct answers").
 *
 * Who reads it:
 *   - tools/giddy-facts.js puts it in giddy-facts.json as `rules` (Ask Giddy's game facts; giddy-key-swaps blinkoFacts.js sends every line).
 *   - tools/guides.js fills the quick start card and the five-minute guide (guides/) from the same numbers.
 * So a change in config.js changes the facts, Ask Giddy and the guides together at the next build (tests/giddyFacts.test.js and
 * tests/guides.test.js fail until `node tools/giddy-facts.js` and `node tools/guides.js` are run).
 *
 * Only what the game's code decides is here. What the points engine decides (daily limits, unlock costs, levels) is in giddy-key-swaps
 * knowledge/topics/3-blinko.md, from points-engine settings.json. Same rule as the facts file: no prices, token names or money talk
 * (tests/giddyFacts.test.js checks), so coins are "gold coin" and "silver coin".
 *
 *   rulesFrom(GB) -> { sections: [{ id, title, lines: [...] }], numbers: { ... } }
 *     sections: the sheet, in the order a new player needs it
 *     numbers:  the key values by name, for the guides (so a guide never types a number of its own)
 */

const pct = n => `${Math.round(n * 100)}%`;
const n0 = n => Number(n).toLocaleString('en-US');

function rulesFrom(GB) {
  const C = GB.CONFIG, R = C.rules, sc = C.scoring, st = C.streak, ch = C.chest, coin = C.coin, card = C.card, sheep = C.sheep;
  const gold = coin.kinds.find(k => k.rare), silver = coin.kinds.find(k => !k.rare);

  // What a crate gives: the outcome weights, with the sheep weight scaled by the difficulty (start of the round, one catch from winning)
  const crateOdds = mult => {
    const w = ch.outcomes.map(o => ({ id: o.id, w: o.weight * (o.id === 'sheep' ? mult : 1) }));
    const total = w.reduce((s, o) => s + o.w, 0);
    return Object.fromEntries(w.map(o => [o.id, o.w / total]));
  };
  const [sheepStart, sheepEnd] = C.difficulty.sheepWeight, [barStart, barEnd] = C.difficulty.barSpeed;
  const oddsStart = crateOdds(sheepStart), oddsEnd = crateOdds(sheepEnd);

  // Which card a card crate drops: by weight (the same table the points engine copies)
  const cardWeight = card.kinds.reduce((s, k) => s + k.weight, 0);
  const byRarity = {};
  card.kinds.forEach(k => { (byRarity[k.rarity] = byRarity[k.rarity] || []).push(k); });
  const rarityLine = ['common', 'uncommon', 'rare'].filter(r => byRarity[r]).map(r => {
    const ks = byRarity[r], each = ks[0].weight / cardWeight;
    return `${card.rarities[r].label} (${ks.map(k => k.name).join(', ')}): about ${pct(each)} each`;
  }).join('; ');

  const bahbreh = sheep.kinds.find(k => k.id === 'sheep'), armoured = sheep.kinds.find(k => k.pops), bahteh = sheep.kinds.find(k => k.category === 'hopper');
  const bahtehSwing = (bahteh && bahteh.swing) || R.bahbrehSwing;
  const tiers = st.tiers.map(t => `${t.x}x from the ${t.from}th`).join(', ');
  const best = card.kinds.reduce((m, k) => Math.max(m, k.points), 0);
  const emotes = card.emotes || {}, boosts = card.boosts || {}, plinko = C.plinkoBonus || {};

  const sections = [
    { id: 'goal', title: 'Winning and losing', lines: [
      `To win a round you catch ${R.ballsToWin} balls. It is a number of catches, not points: points are your score and never decide a win.`,
      `You lose the round when ${R.maxLost} balls have been popped. A popped ball is a lost life, so you start with ${R.maxLost} lives.`,
      `The two numbers can move during a round. The top of the screen shows Balls (caught / needed to win) and Lost (popped / allowed); the number after the slash turns green when a change helps you and red when it hurts.`,
      `A crate that gives balls or a card lowers the catches you need by ${R.chestSwing.toWin} and gives ${R.chestSwing.lives} extra life. A crate that gives coins lowers it by ${R.coinChestSwing.toWin} and gives ${R.coinChestSwing.lives} extra lives. A crate with a sheep inside gives no help.`,
      `The first time any ball touches a Bahbreh, you need ${R.bahbrehSwing.toWin} more catch and lose ${R.bahbrehSwing.lives} life. A Bahteh (the floating sheep) costs ${bahtehSwing.toWin} more catches and ${bahtehSwing.lives} lives. Each sheep charges only once; later touches just bounce.`,
      `These changes never end a round by themselves: you always need at least ${R.minToWin} more catch, and you always keep at least one life.`,
      `The timer at the top counts up; there is no clock that ends a round. It ends only with a win or a loss.`,
    ] },
    { id: 'play', title: 'How a round plays', lines: [
      'Tap the sky at the top of the screen to drop a ball where you tap. You can drop as many as you like.',
      `The character at the bottom slides left and right on their own. You never move them: you choose where and when to drop.`,
      'Every character plays by the same rules. Giddy catches bouncy balls, Buster catches gloves and Rex catches bulbs, and each counts as a ball.',
      'Spinning bars and shelves bounce balls around. The bars spin faster as you get closer to winning ' + `(up to ${barEnd / barStart}x as fast).`,
      'A ball that reaches the ground is not lost. It rests there until the character slides past and picks it up, and it still counts as a catch.',
      'Only two things pop a ball: the moving spikes, and the Armoured Bahbreh.',
      `The Armoured Bahbreh pops a ball that touches it, except about ${pct(sheep.saveChance)} of the time, when it bounces the ball high instead.`,
      'A Bahbreh or a Bahteh never pops a ball. It bounces balls away and makes the round harder (see Winning and losing).',
      `The spikes slide from side to side and start each round at a different spot. How tall the tap area is can be changed in Settings (Auto, Small, Med, Large).`,
    ] },
    { id: 'crates', title: 'Crates and sheep', lines: [
      `A ball that hits a crate opens it. A crate gives one of four things: ${ch.ballCount} balls, ${ch.coinCount} coins, a card, or a sheep.`,
      `At the start of a round a crate gives balls about ${pct(oddsStart.balls)} of the time, coins ${pct(oddsStart.coins)}, a sheep ${pct(oddsStart.sheep)} and a card ${pct(oddsStart.card)}.`,
      `Sheep get more likely as you get closer to winning: one catch from the win, a crate gives a sheep about ${pct(oddsEnd.sheep)} of the time and a card about ${pct(oddsEnd.card)}.`,
      `Balls from a crate count toward the win like any other ball.`,
      `An opened crate comes back after ${ch.respawnSeconds} seconds.`,
      `At most ${sheep.max} sheep are out at once, and each one leaves after ${sheep.lifeSeconds} seconds.`,
      'Tap a sheep to hear it baa.',
    ] },
    { id: 'points', title: 'Points', lines: [
      `Each ball caught is worth ${sc.ballPoints} points.`,
      `Streaks: catch balls no more than ${st.gapSeconds} second apart. From the ${st.min}th catch in a row each ball pays more: ${tiers}. Streaks multiply balls only, not coins or cards.`,
      `Coins: a ${silver.name.toLowerCase()} is worth ${n0(silver.points)} points and a ${gold.name.toLowerCase()} ${n0(gold.points)} points. Each coin from a crate is a ${gold.name.toLowerCase()} about ${pct(coin.mix.goldBase)} of the time (between ${pct(coin.mix.goldMin)} and ${pct(coin.mix.goldMax)}: more often when the round is going badly, less when it is going well).`,
      `A card caught in a round is worth its Power plus its Defense, from ${n0(card.kinds.reduce((m, k) => Math.min(m, k.points), Infinity))} to ${n0(best)} points.`,
      `Time bonus, on a win only: ${sc.timeBonus.pointsPerSecond} points for every second under ${sc.timeBonus.parSeconds} seconds. A win in 45 seconds adds ${Math.floor((sc.timeBonus.parSeconds - 45) * sc.timeBonus.pointsPerSecond)} points; a win after ${sc.timeBonus.parSeconds} seconds adds none.`,
      'Your score for a round is balls plus coins plus cards plus the time bonus.',
      'A lost round keeps the points it earned. Only the time bonus needs a win.',
    ] },
    { id: 'cards', title: 'Cards', lines: [
      `There are ${card.kinds.length} cards that drop in rounds: ${card.collections.map(c => `${c.name} (${card.kinds.filter(k => k.collection === c.id).map(k => k.name).join(', ')})`).join(' and ')}.`,
      `When a crate gives a card, which one is drawn by rarity: ${rarityLine}.`,
      'Common cards flip over the moment they are caught. Uncommon and Rare cards stay face down until the reveal at the end of the round.',
      'Your cards are in CARDS on the home screen. Tap a card to look closer: swipe to turn it over, spread two fingers for full screen.',
      ...(emotes.enabled ? [`Series 1 Bouncy emote cards: ${emotes.total} different cards, numbered #0001 to #${String(emotes.total).padStart(4, '0')}, First Edition. They are coming soon: they show in CARDS as a preview and do not drop in rounds yet.`,
        'An emote card shows its card number (which card in the set) on the front. When copies are given out, each copy also has its own copy number, under the peel strip, never on the face.'] : []),
      ...(boosts.enabled ? [`Boost cards (${boosts.kinds.map(k => k.name).join(', ')}) are coming soon. For now they are pictures only: they have no effect in a round and do not drop.`] : []),
      ...(card.walletCollection ? [`The ${card.walletCollection.name} (like ${(card.walletKinds || []).map(k => k.name).join(', ')}) are the rarest cards, made in tiny numbers. They are never in the usual crate draws and cannot be unlocked with points.`] : []),
    ] },
    ...(plinko.enabled ? [{ id: 'plinko', title: 'Plinko bonus', lines: [
      `After a finished round there is a 1 in ${plinko.oneIn} chance of a Plinko bonus round. It plays in the browser${plinko.app ? ' and in the store apps' : ' (not in the store apps yet)'}.`,
      'In the bonus round you drop balls down a Plinko board and see what they land on. Those prizes are only shown: they do not count.',
      'Testers (players the team switches on) get Plinko after every counted round instead, and their prizes do count.',
    ] }] : []),
    { id: 'saving', title: 'Saving your scores', lines: [
      'Without an account, your scores and cards stay on that phone only ("This device only" under the scores).',
      'With an account (tap your picture at the top left), points and cards follow you to any device. Only rounds the points server has checked count.',
      'Rounds played offline are sent when you are back online, and their points show once the server checks them.',
      `A round counts only if it ends within ${C.replay.maxSeconds / 60} minutes.`,
    ] },
  ];

  return {
    sections,
    numbers: {
      ballsToWin: R.ballsToWin, lives: R.maxLost, ballPoints: sc.ballPoints, streakGap: st.gapSeconds, streakFrom: st.min, streakTop: st.tiers[st.tiers.length - 1].x,
      silver: silver.points, gold: gold.points, cardTop: best, par: sc.timeBonus.parSeconds, perSecond: sc.timeBonus.pointsPerSecond,
      crateBalls: ch.ballCount, crateCoins: ch.coinCount, crateBack: ch.respawnSeconds, plinkoOneIn: plinko.enabled ? plinko.oneIn : null,
      emoteTotal: emotes.enabled ? emotes.total : null, cardsInRounds: card.kinds.length,
    },
  };
}

module.exports = { rulesFrom };
