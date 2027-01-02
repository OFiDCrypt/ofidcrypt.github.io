/**
 * Game-wide constants. Rules, physics tuning and layout numbers live here so
 * nothing is hard-coded in the classes. Level layouts are in src/levels/,
 * art and colours are in src/themes/.
 *
 * Everything under src/sim/ reads this file and must stay free of Phaser so the
 * same code can run in Node on the server and replay a round.
 */
(function (GB) {
  'use strict';

  const width = 360;
  const height = 640;

  GB.VERSION = '1.1.0';   // 1.1.0: the hero cards drop from chests (a change to the round, so the points engine pins this version)
  GB.BUILD = 167;   // counts up by one with every push to GitHub (shown in the footer of every menu, under CLOSE)

  GB.CONFIG = {
    width,
    height,

    step: 1 / 120,           // fixed physics step in seconds
    maxFrameTime: 0.1,       // longest frame the loop will catch up on (tab switch, lag spike)
    replay: { maxDrops: 2000, maxSeconds: 600 },

    rules: {
      ballsToWin: 30, maxLost: 15,
      // Swings during a round: a chest hit helps (fewer balls to win, one more life), a Bahbreh (small sheep) hit hurts the same way.
      // It is charged once per sheep, at the first touch after a chest has released it (the ball that opened such a chest is bounced up off the lid). A sheep can never end the round by itself: lives never drop to the ones already used.
      chestSwing: { toWin: 1, lives: 1 }, coinChestSwing: { toWin: 2, lives: 2 }, bahbrehSwing: { toWin: 1, lives: 1 },
      minToWin: 1,
    },   // balls from the sky and from crates all count; placeholders, see difficulty

    // How much taller than the 360 x 640 playfield the picture may grow on a tall phone (game units, see src/core/view.js). More than this and the
    // sides of a very tall screen get thin bars instead, so nothing is ever stretched.
    view: { maxExtra: 260, sky: { autoExtra: 40, min: 101, grabX: 316, grabHalfW: 28, grabReach: 16, gripColor: 0x9b7cf0 } },   // sky: the tap area is its normal 160 plus at most `autoExtra` of a tall screen's extra height (so a full-screen phone is not mostly sky); the player can drag it as short as `min`

    layout: {
      skyHeight: height / 4,   // top quarter: the touch area that drops balls
      groundHeight: 40,
      dropMargin: 14,          // keeps a dropped ball inside the sky zone
    },

    input: { startGuardMs: 300, endGuardMs: 500 },
    storage: { bestTimeKey: 'bd_best', cardsKey: 'gb_cards', unseenKey: 'gb_cards_unseen', settingsKey: 'gb_settings', resultsKey: 'gb_results', recordKey: 'gb_record', charsKey: 'gb_chars', lifetimeKey: 'gb_lifetime' },

    physics: {
      gravity: 500,
      maxSpeed: 650,
      contactSpinBlend: 0.3,   // how quickly a ball picks up spin from a surface
    },

    // Values marked "per step" are applied once per fixed step (1/120 s).
    ball: {
      radius: 12,
      displaySize: 26,
      restingFriction: 0.9798,   // per step
      pairRestitution: 1.6,
      pairSpinBlend: 0.15,
      groundBounce: { minSpeed: 90, damping: 0.4, friction: 0.8, spinBlend: 0.5 },
    },

    bar: { length: 99, thickness: 13, halfReach: 43, restitution: 1.8 },

    // edgeAccel / centerAccel are in pixels per second squared.
    platform: { fastRestitution: 1.55, settleRestitution: 1, settleSpeed: 50, restVy: 40, edgeAccel: 54, centerAccel: 1.8 },

    spike: { size: 32, popRadius: 26, rotationSpeed: 2, edgeMargin: 30 },

    // Art sizes in game pixels. Platform images carry a glow margin, so they are drawn slightly larger than the shelf.
    art: {
      platformScaleX: 480 / 440, platformScaleY: 96 / 56, heroSize: 52, baseSize: 40,
      // One soft shadow shared by every character; a theme can override it with its own images.shadow.
      // Bars and spikes are drawn as brushed metal in these colours, the same in every world, so they stay visible on dark backgrounds.
      metal: { body: 0xb9c3d3, light: 0xf2f6fc, shade: 0x6f7b91, edge: 0x2c3345, danger: 0xff4d3d },
      shadow: { path: 'assets/shared/shadow.webp', width: 46, height: 14, alpha: 0.35, groundOffset: 3 },
      // The Giddy's Blinko logo on the home screen, drawn instead of the title text (the text is the fallback if the picture is missing).
      titleLogo: { path: 'assets/shared/title_logo.webp', width: 170 },
      // A theme's own bar and spike pictures (images.bar / images.spike) are drawn at this many art pixels per game pixel, glow margin included.
      objectArtScale: 4,
    },

    // The level builder page (builder/index.html, internal testing). It is a separate page outside src/: false shows its "turned off" note instead.
    // appUrl: in the store apps the crane button opens the website's builder in the phone's browser (the app doesn't carry builder/, which reads ../index.html).
    builder: { enabled: true, appUrl: 'https://blinko.giddys.ca/builder/' },

    // The two printable guides (guides/, written by tools/guides.js from these same rules), opened from the Quick guides row on Help's first page.
    // Full addresses so the store apps open the website's copy in the phone's browser (the apps don't carry guides/). Empty or missing hides the row.
    guides: { oneMinute: 'https://blinko.giddys.ca/guides/Blinko-One-Minute-Card.html', fiveMinute: 'https://blinko.giddys.ca/guides/Blinko-Five-Minute-Quick-Start.html' },

    // After the zoomed game-over screen, a tap can show the full results panel (true) or go straight to the menu (false).
    // Hands-off timing: the zoomed screen moves on to the results by itself, then the results return to the menu.
    gameOver: { summaryAfterZoom: true, autoSummarySeconds: 4, autoMenuSeconds: 10, menuFadeMs: 320 },

    // Player settings (the Settings screen edits these; a host can keep them on a server).
    settingsDefaults: { skyZone: 0, showTabs: 0, animatedGameOver: true, motionEffects: true, soundEffects: true, menuSounds: true, sheepSounds: true, volume: 0.65, liteMode: false },

    // How the character's pose changes are paced (view only).
    pose: {
      reachAbove: 215,      // start raising her arm when a falling ball is this far above her (px)
      reachSide: 110,       // ...and within this far to either side
      reachLingerMs: 380,   // keep the arm up this long after the ball has gone, so poses do not flicker
      flipDeadZone: 16,     // a ball must be this far to the other side before she switches arms
    },

    hero: { y: height - 60, speed: 120, edgeMargin: 30, catchRange: 36, catchTopOffset: 10, coinTopOffset: 25 },

    chest: { width: 35.2, height: 28, hitScale: 1.25, triggerX: 34, triggerY: 29, revealDelay: 0.36, sheepRevealDelay: 0.9,   // a chest with a sheep in it shakes for the longer one before it bursts
      respawnSeconds: 10,
      // What a crate gives, and how likely. balls = a burst of the same balls that fall from the sky (they count toward the win).
      outcomes: [{ id: 'balls', weight: 3 }, { id: 'coins', weight: 3 }, { id: 'card', weight: 0.5 }, { id: 'sheep', weight: 2 }],
      coinCount: 5, ballCount: 10,
    },

    coin: {
      radius: 15, displaySize: 30, restingFriction: 0.9487,
      rolls: true, rollFriction: 0.9945, rollStop: 6,   // coins roll along the ground like a wheel (per-step friction)
      bounce: { minSpeed: 80, damping: 0.4, friction: 0.7 },
      // CADG gold coin and GIDDY silver coin, each with its own points (placeholders; the server owns the real values).
      // Each coin from a chest is rolled on its own, so one chest can give gold and silver together. The gold chance (the `rare` kind)
      // starts at goldBase and moves with how the round is going: up to `assist` per full lead of losses over catches (a struggling
      // player sees more gold), down when they are ahead, always kept between goldMin and goldMax. Tune these to balance win/loss.
      mix: { goldBase: 0.15, goldMin: 0.05, goldMax: 0.25, assist: 0.5 },
      // weight = how often a non-rare kind drops. The multicolour EXPB is the ball itself (scoring.ballPoints), not a coin.
      kinds: [
        { id: 'cadg', symbol: 'CADG', name: 'Gold coin', plural: 'Gold coins', slot: 'coinCadg', glow: 0xffc928, points: 500, rare: true },
        { id: 'giddy', symbol: 'GIDDY', name: 'Silver coin', plural: 'Silver coins', slot: 'coinGiddy', glow: 0xe3ebf5, points: 50, weight: 1 },
      ],
    },
    // Sheep: released by a chest. Two categories: WALKERS (Bahbreh, Armoured Bahbreh: src/sim/sheep.js) walk their platform, and HOPPERS (Bahteh: src/sim/bahteh.js) float and hop between platforms. A walker
    // walks its platform, jumps at random and rolls over once in the air (`turns` = whole rolls per jump, so she lands on her feet); balls bounce off it.
    // jumpEveryMs is the random wait between jumps. pops: a ball touching it is lost, like a spike (Armoured Bahbreh).
    // Placeholder numbers.
    sheep: {
      max: 3, lifeSeconds: 25, displayScale: 2.3, knockMax: 340,
      // Armoured Bahbreh: a ball touching it is popped, unless it is saved: `saveChance` of contacts bounce the ball high (saveLaunch px/s up) and
      // it is safe from that sheep for `saveSeconds` so it clears the wool. Rolled with the round's seeded random numbers.
      saveChance: 0.35, saveLaunch: 420, saveSeconds: 0.5,   // knockMax: the fastest a sheep can send a ball (px/s)
      kinds: [
        { id: 'sheep', name: 'Bahbreh', category: 'walker', slot: 'sheep', radius: 16.5, walk: 30, jumpVy: -250, jumpEveryMs: [1200, 3200], turns: 1, bounce: 1.15, weight: 3 },
        { id: 'iron', name: 'Armoured Bahbreh', category: 'walker', slot: 'ironSheep', radius: 24.3, walk: 20, jumpVy: -200, jumpEveryMs: [2000, 4500], turns: 1, bounce: 1.35, pops: true, weight: 1 },
        // Bahteh: the HOPPING, FLOATING Bahbreh (category 'hopper', no wings). Not drawn from the random mix (weight 0): a chest spot with
        // `releases: 'bahteh'` (level1's lower-left backup spot) always lets one out. It glides along its platform at `walk` px/s hovering
        // `hover` px above it (bobbing `bob` px); after `glideMs` it vibrates for `shakeMs`, then hops (at `hopSpeed` px/s): `platformHop` of the
        // time in an arc to a free platform, otherwise straight up and down by `upDownPx` (never into the sky zone). `hopToChestPlatforms: false` would keep it off any platform that has a chest. A ball touching it bounces
        // off and costs once, like a Bahbreh. Uses the Bahbreh picture with a soft `glow` behind it (no tint, so it is not darker), until it has art of its own.
        { id: 'bahteh', name: 'Bahteh', category: 'hopper', slot: 'sheep', glow: 0x9fd8ff, radius: 16.5, walk: 26, hover: 6, bob: 4, glideMs: [1800, 4200], shakeMs: 800, hopSpeed: 260, platformHop: 0.6, hopToChestPlatforms: true, swing: { toWin: 2, lives: 2 }, upDownPx: [60, 170], bounce: 1.15, weight: 0 },
      ],
    },

    // Score colours: each counter changes colour as the round moves through good, average and danger. Lost = share of the lives used;
    // Balls = share of the target caught (white at the start, amber part way, green when nearly there). Change the numbers to retune.
    hud: {
      colors: { good: '#5dff8a', average: '#ffd23a', danger: '#ff5a5a' },
      lives: { average: 0.4, danger: 0.7 },   // lost / lives allowed: amber at 0.4, red at 0.7, blended smoothly in between
      balls: { average: 0.4, good: 0.8 },     // caught / target: amber at 0.4, green at 0.8, blended in between
      swingSteps: 3,                          // the targets reach full green / red when moved this far from the start value
      bestNotice: { size: 19, gap: 12, slideMs: 260, holdMs: 1700 },   // "New Best Time!" / "New Best Score!": slide in from the right on the points line, hold, slide out; two at once play one after the other
      bestGlow: { seconds: 10, scoreShare: 0.85, color: '#ffd34d', pulseMs: 1300 },   // the timer glows gold, softly and slowly, this many seconds before the personal best time; the points glow the same way from `scoreShare` of the best score
      // The +points pop-up beside the score grows with what it is worth: the biggest tier whose `from` the points reach. size: its text size; grow: how big it pops (0: it just rises and fades).
      pointsPop: [{ from: 0, size: 20, grow: 0 }, { from: 100, size: 30, grow: 1.7 }, { from: 1000, size: 40, grow: 1.9 }],
      streakBonus: { color: '#7df9ff', stroke: '#00364d', size: 17 },   // the "2x POINTS" line under the streak: smaller, a cool colour against the warm streak
    },

    // A ball lost to a hazard: red flash, a soft red glow, a ring from the ball's edge and shards flying outward (view/effects.js pop).
    pop: { flash: 0xff3b3b, glow: 0xff2a2a, glowAlpha: 0.9, glowScale: 5, glowMs: 520, ring: 0xff5a4a, ringMs: 380, ringReach: 34, shards: 12, shardReach: 34, shardMs: 420, shard: 0xff3b3b, shardHot: 0xffd0a0,
      shakeMs: 100, shakeStrength: 0.003, shakeQuietMs: 1800, shakeEveryMs: 3000 },   // a soft screen shake on a pop if the last pop was 1.8 s ago or more; in a long chain of pops, at most one shake every 3 s

    // Streak: balls caught close together (gap <= gapSeconds between catches). From `min` in a row a STREAK banner shows, bigger with every catch,
    // and each ball caught from then on is worth a multiple of its points that climbs with the run: `tiers` = from this run length, this multiple (2x from 8, 3x from 12, 4x from 16, 5x from 20). Balls only: not coins or cards. The first min-1 balls pay normally.
    // banner: the STREAK xN text is never wider than maxWidth (so a long run stays on screen) and instead gets thicker and hotter up to run length flameMax, with flames that
    // burst at each new multiple and puff on every catch (more of them the longer the run).
    streak: { banner: { maxWidth: 330, flameMax: 30, strokeExtra: 6, startShakeMs: 190, startShakeStrength: 0.006, startGlow: 0xffd34d }, min: 8, tiers: [{ from: 8, x: 2 }, { from: 12, x: 3 }, { from: 16, x: 4 }, { from: 20, x: 5 }], gapSeconds: 1.0, baseScale: 1, growPerBall: 0.1, maxScale: 2.4,
      // Fire on every ball while a streak runs: a wide halo (hotter colour with each multiple) and a yellow core, fading in/out (share per frame).
      fire: { colors: [0xff8a1f, 0xff5a14, 0xff3a1f, 0xff2a55], core: 0xffe27a, haloScale: 3.2, haloAlpha: 0.85, coreScale: 1.8, coreAlpha: 0.7, fadeIn: 0.06, fadeOut: 0.1 } },

    // Collectable cards: a chest can drop one. It falls like a coin; collecting it flips the card face up.
    // points = the card's Power + Defense combined, filled in below from those two numbers (placeholders; the server owns the real values).
    // rarity (common / uncommon / rare) is shown on the card; it goes with `weight`, the chance this card is the one a chest drops (5 : 2 : 1).
    card: {
      radius: 20, displayW: 32, displayH: 45, restingFriction: 0.9487, bounce: { minSpeed: 80, damping: 0.3, friction: 0.7 },
      // The reveal: 'suspense' = a common card flips at the catch (as before); an uncommon or rare one is kept face down in a chip by the timer until the end-of-game reveal. 'instant' = "know what you get": every card flips face up the moment it is caught (build 29's behaviour).
      revealMode: 'suspense',
      backShowMs: 1100,   // the light show on a card's back (sheen, logo fade-in, sparkles) before it turns over
      reveal: { x: 305, top: 56, w: 81, h: 114, drop: 56 },   // top = where the card's top edge sits, below the top of the score bar (clear of the timer, with a margin under it), whatever its size
      // THE RARITY TABLE: one row per rarity, in order from the most common to the rarest. Everything that depends on a card's rarity reads from here
      // (the frame in the results tray, the tag and points colours, the reveal's size, glow, sparkles and confetti, how long a held card hangs face down).
      // To add a rarity (say "epic"): add a row here, give some card in `kinds` that `rarity`, and nothing else needs to change. The colours are the ones
      // the collection drawer, the text animations and the held-card edge use, so a colour is changed in one place.
      //   label        the word shown in the collection drawer
      //   held         true: the card is kept face down in the corner tray until the end reveal (suspense mode); false: it flips at the catch
      //   frame        the frame round a revealed card in the results tray (colour and line width)
      //   tag, color, stroke, pts, tagSize   the tag shown with the card, its colours, and the colour of the points slammed down
      //   slam         how the points slam down: font size, how far above they start, the screen shake as they land, and how long the drop takes
      //   scale, hold, aura, auraAlpha, sparkles, sparkleColor, confetti   how big the card appears, how long it stays (ms), its glow ('rainbow' or a colour),
      //                a burst of sparkles and a rain of confetti
      //   suspenseMs   how long a held card hangs face down, glowing and trembling, before it turns over
      //   (the chance a card drops is `weight` on each card in `kinds`, 5 : 2 : 1)
      // Word colours (color, pts) follow the Bouncy emote cards' rarity borders on every card: Common silver, Uncommon green, Rare blue,
      // Epic purple, Legendary gold (Madden, Dec 29). Frames, auras and sparkles are the reveal's look and stay as they were.
      rarities: {
        common:   { order: 0, label: 'Common',   held: false, frame: { color: 0xffffff, lw: 1.5 }, tag: 'COMMON',     color: '#d9dce6', stroke: '#2a3140', pts: '#d9dce6', slam: { size: 22, from: 70,  shake: 0,     dropMs: 170 }, tagSize: 13, scale: 1,    hold: 1100, aura: null,      auraAlpha: 0,    sparkles: 0,  sparkleColor: null,     confetti: 0,  suspenseMs: 0 },
        uncommon: { order: 1, label: 'Uncommon', held: true,  frame: { color: 0xc4dcf5, lw: 2.5 }, tag: 'UNCOMMON',   color: '#82de96', stroke: '#1c4a2a', pts: '#82de96', slam: { size: 32, from: 120, shake: 0.004, dropMs: 150 }, tagSize: 16, scale: 1.2,  hold: 1500, aura: 0xa9cdf2,  auraAlpha: 0.55, sparkles: 10, sparkleColor: 0xdcecff, confetti: 0,  suspenseMs: 650 },
        rare:     { order: 2, label: 'Rare',     held: true,  frame: { color: 0xf5c542, lw: 2.5 }, tag: '\u2605 RARE! \u2605', color: '#78beff', stroke: '#123a6b', pts: '#78beff', slam: { size: 46, from: 190, shake: 0.011, dropMs: 130 }, tagSize: 22, scale: 1.55, hold: 2600, aura: 'rainbow', auraAlpha: 0.9,  sparkles: 26, sparkleColor: null,     confetti: 60, suspenseMs: 1100 },
        // Epic and Legendary (Dec 27, build 111): used only by the Bouncy emote cards' looks-only page for now. No card in `kinds` has them, so chests drop as before.
        epic:      { order: 3, label: 'Epic',      held: true, frame: { color: 0xb583ff, lw: 2.5 }, tag: '\u2605 EPIC! \u2605', color: '#c08cff', stroke: '#2a0a4e', pts: '#c08cff', slam: { size: 50, from: 200, shake: 0.012, dropMs: 125 }, tagSize: 23, scale: 1.6, hold: 2800, aura: 0xb583ff, auraAlpha: 0.9, sparkles: 30, sparkleColor: 0xd9b8ff, confetti: 70, suspenseMs: 1200 },
        legendary: { order: 4, label: 'Legendary', held: true, frame: { color: 0xffc23d, lw: 3 },   tag: '\u2605 LEGENDARY! \u2605', color: '#ffcd5a', stroke: '#5a3000', pts: '#ffcd5a', slam: { size: 54, from: 210, shake: 0.014, dropMs: 120 }, tagSize: 24, scale: 1.7, hold: 3200, aura: 'rainbow', auraAlpha: 1, sparkles: 40, sparkleColor: 0xfff0b8, confetti: 90, suspenseMs: 1400 },
      },
      // The collections the cards belong to, in the order the collection drawer shows them (one page each, swipe to turn).
      // Same ids as the points engine catalog's `collection` field. A new series = a row here plus its cards in `kinds`.
      collections: [
        { id: 'challengers', name: 'Challengers' },
        { id: 'heroes', name: 'Heroes' },
      ],
      // Card ids are permanent (the points engine, the site's collectibles page and saved collections use them). The numbers match the engine's
      // catalog (points = power + defense); the hero numbers and weights were team 2's proposals (HERO-CARDS.md), confirmed by Tokin on Dec 19, 2026.
      // Changing an id, a weight or the order here changes which card a chest drops, so it needs a new GB.VERSION pinned by the engine first.
      kinds: [
        { id: 'bahbreh', collection: 'challengers', name: 'Bahbreh', slot: 'cardBahbreh', rarity: 'common', power: 450, defense: 375, weight: 5, holoY: 888 },
        { id: 'armoured', collection: 'challengers', name: 'Armoured Bahbreh', slot: 'cardArmoured', rarity: 'uncommon', power: 900, defense: 750, weight: 2, holoY: 888 },
        { id: 'laine', collection: 'challengers', name: 'King Laine', slot: 'cardLaine', rarity: 'rare', power: 1000, defense: 1000, weight: 1, holoY: 888 },   // holoY: where the holographic panel sits on the 750 x 1050 face art (view/holoStrip.js)
        { id: 'hero-giddy', collection: 'heroes', name: 'Giddy', slot: 'cardHeroGiddy', rarity: 'rare', power: 1000, defense: 1000, weight: 1, holoY: 888 },
        { id: 'hero-buster', collection: 'heroes', name: 'Buster', slot: 'cardHeroBuster', rarity: 'uncommon', power: 750, defense: 900, weight: 2, holoY: 888 },
        { id: 'hero-rex', collection: 'heroes', name: 'Rex', slot: 'cardHeroRex', rarity: 'uncommon', power: 850, defense: 650, weight: 2, holoY: 888 },
        { id: 'hero-grampa', collection: 'heroes', name: 'Grampa', slot: 'cardHeroGrampa', rarity: 'common', power: 500, defense: 450, weight: 5, holoY: 888 },
        { id: 'hero-tokin-junior', collection: 'heroes', name: 'Tokin Junior', slot: 'cardHeroTokin', rarity: 'common', power: 375, defense: 450, weight: 5, holoY: 888 },
      ],
      // Cards owned through a linked wallet (web only, Dec 25): never dropped in a round, and part of the CARDS count only for the
      // player who holds one (only one player can hold a one-of-one). The book adds their page only for a player who holds one. The face shows the ticker, not power and defense.
      walletCollection: { id: 'originals', name: 'Originals' },
      walletKinds: [
        { id: 'golden-giddy', collection: 'originals', name: 'Golden Giddy', slot: 'cardGoldenGiddy', rarity: 'legendary', holoY: 888, wallet: true, frame: 'gold', ticker: '$GGIDDY', underImage: 'assets/cards/originals/golden-giddy-under.webp' },
      ],
      // Bouncy emote cards (Tokin, Dec 27: "Looks only for now", then "add all of the 100 Cards ... and just add a switch"). Series 1, First edition:
      // all hundred in the card book, face up and marked "Coming soon". They are not in `kinds`, so chests never drop them, they are not counted
      // in CARDS and nothing about them reaches the points engine. view/emotePage.js draws the pages; `enabled: false` is the switch that hides
      // them all. Art: assets/cards/emotes/em-NNNN.webp (full) and assets/cards/small/emotes/ (half), loaded only when a page is opened.
      // How each series would be shared out once cards can drop is set on the hidden control panel (cards-admin/), on that device only for now.
      emotes: {
        enabled: true,
        // The series' state is the admin panel's switch (Testing > Cards and series), read from the points engine's GET /v1/series under these
        // ids (team 2's series-merge renames bouncy-s1 to emotes-s1 and keeps the old name as an alias). `live` is only the fallback while the
        // engine has not answered: false = preview (the first `previewPages` face up, "Coming soon"; the rest as placeholders), true = live
        // (every card shown like one not found yet). view/emotePage.js seriesState.
        engineSeries: ['emotes-s1', 'bouncy-s1'],
        live: false,
        previewPages: 1,
        collection: { id: 'bouncy', name: 'Bouncy emotes' },
        series: 'S1', total: 100, perPage: 6,
        // tile label colours (silver, green, blue, purple, gold): filled in from the rarity table's word colour (card.rarities[r].pts) below
        colors: {},
        // the hundred cards, in number order: [number, rarity, colour, material, emotion, finish] (from the approved First edition list)
        s1: [
          [1, 'common', 'Blue', 'Rubber', 'Happy', 'Plain'],
          [2, 'uncommon', 'Green', 'Jelly', 'Shocked', 'Plain'],
          [3, 'rare', 'Red', 'Glitter', 'Laughing', 'Plain'],
          [4, 'epic', 'Pink', 'Jelly', 'Love', 'Holo'],
          [5, 'epic', 'Teal', 'Chrome', 'Cool', 'Holo'],
          [6, 'legendary', 'Purple', 'Galaxy', 'Cheeky', 'Gold foil'],
          [7, 'rare', 'Orange', 'Neon', 'Grumpy', 'Plain'],
          [8, 'common', 'Yellow', 'Rubber', 'Sleepy', 'Plain'],
          [9, 'common', 'Green', 'Rubber', 'Shocked', 'Plain'],
          [10, 'common', 'Purple', 'Rubber', 'Cheeky', 'Plain'],
          [11, 'common', 'Orange', 'Rubber', 'Laughing', 'Plain'],
          [12, 'common', 'Blue', 'Rubber', 'Cheeky', 'Plain'],
          [13, 'common', 'Yellow', 'Rubber', 'Grumpy', 'Plain'],
          [14, 'common', 'Blue', 'Rubber', 'Sleepy', 'Plain'],
          [15, 'epic', 'Yellow', 'Jelly', 'Shocked', 'Holo'],
          [16, 'common', 'Purple', 'Rubber', 'Love', 'Plain'],
          [17, 'common', 'Red', 'Rubber', 'Sleepy', 'Plain'],
          [18, 'common', 'Green', 'Rubber', 'Cheeky', 'Plain'],
          [19, 'common', 'Yellow', 'Rubber', 'Cheeky', 'Plain'],
          [20, 'uncommon', 'Purple', 'Jelly', 'Cool', 'Plain'],
          [21, 'common', 'Pink', 'Rubber', 'Sleepy', 'Plain'],
          [22, 'rare', 'Teal', 'Glitter', 'Love', 'Plain'],
          [23, 'rare', 'Teal', 'Neon', 'Laughing', 'Plain'],
          [24, 'uncommon', 'Yellow', 'Jelly', 'Cool', 'Plain'],
          [25, 'uncommon', 'Red', 'Jelly', 'Love', 'Plain'],
          [26, 'common', 'Orange', 'Rubber', 'Shocked', 'Plain'],
          [27, 'uncommon', 'Purple', 'Jelly', 'Cheeky', 'Plain'],
          [28, 'common', 'Purple', 'Rubber', 'Shocked', 'Plain'],
          [29, 'common', 'Orange', 'Rubber', 'Cheeky', 'Plain'],
          [30, 'uncommon', 'Yellow', 'Jelly', 'Sleepy', 'Plain'],
          [31, 'common', 'Red', 'Rubber', 'Grumpy', 'Plain'],
          [32, 'common', 'Blue', 'Rubber', 'Cool', 'Plain'],
          [33, 'common', 'Orange', 'Rubber', 'Cool', 'Plain'],
          [34, 'uncommon', 'Yellow', 'Jelly', 'Happy', 'Plain'],
          [35, 'uncommon', 'Blue', 'Jelly', 'Sleepy', 'Plain'],
          [36, 'uncommon', 'Red', 'Jelly', 'Cheeky', 'Plain'],
          [37, 'rare', 'Yellow', 'Glitter', 'Sleepy', 'Plain'],
          [38, 'common', 'Blue', 'Rubber', 'Shocked', 'Plain'],
          [39, 'common', 'Teal', 'Rubber', 'Cheeky', 'Plain'],
          [40, 'common', 'Pink', 'Rubber', 'Grumpy', 'Plain'],
          [41, 'common', 'Green', 'Rubber', 'Cool', 'Plain'],
          [42, 'uncommon', 'Teal', 'Jelly', 'Laughing', 'Plain'],
          [43, 'uncommon', 'Green', 'Jelly', 'Sleepy', 'Plain'],
          [44, 'common', 'Green', 'Rubber', 'Grumpy', 'Plain'],
          [45, 'common', 'Teal', 'Rubber', 'Grumpy', 'Plain'],
          [46, 'uncommon', 'Teal', 'Jelly', 'Shocked', 'Plain'],
          [47, 'common', 'Green', 'Rubber', 'Sleepy', 'Plain'],
          [48, 'uncommon', 'Purple', 'Jelly', 'Laughing', 'Plain'],
          [49, 'uncommon', 'Blue', 'Jelly', 'Happy', 'Plain'],
          [50, 'common', 'Teal', 'Rubber', 'Cool', 'Plain'],
          [51, 'uncommon', 'Pink', 'Jelly', 'Cool', 'Plain'],
          [52, 'uncommon', 'Blue', 'Jelly', 'Laughing', 'Plain'],
          [53, 'uncommon', 'Green', 'Jelly', 'Cool', 'Plain'],
          [54, 'common', 'Purple', 'Rubber', 'Laughing', 'Plain'],
          [55, 'common', 'Yellow', 'Rubber', 'Shocked', 'Plain'],
          [56, 'common', 'Red', 'Rubber', 'Cheeky', 'Plain'],
          [57, 'common', 'Yellow', 'Rubber', 'Love', 'Plain'],
          [58, 'common', 'Purple', 'Rubber', 'Happy', 'Plain'],
          [59, 'common', 'Pink', 'Rubber', 'Cool', 'Plain'],
          [60, 'common', 'Green', 'Rubber', 'Happy', 'Plain'],
          [61, 'common', 'Yellow', 'Rubber', 'Laughing', 'Plain'],
          [62, 'common', 'Orange', 'Rubber', 'Happy', 'Plain'],
          [63, 'common', 'Teal', 'Rubber', 'Love', 'Plain'],
          [64, 'rare', 'Green', 'Neon', 'Sleepy', 'Plain'],
          [65, 'epic', 'Yellow', 'Glitter', 'Cool', 'Holo'],
          [66, 'common', 'Teal', 'Rubber', 'Laughing', 'Plain'],
          [67, 'common', 'Pink', 'Rubber', 'Love', 'Plain'],
          [68, 'common', 'Orange', 'Rubber', 'Love', 'Plain'],
          [69, 'common', 'Purple', 'Rubber', 'Grumpy', 'Plain'],
          [70, 'rare', 'Green', 'Neon', 'Happy', 'Plain'],
          [71, 'common', 'Green', 'Rubber', 'Laughing', 'Plain'],
          [72, 'uncommon', 'Orange', 'Jelly', 'Cheeky', 'Plain'],
          [73, 'common', 'Orange', 'Rubber', 'Sleepy', 'Plain'],
          [74, 'common', 'Pink', 'Rubber', 'Shocked', 'Plain'],
          [75, 'common', 'Yellow', 'Rubber', 'Happy', 'Plain'],
          [76, 'common', 'Red', 'Rubber', 'Cool', 'Plain'],
          [77, 'common', 'Teal', 'Rubber', 'Sleepy', 'Plain'],
          [78, 'uncommon', 'Green', 'Jelly', 'Grumpy', 'Plain'],
          [79, 'common', 'Blue', 'Rubber', 'Laughing', 'Plain'],
          [80, 'rare', 'Yellow', 'Neon', 'Cheeky', 'Plain'],
          [81, 'uncommon', 'Yellow', 'Jelly', 'Grumpy', 'Plain'],
          [82, 'uncommon', 'Blue', 'Jelly', 'Grumpy', 'Plain'],
          [83, 'uncommon', 'Orange', 'Jelly', 'Love', 'Plain'],
          [84, 'common', 'Purple', 'Rubber', 'Sleepy', 'Plain'],
          [85, 'common', 'Orange', 'Rubber', 'Grumpy', 'Plain'],
          [86, 'common', 'Red', 'Rubber', 'Happy', 'Plain'],
          [87, 'uncommon', 'Teal', 'Jelly', 'Cheeky', 'Plain'],
          [88, 'common', 'Yellow', 'Rubber', 'Cool', 'Plain'],
          [89, 'uncommon', 'Orange', 'Jelly', 'Laughing', 'Plain'],
          [90, 'rare', 'Green', 'Glitter', 'Shocked', 'Plain'],
          [91, 'common', 'Pink', 'Rubber', 'Cheeky', 'Plain'],
          [92, 'common', 'Teal', 'Rubber', 'Happy', 'Plain'],
          [93, 'common', 'Red', 'Rubber', 'Laughing', 'Plain'],
          [94, 'common', 'Teal', 'Rubber', 'Shocked', 'Plain'],
          [95, 'common', 'Red', 'Rubber', 'Love', 'Plain'],
          [96, 'uncommon', 'Yellow', 'Jelly', 'Love', 'Plain'],
          [97, 'rare', 'Pink', 'Glitter', 'Shocked', 'Plain'],
          [98, 'common', 'Green', 'Rubber', 'Love', 'Plain'],
          [99, 'common', 'Pink', 'Rubber', 'Laughing', 'Plain'],
          [100, 'common', 'Blue', 'Rubber', 'Love', 'Plain'],
        ],
      },
      // More looks-only card series (Tokin, Jan 2 2027: "get these cards in as the same status as the emotes for now ... three of each"; "copy how
      // that was implemented"): each works exactly as the Bouncy emotes do. Never dropped, not counted, nothing reaches the points engine; a
      // book page of its own, face up and "Coming soon" while the admin panel's switch for the series (GET /v1/series, engineSeries) says
      // preview, like any card not found yet once live, gone when hidden. `live` is only the fallback before the engine answers; `enabled: false`
      // hides the series. view/emotePage.js draws them. Art: assets/cards/<folder>/ and assets/cards/small/<folder>/ (from the approved HD cards,
      // /mnt/project-files/pixel-giddy-preview; ids and numbers as the card spec and the points engine's pixel-s1 / geezers-s1 cards, Jan 2 2027). edition: a card's printed edition, shown in place of its rarity (Captain Trench's green foil).
      series: [
        { id: 'pixel-giddy', enabled: true, engineSeries: ['pixel-s1'], live: false, perPage: 6,
          collection: { id: 'pixel-giddy', name: 'Pixel Giddy' }, series: 'S1',
          // before launch: these three face up on the series' first page, the rest after them as "Coming soon" (Tokin, Jan 2: "preview some
          // three of each ... in the same ways that some of the emote cards are previewed")
          preview: ['pixel-0001', 'pixel-0005', 'pixel-0007'],
          kinds: [
            { id: 'pixel-0001', num: 1, name: 'Cozy Giddy', slot: 'cardPixel0001', rarity: 'common' },
            { id: 'pixel-0002', num: 2, name: 'Party Giddy', slot: 'cardPixel0002', rarity: 'uncommon' },
            { id: 'pixel-0003', num: 3, name: 'Starcaster Giddy', slot: 'cardPixel0003', rarity: 'rare' },
            { id: 'pixel-0004', num: 4, name: 'Sunny Giddy', slot: 'cardPixel0004', rarity: 'legendary' },
            { id: 'pixel-0005', num: 5, name: 'Trooper Giddy', slot: 'cardPixel0005', rarity: 'uncommon' },
            { id: 'pixel-0007', num: 7, name: 'Captain Trench Giddy', slot: 'cardPixel0007', rarity: 'epic', edition: 'Limited Edition Holo', editionColor: '#5fd068' },
            { id: 'pixel-0008', num: 8, name: 'Sleuth Giddy', slot: 'cardPixel0008', rarity: 'common' },
            { id: 'pixel-0009', num: 9, name: 'Jingle Giddy', slot: 'cardPixel0009', rarity: 'common' },
          ] },
        { id: 'giddy-geezers', enabled: true, engineSeries: ['geezers-s1'], live: false, perPage: 6,
          collection: { id: 'giddy-geezers', name: 'Giddy Geezers' }, series: 'S1',
          preview: ['geezer-0002', 'geezer-0003', 'geezer-0004'],
          kinds: [
            { id: 'geezer-0001', num: 1, name: 'Old Geezer', slot: 'cardGeezer0001', rarity: 'common' },
            { id: 'geezer-0002', num: 2, name: 'Grand Geezer', slot: 'cardGeezer0002', rarity: 'epic' },
            { id: 'geezer-0003', num: 3, name: 'Groovy Geezer', slot: 'cardGeezer0003', rarity: 'uncommon' },
            { id: 'geezer-0004', num: 4, name: 'Rockstar Geezer', slot: 'cardGeezer0004', rarity: 'legendary' },
            { id: 'geezer-0005', num: 5, name: 'Cozy Geezer', slot: 'cardGeezer0005', rarity: 'common' },
            { id: 'geezer-0006', num: 6, name: 'Fishing Geezer', slot: 'cardGeezer0006', rarity: 'uncommon' },
          ] },
      ],
      // Boost cards (Tokin, Dec 27: "And the boost cards"): the five final power-up cards on a looks-only page of their own, "Coming soon".
      // No effects, nothing counted, never dropped. `enabled: false` hides the page. Art: assets/cards/boosts/ and assets/cards/small/boosts/.
      boosts: {
        enabled: true,
        collection: { id: 'boosts', name: 'Boost cards' },
        color: '#ff9a3c',
        kinds: [
          // rarity: as printed on each card's art ("POWER-UP · RARE"), for the label under its tile (Dec 29: "Rare  ·  Boost")
          { id: 'boost-hot-streak', name: 'Hot Streak', slot: 'cardBoostHotStreak', rarity: 'rare', holoY: 888 },
          { id: 'boost-magnet-hands', name: 'Magnet Hands', slot: 'cardBoostMagnetHands', rarity: 'uncommon', holoY: 888 },
          { id: 'boost-spike-shield', name: 'Spike Shield', slot: 'cardBoostSpikeShield', rarity: 'common', holoY: 888 },
          { id: 'boost-slow-spin', name: 'Slow Spin', slot: 'cardBoostSlowSpin', rarity: 'epic', holoY: 888 },
          { id: 'boost-coin-rush', name: 'Coin Rush', slot: 'cardBoostCoinRush', rarity: 'legendary', holoY: 888 },
        ],
      },
    },

    // The player on the home screen until real accounts exist: this picture and name (a host that passes a profile name keeps its own name).
    // While `comingSoon` is true, a tap on the picture or the trophy shows `message` instead of a profile or the leaderboard (a host that supplies
    // real rankings, or handles the tap itself, still gets its own). Set comingSoon to false to show the device's own best rounds again.
    player: { name: 'OFiDCrypt', avatar: 'assets/shared/ofidcrypt.webp', comingSoon: true,
      message: 'Accounts and leaderboards are coming soon to Liquidity apps and games.' },

    // The best time and best score on the home screen: a gold that matches the in-game best-time glow, and how slowly the glow breathes.
    // Character pictures (GB.ThemeAssets). preload is the one value to change for the default (Tokin, Dec 23: the full showy experience is normal;
    // Lite mode takes features away, and which settings new players get is for later). 'all' = every character at start and an instant
    // full-resolution switch, as before build 77 (normal); 'idle' = the chosen character at start, the others one by one once the home screen has
    // been still for idleMs; 'picked' = only the character in play, the others let go (smallest memory). A character already loaded always
    // switches instantly; one still loading dims the old world (dimAlpha) and crossfades in when it arrives (switchMs, the same both ways).
    // Lite mode (core/liteMode.js, a plug-in): the one-time suggestion when a phone keeps missing frames in a round with Lite mode off.
    liteMode: { title: 'Settings', message: 'This phone is working hard. Lite mode makes the game lighter: a steadier frame rate, fewer effects and less memory. Settings has it, with finer choices under it.', button: 'TURN ON LITE MODE' },
    themeAssets: { preload: 'all', idleMs: 1200, switchMs: 320, dimAlpha: 0.55 },
    // Card fronts in two sizes (GB.CardArt, slim-down step 3): the book, the round's reveal and the results use a half-size copy (375 x 525, made
    // from the same master); the full 750 x 1050 loads for the card viewer and the end-of-round showcase. full: 'start' loads every full one at start.
    cardArt: { smallDir: 'assets/cards/small/', full: 'demand' },
    // The card collection's Giddy's Cards look (Madden, Dec 29): his space picture with the chest behind every page and the Giddy's Cards logo
    // at the top (assets/cards/book/: the logo is redrawn from his art, "Cards" filled with the card back's hex holo). Both load only when the
    // collection is about to open (from the CARDS tap; they fade in if the door opens first). `art` marks where the chest is on the picture, so
    // view/cardBookLook.js keeps it just above BACK and the cards clear of it. enabled: false = the old dark screen with "Card collection".
    cardBook: {
      look: { enabled: true, background: 'assets/cards/book/space.webp', logo: 'assets/cards/book/giddys-cards-logo.webp', logoWidth: 236, logoAspect: 236 / 960,
        art: { w: 1008, h: 1792,   /* chest marks on the 1008 x 1792 master; the file is 720 x 1280 (same shape, like the game backgrounds) */ chestTop: 1262, chestBase: 1568, chestLeft: 590, chestRight: 948 } },
    },
    // On a computer (src/desktopPlay.js on the shared src/liquidity/desktop.js; Tokin, Dec 26: "Start the desktop pass"): the canvas is drawn at
    // the size it is shown (up to maxRes, Lite mode's Sharpness still caps it), the sides show the character's scene blurred, keys play, and
    // these touch words read as computer words. Phones never change. enabled: false puts computers back to the phone layout.
    desktop: {
      enabled: true, maxRes: 3,
      sides: { blur: 18, dim: 0.45, fadeMs: 600 },
      words: [
        ['Swipe to choose a character', 'Drag or press \u2190 \u2192 to choose a character'],
        ['Tap the sky', 'Click the sky'], ['Tap to continue', 'Click to continue'], ['Tap to skip', 'Click to skip'],
        ['Swipe to browse', 'Drag to browse'], ['Swipe for more', 'Drag for more'], ['Tap one you own', 'Click one you own'],
        ['Tap a character', 'Click a character'], ['Tap to copy', 'Click to copy'], ['Slide to the right to exit', 'Drag to the right to exit'],
        ['This phone only', 'This device only'],
      ],
    },
    // THE THEME STORE (the easel button, view/themeStoreScreen.js). It opens on a first screen with two big cards: the app look (how the menus,
    // buttons and drawers look) and the card backs. Each card opens its own section; the header's arrow goes back to the first screen.
    // Every collection says which section it is in (section: 'look' or 'cards'; cards when not said). A tile's id is collection/item unless it
    // gives its own (theme). App looks (kind 'menu') say which look they turn on (look: 'legacy' or 'liquidity').
    themeStore: {
      home: { label: 'Choose', note: 'App look or card backs' },
      sections: {
        look: { title: 'App look', body: 'Menus, buttons and colours' },
        cards: { title: 'Card backs', body: 'The back of every card in the game' },
      },
      inUse: 'In use',
      lookNote: 'Free when your Trip Sheet account is linked.',   // under the Trip Sheet look while it is locked
      collections: [
      { id: 'classic', section: 'cards', tab: ["CLASSIC"], label: 'Card backs', note: "Giddy's Blinko", items: [
        { id: 'original', name: 'Blinko Original', thumb: 'collections/thumbs/classic-original.webp' },
        { id: 'royal-violet', name: 'Royal violet', thumb: 'collections/thumbs/classic-royal-violet.webp' },
        { id: 'lagoon', name: 'Lagoon', thumb: 'collections/thumbs/classic-lagoon.webp' },
        { id: 'sunset', name: 'Sunset', thumb: 'collections/thumbs/classic-sunset.webp' },
        { id: 'emerald', name: 'Emerald', thumb: 'collections/thumbs/classic-emerald.webp' },
        { id: 'candy', name: 'Candy', thumb: 'collections/thumbs/classic-candy.webp' },
        { id: 'rose-gold', name: 'Rose gold', thumb: 'collections/thumbs/classic-rose-gold.webp' },
        { id: 'aurora', name: 'Aurora', thumb: 'collections/thumbs/classic-aurora.webp' },
        { id: 'solar', name: 'Solar', thumb: 'collections/thumbs/classic-solar.webp' },
      ] },
      { id: 'trip-sheet', section: 'cards', tab: ["PARTNER"], label: 'Card backs', note: 'From Trip Sheet', items: [
        { id: 'original', name: 'Original gold', thumb: 'collections/thumbs/trip-sheet-original.webp' },
        { id: 'bronze', name: 'Bronze', thumb: 'collections/thumbs/trip-sheet-bronze.webp' },
        { id: 'ocean', name: 'Ocean', thumb: 'collections/thumbs/trip-sheet-ocean.webp' },
        { id: 'emerald', name: 'Emerald', thumb: 'collections/thumbs/trip-sheet-emerald.webp' },
        { id: 'rose', name: 'Rose', thumb: 'collections/thumbs/trip-sheet-rose.webp' },
        { id: 'violet', name: 'Violet', thumb: 'collections/thumbs/trip-sheet-violet.webp' },
        { id: 'ember', name: 'Ember', thumb: 'collections/thumbs/trip-sheet-ember.webp' },
        { id: 'graphite', name: 'Graphite', thumb: 'collections/thumbs/trip-sheet-graphite.webp' },
      ] },
      // App looks (not card backs): choosing one changes how the menus, buttons and drawers look. Blinko's own look (Blinko Legacy, id blinko/legacy)
      // is the default and open to everyone. Trip Sheet's look (the Liquidity UI, id trip-sheet/liquidity, colours from the card back in use) is
      // open to players whose account is linked to Trip Sheet (the points engine's freeWhenLinked, like the Original gold card back), or unlocked with points.
      { id: 'looks', section: 'look', kind: 'menu', label: 'App look', note: 'Menus and buttons', items: [
        { id: 'blinko', theme: 'blinko/legacy', look: 'legacy', name: 'Blinko', thumb: 'collections/thumbs/blinko-legacy.webp' },
        { id: 'trip-sheet', theme: 'trip-sheet/liquidity', look: 'liquidity', name: 'Trip Sheet', title: 'Trip Sheet look', thumb: 'collections/thumbs/trip-sheet-look.webp', linkedFree: true },
      ] },
      ],
    },
    menu: { bestColor: '#ffd34d', pulseMs: 1600, recordMinRounds: 5, charStatsMs: 4500, logoZone: 140 },   // logoZone: the logo is centred as if the tap area were this tall (the MED setting), whatever the player chose, so changing the tap area never moves it
      // charStatsMs: how long a tap on a character's portrait shows that character's own records before the all-time ones return
      // the win percentage shows after recordMinRounds finished rounds (earlier it jumps around too much)

    // THE SYNC NOTE (core/syncNote.js), shared with Trip Sheet and any partner app on the points engine: the short line that says whose numbers are
    // shown (under the three home-screen numbers here), and what its ? button explains. Same words in every app; change them here only.
    //   phone    a guest, or the points module unplugged: the numbers are this phone's own and never join an account
    //   synced   signed in but offline: the account's numbers from the last sync (the time is added: "Last synced 4:20 PM")
    //   pending  counted rounds played but not yet confirmed by the points engine; pendingPoints names the points they earned on the phone ({n})
    //   help     the ? drawer: a bold first line (the label), then the explanation; signIn only shows when the host offers accounts
    syncNote: {
      phone: 'This phone only', synced: 'Last synced', pending: 'Points pending', pendingPoints: '{n} points pending',
      help: {
        title: 'Your scores',
        phone: 'These scores are kept on this phone. They do not count toward an account.',
        signIn: 'Create an account or sign in to sync.', signInButton: 'CREATE ACCOUNT OR SIGN IN',
        synced: 'These are your account\u2019s numbers from the last time it was online. They update when you\u2019re back online.',
        pending: 'Rounds played offline are sent when you\u2019re back online. Their points show once the server confirms them.',
        pendingPoints: 'You played {rounds} offline. They are sent when you\u2019re back online, and their points are added once the server checks them. The daily limit can make the total a little lower.',
      },
      // The account line in Settings, as Trip Sheet's "This device" row: which points account is on this phone ({id} = the last 4 characters of its
      // public account id, never a key or token), and whether it is signed in and synced. Shown only when the host offers accounts.
      account: {
        title: 'Account ending {id}', none: 'No account yet',
        signedIn: 'Signed in and synced.', offline: 'Offline. This is the account as last synced{at}. It syncs again when you\u2019re back online.',
        pending: 'Points pending.', pendingPoints: '{n} points pending.', copy: 'Tap to copy the full account ID.', copied: 'Account ID copied', copyFailed: 'Could not copy. Account ID: {full}',
        guest: 'Scores stay on this phone. Play for points or sign in from the Account drawer to sync.',
      },
    },

    debug: { testCrate: false },   // test tools: true adds a TEST CARD crate and an ALL NEW switch to test sites only (never the live sites; also ?testcrate=0 hides them). Off for launch.
    // End-of-game card showcase (view/cardShowcase.js): the results hold for holdMs with the cards shown small, then the line drags up, the first
    // card grows and flips, each other card zooms in and slams down; swipe to browse, tap to go back to the results.
    showcase: {
      newCardStrip: true,   // suspense reveal: a first-time card spells NEW CARD! on letter tiles in a foam strip (false: the words slam in as plain text)
      pile: { scale: 0.2, pulseMs: 230, pushMs: 620, stagger: 170, exitMs: 420 },   // pile: where the cards go when you continue: a small pile in the lower right under the results panel (card size = scale of the big card); each card pulses (pulseMs), then pushes off into the distance (pushMs), the next follows `stagger` later; when the results go back to the menu the pile pushes off to the right (exitMs)
      holdMs: 3000, cardW: 214, cardH: 300, tilt: 4, gap: 6, autoContinueSeconds: 10,
      paceShort: 200, paceTall: 390, paceMin: 0.4 },   // the rising and dropping lines: normal pace at a panel height of paceTall or more, quickest (paceMin of the normal time) at paceShort or less

    // Splash before the game: the Liquidity brand, then sponsors. Add { name, image } to sponsors later.
    // Who may play which character, and where a test address may open everything.
    //  lockedCharacters: ids that start locked until the host unlocks them (mount option `unlocked`, game.setUnlocked([...]), or the iframe 'unlocked' message).
    //    Giddy is always free. Buster and Rex are locked for now (dev, Dec 17 2026); empty the list, or have the host unlock them, to open them
    //  productionHosts: on these sites the address trick ?unlock=all / ?unlock=rex is ignored (it only works on localhost and test addresses, such as site-beta).
    // The card at the foot of every drawer (view/footerCard.js, Trip Sheet's footer card): the app's name over "v1.1.0 · build 49", and the line it
    // shows instead when the update check finds a newer build ({build} = its number); the arrows beside it load the newest build.
    // storePages: the store apps get new game files only from a store update, so there the arrows open the game's own store page (the store
    // shows Update when a newer version is out) instead of reloading the copy inside the app. A platform with no page gets no arrows.
    footer: { name: "Giddy's Blinko", updateReady: 'New version \u00b7 build {build}', storePages: { android: 'https://play.google.com/store/apps/details?id=ca.giddys.blinko' } },
    stamp: '\u00a9 2026 OFiDCrypt',   // the copyright line centred under the BACK button in every drawer, in every theme, in the style of Trip Sheet's menu footer ('' hides it); the core's official copyright text will replace it
    menuTheme: 'legacy',   // the app look when nothing else is chosen: 'legacy' (Blinko's own look: purple menus and pill buttons, the default) or 'liquidity' (Trip Sheet's look, for players who have it). Players switch in the theme store's App look section; a mount option menuTheme or a saved choice overrides it
    access: { lockedCharacters: ['buster', 'rex'], productionHosts: ['blinko.giddys.ca'] },

    // The points engine (team 2's server). Only src/engineHost.js talks to it; the game itself never does. ticketCount = counted-round tickets kept on the phone (20: a long offline stretch still counts; the engine holds the same number).
    // nudgePoints = from this many points on, the Account drawer gently suggests linking Trip Sheet (a cleared phone would otherwise lose the account).
    // accountsUrl: the account service (team 3's email sign-in, #786): SIGN IN WITH EMAIL and the optional "Save your progress" (Tokin: "Get it
    // ready", Dec 24). Leave it out and neither shows. saveOffer: the one-time offer, once a player has points or a card ("Not now" leaves it in
    // the Account drawer).
    // Card gifts (src/cardGifts.js): reveal true plays the full-screen gifted card reveal (src/giftReveal.js) before COLLECT; false keeps the plain gift window.
    // voice: a voice clip played over the reveal (src/giftRevealSound.js, Madden's clip Dec 26); null drops it and keeps the game sounds alone.
    // logo: the Giddy's Cards logo over the reveal's heading (Tokin, Dec 30: "Both spots"); the card collection's own logo file. null drops it.
    gifts: { reveal: true, voice: 'assets/audio/voice/the-result-is-positive.m4a', stage: 'assets/gifts/stage-lamps.webp', logo: 'assets/cards/book/giddys-cards-logo.webp' },
    // Plinko bonus round after a game (src/plinkoBonus.js, build 119; Tokin Dec 28: "a chance 1 in 39 between every game played"). enabled false
    // keeps it off. On at launch (his "on at launch", Dec 28 06:13 UTC). oneIn: the chance after each finished game, from the round's seed. Prizes are shown, nothing is counted.
    // app: true since Dec 29 (Madden: "The builder and Plinko can also go in the app. Being web only was a mistake"): mobile/build-www.js now carries
    // plinko/, so the store apps get the same Plinko rounds as the web (testers every round, everyone else 1 in 39). false would keep it web only.
    plinkoBonus: { enabled: true, oneIn: 39, app: true },
    engine: { url: 'https://points.giddys.ca', ticketCount: 20, nudgePoints: 1000, accountsUrl: 'https://accounts.ofidcrypt.com', saveOffer: true },
    // Linking with Trip Sheet (src/engineHost.js, core/linkHash.js). tripSheet = where "Link Trip Sheet" opens Trip Sheet with #link=<token>:
    // its web copy (app.trip-sheet.com). A page can't tell whether an app is installed: a phone with a Trip Sheet store app opens the app instead only
    // once that app claims this address (an App Link / Universal Link; no such app yet). There is no guessing, timer or custom scheme.
    // followHost: Blinko inside Trip Sheet's drawer uses Trip Sheet's points account by itself (Trip Sheet hands over a sign-in code; a game account
    // that already has points gets the usual link confirm instead), so a player never links twice. false turns that off; links still work.
    // identityHosts: the only pages that may hand the game an account (link, account_query, sign_in): Trip Sheet's own web addresses, and
    // Trip Sheet's installed app (https://localhost on Android, capacitor://localhost on iPhone). Jan 2: without the app's address, Link
    // Giddy's Blinko in Trip Sheet's Android app opened the drawer's Blinko as an empty guest, because the game ignored the app's hand-off.
    // Only an app on the phone has these addresses, and each app keeps its own web storage, so such a page can only sign in the Blinko
    // inside that same app.
    // signInHash: read #signin=<code> from Trip Sheet's "Open in browser" (core/linkHash.js): a guest or an empty Blinko signs in to that account
    // accountPage: where a named player changes their player name on the website (the OFiD account page's Player name; Madden, Jan 2)
    links: { tripSheet: 'https://app.trip-sheet.com/', accountPage: 'https://www.ofidcrypt.com/pages/signup#player', followHost: true, signInHash: true,
      identityHosts: ['https://app.trip-sheet.com', 'https://trip-sheet-app.pages.dev', 'https://trip-sheet.com', 'https://www.trip-sheet.com', 'https://localhost', 'capacitor://localhost'] },
    // The pages allowed to show the game in a frame and talk to it (core/frameBridge.js): exact origins, or https://*.domain for its
    // subdomains. The game posts only to the page that holds it, never to '*', and ignores every other page. Trip Sheet's web copy and site,
    // Giddy's and OFiDCrypt, and an installed Trip Sheet app (capacitor://localhost, https://localhost: only an app on the phone has these).
    frameHosts: ['https://app.trip-sheet.com', 'https://trip-sheet-app.pages.dev', 'https://trip-sheet.com', 'https://www.trip-sheet.com', 'https://*.trip-sheet.com', 'https://trip-sheet.ca', 'https://*.trip-sheet.ca',
      'https://giddys.ca', 'https://*.giddys.ca', 'https://ofidcrypt.com', 'https://www.ofidcrypt.com', 'https://*.ofidcrypt.com', 'capacitor://localhost', 'https://localhost'],
    pulse: { serverFile: 'manifest.webmanifest', serverUrl: 'https://api.giddys.ca/', solanaHealthUrl: 'https://api.giddys.ca/api/solana-health', solanaRpc: 'https://api.mainnet-beta.solana.com', timeoutMs: 6000, everyMs: 20000, colors: ['#4ade80', '#facc15', '#fb923c', '#ef4444'] },   // the Account drawer's Pulse box: which file proves the site is up, which Solana RPC to ask, how long to wait, how often to re-check while open; colors = its heartbeat line with every service up, one down, two down, three or more down
    // Ask Giddy, a plug-in: the shared core (src/chat/chatCore.js, also used by the website's sheet) drawn in the left drawer (src/view/chatScreen.js).
    // Set enabled false, or leave the two files out, and the game has no chat. Opened from ASK GIDDY under "?" on the home screen's sync note. The
    // assistant is team 2's (giddy-key-swaps); until it is switched on there, the chat says it isn't on yet.
    // place: sent with each question so the server answers about this game, its points and accounts (team 2's server, Dec 23).
    chat: { enabled: true, url: 'https://api.giddys.ca/api/chat', place: 'blinko', button: 'ASK GIDDY',
      footer: { label: 'CHAT', fill: '#7b5bd6', ink: '#ffffff' },
      // with no signal the ask button greys out with these words, and the line under it points to Help, which works offline
      offline: { ask: 'NEEDS A CONNECTION', hint: 'You\u2019re offline. Giddy answers once you\u2019re back online. The Help pages (?) work offline.' } },   // the purple CHAT button in CLOSE's place in Help and in the chat (Tokin, Dec 22), the same in every theme
    update: { everyMs: 300000 },   // how often the game looks for a newer build while it is open (the NEW VERSION banner); also on open, on coming to the front and when back online
    loadTimeoutMs: 25000,   // the game must finish loading within this long, else the load error screen (TRY AGAIN) shows
    splash: { enabled: true, seconds: 6, sponsorSeconds: 2.5, sponsors: [], brand: { word: 'LIQUIDITY', sub: 'UX GAMES' } },

    // Difficulty: one number per feature, rising evenly from the first value (start of the round) to the second (one catch
    // from winning). progress = balls caught / ballsToWin. barSpeed multiplies how fast the bars spin; sheepWeight multiplies
    // the chance a crate releases a sheep. Settings can choose a preset later (changing these numbers) without touching the game.
    difficulty: { barSpeed: [1, 1.6], sheepWeight: [1, 2.5] },

    // Points are placeholders; the server owns the real values.
    scoring: { ballPoints: 10, timeBonus: { parSeconds: 60, pointsPerSecond: 10 } },   // bonus on a win: floor(max(0, par - seconds) * perSecond)
  };

  // Reserved for music later: assets/audio/music/ is ready. Off, and nothing reads it yet. A theme names its track with `music`.
  GB.CONFIG.music = { enabled: false, dir: 'assets/audio/music/', volume: 0.4 };

  // Art every theme uses as it is (a theme may override any of these slots in its own images block).
  GB.sharedImages = Object.freeze({
    coinCadg: 'assets/shared/coins/coin_cadg.webp',
    coinGiddy: 'assets/shared/coins/coin_giddy.webp',
    cardBahbreh: 'assets/cards/bahbreh.webp',
    cardArmoured: 'assets/cards/armoured.webp',
    cardLaine: 'assets/cards/laine.webp',
    cardHeroGiddy: 'assets/cards/heroes/giddy.webp',
    cardHeroBuster: 'assets/cards/heroes/buster.webp',
    cardHeroRex: 'assets/cards/heroes/rex.webp',
    cardHeroGrampa: 'assets/cards/heroes/grampa.webp',
    cardHeroTokin: 'assets/cards/heroes/tokin.webp',
    cardGoldenGiddy: 'assets/cards/originals/golden-giddy.webp',
    // the hundred Bouncy emote cards (cardEmote0001 ... cardEmote0100) and the five boost cards
    ...Object.fromEntries(Array.from({ length: 100 }, (_, i) => { const n = String(i + 1).padStart(4, '0'); return [`cardEmote${n}`, `assets/cards/emotes/em-${n}.webp`]; })),
    // the Pixel Giddy and Giddy Geezers cards (CONFIG.card.series)
    cardPixel0001: 'assets/cards/pixel-giddy/pixel-0001.webp',
    cardPixel0002: 'assets/cards/pixel-giddy/pixel-0002.webp',
    cardPixel0003: 'assets/cards/pixel-giddy/pixel-0003.webp',
    cardPixel0004: 'assets/cards/pixel-giddy/pixel-0004.webp',
    cardPixel0005: 'assets/cards/pixel-giddy/pixel-0005.webp',
    cardPixel0007: 'assets/cards/pixel-giddy/pixel-0007.webp',
    cardPixel0008: 'assets/cards/pixel-giddy/pixel-0008.webp',
    cardPixel0009: 'assets/cards/pixel-giddy/pixel-0009.webp',
    cardGeezer0001: 'assets/cards/geezers/geezer-0001.webp',
    cardGeezer0002: 'assets/cards/geezers/geezer-0002.webp',
    cardGeezer0003: 'assets/cards/geezers/geezer-0003.webp',
    cardGeezer0004: 'assets/cards/geezers/geezer-0004.webp',
    cardGeezer0005: 'assets/cards/geezers/geezer-0005.webp',
    cardGeezer0006: 'assets/cards/geezers/geezer-0006.webp',
    cardBoostHotStreak: 'assets/cards/boosts/hot-streak.webp',
    cardBoostMagnetHands: 'assets/cards/boosts/magnet-hands.webp',
    cardBoostSpikeShield: 'assets/cards/boosts/spike-shield.webp',
    cardBoostSlowSpin: 'assets/cards/boosts/slow-spin.webp',
    cardBoostCoinRush: 'assets/cards/boosts/coin-rush.webp',
    cardBack: 'assets/cards/back.webp',
    sheep: 'assets/sheep/sheep.webp',
    ironSheep: 'assets/sheep/iron_sheep.webp',
    chest: 'assets/shared/items/chest_closed.webp',
  });

  // A collected card is worth its attack (power) and defense added together: 825, 1650 and 2000, the biggest prizes in the game.
  // The older names other files read are filled in from the rarity table: card.rarity (the reveal's look), card.frame, showcase.suspenseMs.
  (() => {
    const c = GB.CONFIG.card, ids = Object.keys(c.rarities);
    c.rarity = {}; c.frame = {}; GB.CONFIG.showcase.suspenseMs = {};
    ids.forEach(id => {
      const r = c.rarities[id], { order, label, held, frame, suspenseMs, ...look } = r;
      c.rarity[id] = look; c.frame[id] = frame; GB.CONFIG.showcase.suspenseMs[id] = suspenseMs;
      if (c.emotes && c.emotes.colors) c.emotes.colors[id] = look.pts;   // one word colour per rarity, for every card
    });
    c.rarityOrder = ids.sort((a, b) => c.rarities[a].order - c.rarities[b].order);
  })();
  GB.CONFIG.card.kinds.forEach(k => { k.points = k.power + k.defense; k.rarityLabel = GB.CONFIG.card.rarities[k.rarity].label; });
  (GB.CONFIG.card.walletKinds || []).forEach(k => { k.points = 0; k.rarityLabel = GB.CONFIG.card.rarities[k.rarity].label; });
  // The emote cards' kinds, built from their rows (number order); boost cards are kinds already. Neither has points: looks only.
  (() => {
    const e = GB.CONFIG.card.emotes, b = GB.CONFIG.card.boosts;
    // Their holo strip on the 750 x 1050 art (view/holoStrip.js panel): the whole strip from the badge to its rounded right end (x 152 to
    // 680, `r` 12: that end's corners, round the box's), and `cut` is the Material / Emotion box with its thin edge (x 442 to 677, y 890 to 951, corners r 10), which the light leaves
    // alone. In the art the holo shows round the box as a thin line (above, below and past its right end), so the light follows it there
    // too (Madden, Dec 29: the box's left edge must not be lit; the holo carries the thin edge all the way round).
    const holo = { x: 152, y: 889, w: 528, h: 65, r: 12, cut: { x: 442, y: 890, w: 236, h: 62, r: 10 } };
    if (e && e.s1) e.kinds = e.s1.map(([num, rarity, colour, material, emotion, finish]) => {
      const n = String(num).padStart(4, '0');
      return { id: `emote-${n}`, num, name: `${colour} ${emotion}`, slot: `cardEmote${n}`, series: e.series, rarity, colour, material, emotion, finish, holoY: 888, holo };
    });
    ((e && e.kinds) || []).forEach(k => { k.points = 0; k.emote = true; k.rarityLabel = GB.CONFIG.card.rarities[k.rarity].label; });
    // the other looks-only series: the same as the emote cards (their art has the same holo strip), each kind knowing its series
    (GB.CONFIG.card.series || []).forEach(sr => (sr.kinds || []).forEach(k => {
      Object.assign(k, { points: 0, looks: sr.id, series: sr.series, holoY: 888, holo });
      k.rarityLabel = GB.CONFIG.card.rarities[k.rarity].label;
    }));
    ((b && b.kinds) || []).forEach(k => { k.points = 0; k.boost = true; k.rarity = GB.CONFIG.card.rarities[k.rarity] ? k.rarity : 'common'; k.rarityLabel = GB.CONFIG.card.rarities[k.rarity].label; k.holo = holo; });
  })();

  // The theme store's ids. storeId: a tile's id (its own `theme`, else collection/item). The app looks by id and back: 'blinko/legacy' is
  // Blinko's own look ('legacy'), 'trip-sheet/liquidity' is Trip Sheet's ('liquidity'). lookOf(id) is null for anything that is not an app look.
  GB.ThemeIds = Object.freeze({
    storeId: (c, it) => it.theme || c.id + '/' + it.id,
    LOOKS: Object.freeze({ legacy: 'blinko/legacy', liquidity: 'trip-sheet/liquidity' }),
    lookId: look => (look === 'liquidity' ? 'trip-sheet/liquidity' : 'blinko/legacy'),
    lookOf: id => (id === 'blinko/legacy' ? 'legacy' : id === 'trip-sheet/liquidity' ? 'liquidity' : null),
  });

  GB.STATE = Object.freeze({ MENU: 'menu', PLAY: 'play', OUTRO: 'outro', END: 'end' });   // OUTRO: the zoom-in after losing
})(globalThis.GBlinko = globalThis.GBlinko || {});
