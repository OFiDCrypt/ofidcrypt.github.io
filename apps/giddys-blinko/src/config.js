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

  GB.VERSION = '0.9.0';

  GB.CONFIG = {
    width,
    height,

    step: 1 / 120,           // fixed physics step in seconds
    maxFrameTime: 0.1,       // longest frame the loop will catch up on (tab switch, lag spike)
    replay: { maxDrops: 2000, maxSeconds: 600 },

    rules: { ballsToWin: 30, maxLost: 10 },   // balls from the sky and from crates all count; placeholders, see difficulty

    layout: {
      skyHeight: height / 4,   // top quarter: the touch area that drops balls
      groundHeight: 40,
      dropMargin: 14,          // keeps a dropped ball inside the sky zone
    },

    input: { startGuardMs: 300, endGuardMs: 500 },
    storage: { bestTimeKey: 'bd_best', cardsKey: 'gb_cards', settingsKey: 'gb_settings', resultsKey: 'gb_results' },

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

    bar: { length: 90, thickness: 12, halfReach: 39, restitution: 1.8 },

    // edgeAccel / centerAccel are in pixels per second squared.
    platform: { fastRestitution: 1.55, settleRestitution: 1, settleSpeed: 50, restVy: 40, edgeAccel: 54, centerAccel: 1.8 },

    spike: { size: 32, popRadius: 26, rotationSpeed: 2, edgeMargin: 30 },

    // Art sizes in game pixels. Platform images carry a glow margin, so they are drawn slightly larger than the shelf.
    art: {
      platformScaleX: 480 / 440, platformScaleY: 96 / 56, heroSize: 52, baseSize: 40,
      // One soft shadow shared by every character; a theme can override it with its own images.shadow.
      shadow: { path: 'assets/shared/shadow.png', width: 46, height: 14, alpha: 0.35, groundOffset: 3 },
    },

    // After the zoomed game-over screen, a tap can show the full results panel (true) or go straight to the menu (false).
    // Hands-off timing: the zoomed screen moves on to the results by itself, then the results return to the menu.
    gameOver: { summaryAfterZoom: true, autoSummarySeconds: 4, autoMenuSeconds: 10 },

    // Player settings (the Settings screen edits these; a host can keep them on a server).
    settingsDefaults: { animatedGameOver: true, motionEffects: true, soundEffects: true, menuSounds: true, sheepSounds: true, volume: 0.65 },

    // How the character's pose changes are paced (view only).
    pose: {
      reachAbove: 215,      // start raising her arm when a falling ball is this far above her (px)
      reachSide: 110,       // ...and within this far to either side
      reachLingerMs: 380,   // keep the arm up this long after the ball has gone, so poses do not flicker
      flipDeadZone: 16,     // a ball must be this far to the other side before she switches arms
    },

    hero: { y: height - 60, speed: 120, edgeMargin: 30, catchRange: 36, catchTopOffset: 10, coinTopOffset: 25 },

    chest: { width: 44, height: 35, triggerX: 34, triggerY: 29, revealDelay: 0.36, respawnSeconds: 10,
      // What a crate gives, and how likely. balls = a burst of the same balls that fall from the sky (they count toward the win).
      outcomes: [{ id: 'balls', weight: 3 }, { id: 'coins', weight: 3 }, { id: 'card', weight: 1 }, { id: 'sheep', weight: 2 }],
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
      mix: { goldBase: 0.15, goldMin: 0.05, goldMax: 0.4, assist: 0.5 },
      // weight = how often a non-rare kind drops. The multicolour EXPB is the ball itself (scoring.ballPoints), not a coin.
      kinds: [
        { id: 'cadg', symbol: 'CADG', name: 'Gold coin', plural: 'Gold coins', slot: 'coinCadg', glow: 0xffc928, points: 100, rare: true },
        { id: 'giddy', symbol: 'GIDDY', name: 'Silver coin', plural: 'Silver coins', slot: 'coinGiddy', glow: 0xe3ebf5, points: 50, weight: 1 },
      ],
    },
    // Sheep: released by a chest. Walks its platform, jumps at random and spins in the air; balls bounce off it.
    // jumpEveryMs is the random wait between jumps. pops: a ball touching it is lost, like a spike (Armoured Bahbreh).
    // Placeholder numbers.
    sheep: {
      max: 3, lifeSeconds: 25, displayScale: 2.3, knockMax: 340,   // knockMax: the fastest a sheep can send a ball (px/s)
      kinds: [
        { id: 'sheep', name: 'Bahbreh', slot: 'sheep', radius: 15, walk: 30, jumpVy: -250, jumpEveryMs: [1200, 3200], spin: 7, bounce: 1.15, weight: 3 },
        { id: 'iron', name: 'Armoured Bahbreh', slot: 'ironSheep', radius: 19, walk: 20, jumpVy: -200, jumpEveryMs: [2000, 4500], spin: 4, bounce: 1.35, pops: true, weight: 1 },
      ],
    },

    // Collectable cards: a chest can drop one. It falls like a coin; collecting it flips the card face up.
    // points = the card's Power for now (placeholder; the server owns the real values).
    card: {
      radius: 20, displayW: 30, displayH: 45, restingFriction: 0.9487, bounce: { minSpeed: 80, damping: 0.3, friction: 0.7 },
      reveal: { x: 305, y: 100, w: 76, h: 114 },
      kinds: [
        { id: 'bahbreh', name: 'Bahbreh', slot: 'cardBahbreh', power: 450, defense: 375, points: 450, weight: 5 },
        { id: 'armoured', name: 'Armoured Bahbreh', slot: 'cardArmoured', power: 900, defense: 750, points: 900, weight: 2 },
        { id: 'laine', name: 'King Laine', slot: 'cardLaine', power: 1000, defense: 1000, points: 1000, weight: 1 },
      ],
    },

    // Splash before the game: the Liquidity brand, then sponsors. Add { name, image } to sponsors later.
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
  GB.CONFIG.audio = { sfxDir: 'assets/audio/sfx/' };   // reserved for recorded effects that replace the made-in-code ones

  // Art every theme uses as it is (a theme may override any of these slots in its own images block).
  GB.sharedImages = Object.freeze({
    coinCadg: 'assets/shared/coins/coin_cadg.png',
    coinGiddy: 'assets/shared/coins/coin_giddy.png',
    cardBahbreh: 'assets/cards/bahbreh.png',
    cardArmoured: 'assets/cards/armoured.png',
    cardLaine: 'assets/cards/laine.png',
    sheep: 'assets/sheep/sheep.png',
    ironSheep: 'assets/sheep/iron_sheep.png',
    chest: 'assets/shared/items/chest_closed.png',
  });

  GB.STATE = Object.freeze({ MENU: 'menu', PLAY: 'play', OUTRO: 'outro', END: 'end' });   // OUTRO: the zoom-in after losing
})(globalThis.GB = globalThis.GB || {});
