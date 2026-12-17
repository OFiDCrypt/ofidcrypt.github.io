/**
 * The whole game simulation for one round, with no drawing and no Phaser.
 * The browser view reads it; the server can load the same file in Node and
 * replay a round from its seed and drop log to check a claimed result.
 *
 * Time only moves when step(dt) is called with the fixed step, so a round is
 * fully decided by (level, seed, list of drops).
 */
(function (GB) {
  'use strict';

  const round2 = v => Math.round(v * 100) / 100;

  class World {
    /** listener(event) receives { type, tick, data, entity } for everything that happens. */
    constructor(level, listener) {
      this.level = level;
      this.listener = listener || null;

      this.platforms = level.platforms.map(def => new GB.Platform(def));
      this.bars = level.bars.map(def => new GB.SpinningBar(def));
      this.spikes = level.spikes.map(def => new GB.SpikeHazard(def));
      this.ground = new GB.Ground();
      this.hero = new GB.Hero();

      this.reset(0);
    }

    reset(seed) {
      this.seed = seed >>> 0;
      this.rng = new GB.Rng(this.seed);
      this.status = 'playing';   // playing | won | lost
      this.tick = 0;
      this.elapsed = 0;
      this.caught = 0;
      this.ballScore = 0;   // points for balls caught: ballPoints each, times the streak multiplier
      this.streak = new GB.StreakTracker();
      this.bestStreak = 0;   // the longest run of quick catches this round
      this.ballsByMultiplier = {};   // balls caught per multiple (1, 2, 3 ...): what the results screen lists
      this.lost = 0;
      this.ballsToWin = GB.CONFIG.rules.ballsToWin;   // moved by chest hits and Bahbreh hits during the round
      this.maxLost = GB.CONFIG.rules.maxLost;
      this.coinCount = 0;
      this.coinsByKind = {};   // coins collected per kind (gold, silver)
      GB.CONFIG.coin.kinds.forEach(k => { this.coinsByKind[k.symbol] = 0; });
      this.nextId = 1;
      this.drops = [];
      this.balls = [];
      this.coins = [];
      this.cards = [];
      this.sheep = [];
      this.cardsCollected = [];   // kind ids, in the order caught
      this.respawns = [];   // chests waiting to come back: { at: tick, home }
      this.chests = this.level.chests.map(def => new GB.Chest(this.nextId++, this.platforms[def.platform], def));

      this.bars.forEach(bar => bar.reset(this.rng.next()));
      this.spikes.forEach(spike => (spike.randomStart ? spike.reset(this.rng.next(), this.rng.next()) : spike.reset()));   // a random-start spike takes two seeded numbers
      this.hero.reset();
    }

    emit(type, data, entity) {
      if (this.listener) this.listener({ type, tick: this.tick, data, entity });
    }

    // ---- player input ----------------------------------------------------

    /** Drop a ball from the sky zone. Returns the ball, or null if the tap was outside the zone or the round is over. */
    drop(x, y) {
      if (this.status !== 'playing' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
      const { layout, width } = GB.CONFIG;
      x = round2(x); y = round2(y);
      if (y > layout.skyHeight) return null;

      // On a tall screen the sky zone reaches above the playfield (y < 0, up to CONFIG.view.maxExtra): a ball dropped from up there simply falls
      // farther. The limit is the same on every device, so a replay agrees; each screen keeps its own top edge in the scene.
      const m = layout.dropMargin, top = m - GB.CONFIG.view.maxExtra;
      this.drops.push({ tick: this.tick, x, y });
      return this.spawnBall(GB.clamp(x, m, width - m), GB.clamp(y, top, layout.skyHeight - m), 0, 0, 'player');
    }

    spawnBall(x, y, vx, vy, source) {
      const ball = new GB.Ball(this.nextId++, x, y, vx, vy);
      this.balls.push(ball);
      this.emit('ball_spawned', { ballId: ball.id, source, x, y }, ball);
      return ball;
    }

    /** Chance that the next chest coin is the rare (gold) kind: base, nudged by how the round is going (see CONFIG.coin.mix). */
    goldChance() {
      const { goldBase, goldMin, goldMax, assist } = GB.CONFIG.coin.mix, { ballsToWin, maxLost } = this;
      const behind = this.lost / maxLost - this.caught / ballsToWin;
      return GB.clamp(goldBase + assist * behind, goldMin, goldMax);
    }

    pickCoinKind() {
      const kinds = GB.CONFIG.coin.kinds, rare = kinds.find(k => k.rare);
      if (rare && this.rng.next() < this.goldChance()) return rare;
      return this.rng.weighted(kinds.filter(k => !k.rare));
    }
    pickCardKind() { return this.rng.weighted(GB.CONFIG.card.kinds); }

    /** A sheep hops out of the chest and onto its platform. At most CONFIG.sheep.max live at once. */
    spawnSheep(chest) {
      const cfg = GB.CONFIG.sheep;
      // A spot can name what it releases (`releases: 'bahteh'`); otherwise the walkers are drawn by weight.
      const kind = chest.def.releases ? cfg.kinds.find(k => k.id === chest.def.releases) : this.rng.weighted(cfg.kinds.filter(k => k.category === 'walker'));
      const platform = this.platforms[chest.def.platform];
      const sheep = kind.category === 'hopper'
        ? new GB.Bahteh(this.nextId++, platform, chest.x, chest.y - 6, kind, this.rng)
        : new GB.Sheep(this.nextId++, platform, chest.x, kind, this.rng);
      this.sheep.push(sheep);
      this.emit('sheep_spawned', { sheepId: sheep.id, kind: kind.id }, sheep);
      while (this.sheep.length > cfg.max) this.removeSheep(this.sheep[0]);
      return sheep;
    }

    removeSheep(sheep) {
      this.remove(this.sheep, sheep);
      this.emit('sheep_left', { sheepId: sheep.id }, sheep);
    }

    stepSheep(dt) {
      for (const sheep of this.sheep.slice()) {
        sheep.update(dt, this.rng, this);
        if (sheep.event) { this.emit(sheep.event, { sheepId: sheep.id, seconds: GB.CONFIG.sheep.kinds.find(k => k === sheep.kind).shakeMs / 1000 }, sheep); sheep.event = null; }
        if (sheep.age > GB.CONFIG.sheep.lifeSeconds) this.removeSheep(sheep);
      }
    }

    spawnCard(x, y, vx, vy, kind) {
      const card = new GB.Card(this.nextId++, x, y, vx, vy, kind || GB.CONFIG.card.kinds[0]);
      this.cards.push(card);
      return card;
    }

    spawnCoin(x, y, vx, vy, kind) {
      const coin = new GB.Coin(this.nextId++, x, y, vx, vy, kind || GB.CONFIG.coin.kinds[0]);
      this.coins.push(coin);
      return coin;
    }

    // ---- stepping --------------------------------------------------------

    /** Menu and end screens: scenery keeps moving, but the round and its tick count do not. */
    stepScenery(dt) {
      this.bars.forEach(bar => bar.update(dt));
      this.spikes.forEach(spike => spike.update(dt));
    }

    step(dt) {
      if (this.status !== 'playing') return;
      this.tick++;
      this.elapsed = this.tick * GB.CONFIG.step;

      const d = GB.Difficulty.at(this);
      this.bars.forEach(bar => { bar.speedScale = d.barSpeed; });
      this.stepScenery(dt);
      this.hero.update(dt);
      this.stepSheep(dt);
      this.stepBalls(dt);
      this.stepCoins(dt);
      this.stepCards(dt);
      GB.separateCollectibles(this.coins.concat(this.cards));
      this.stepChests(dt);
      this.stepRespawns();
      GB.resolveBallPairs(this.balls);
      this.balls.forEach(ball => ball.limitSpeed());   // pair bounces must not exceed the speed cap either
      this.balls.forEach(ball => {   // ball-to-ball pushes must not leave one inside a shelf or a sheep
        if (ball.resting) return;
        this.platforms.forEach(platform => platform.collide(ball, dt));
        this.hitBahbreh(ball);
        this.squeezeFromSheep(ball, dt);
      });
      this.keepBallsInside();
      this.checkEnd();
    }

    stepBalls(dt) {
      for (const ball of this.balls.slice()) {
        ball.update(dt);

        if (ball.resting) {
          if (this.hero.catchesResting(ball)) this.catchBall(ball);
          continue;
        }

        this.bars.forEach(bar => bar.collide(ball));
        this.platforms.forEach(platform => platform.collide(ball, dt));
        if (ball.safeFor > 0) ball.safeFor -= dt;
        const popper = !(ball.safeFor > 0) && this.sheep.find(sheep => sheep.kind.pops && sheep.touches(ball));
        if (popper) {
          if (this.rng.next() < GB.CONFIG.sheep.saveChance) this.saveBall(ball, popper);
          else { this.popBall(ball, popper.kind.id); continue; }
        }
        this.hitBahbreh(ball);   // before the push-out, which would leave it just clear of the wool
        this.squeezeFromSheep(ball, dt);
        ball.limitSpeed();

        if (this.spikes.some(spike => spike.hits(ball))) { this.popBall(ball, 'spike'); continue; }
        this.chests.forEach(chest => { if (chest.touches(ball)) this.openChest(chest, ball); });
        if (this.hero.catchesFalling(ball)) { this.catchBall(ball); continue; }

        this.ground.collide(ball);
      }
    }

    /**
     * Bounce a ball off the sheep, then off the shelves and walls the push may have shoved it into. Two sheep (or a sheep
     * and a wall) can pinch a ball so no single push frees it; after a few tries it is lifted straight up above them all.
     */
    squeezeFromSheep(ball, dt) {
      const solid = this.sheep.filter(sheep => !sheep.kind.pops);
      const { width } = GB.CONFIG;
      const overlapping = () => solid.some(s => GB.len(ball.x - s.x, ball.y - s.y) < s.radius + ball.radius - 0.5) ||
        this.platforms.some(p => GB.len(ball.x - GB.clamp(ball.x, p.left, p.right), ball.y - GB.clamp(ball.y, p.top, p.bottom)) < ball.radius - 0.5);
      ball.x = GB.clamp(ball.x, ball.radius, width - ball.radius);   // first, so the wall cannot shove it into a sheep afterwards
      this.platforms.forEach(platform => platform.collide(ball, dt));
      if (!solid.length) return;
      let touched = false;
      for (let pass = 0; pass < 3; pass++) {
        let hit = false;
        solid.forEach(sheep => { if (sheep.collide(ball)) hit = true; });
        if (!hit) { if (!touched) ball.sheepContact = 0; return; }
        touched = true;
        this.platforms.forEach(platform => platform.collide(ball, dt));
        ball.x = GB.clamp(ball.x, ball.radius, width - ball.radius);
      }
      // Pushed by sheep tick after tick (pinned against a wall or between two sheep): after a third of a second, lift it out.
      ball.sheepContact = (ball.sheepContact || 0) + 1;
      if (ball.sheepContact < 40 && !overlapping()) return;
      ball.sheepContact = 0;
      // Lift it only as far as it takes to sit on top of whatever it overlaps (a big jump would show as the ball teleporting).
      for (let i = 0; i < 4; i++) {
        solid.forEach(s => {
          const min = s.radius + ball.radius, dx = Math.abs(ball.x - s.x);
          if (dx < min && GB.len(ball.x - s.x, ball.y - s.y) < min - 0.5) ball.y = Math.min(ball.y, s.y - Math.sqrt(min * min - dx * dx) - 0.5);
        });
      }
      ball.vy = -180;
      ball.vx = this.rng.between(-60, 60);
    }

    /** Fling a ball high and away from a sheep, and keep it safe from sheep for a moment so it clears the wool. */
    flingUp(ball, sheep) {
      const cfg = GB.CONFIG.sheep;
      ball.vy = -cfg.saveLaunch;
      ball.vx = (ball.x >= sheep.x ? 1 : -1) * this.rng.between(40, 110);
      ball.safeFor = cfg.saveSeconds;   // no teleport: it leaves at speed, and the usual push-out clears it from the wool
    }

    /** An Armoured Bahbreh hit that does not pop: the ball is flung high and away. */
    saveBall(ball, sheep) {
      this.flingUp(ball, sheep);
      this.emit('ball_saved', { ballId: ball.id, by: sheep.kind.id }, ball);
    }

    /**
     * The first touch on a Bahbreh or Bahteh (once per spawned sheep, by any ball) costs the player: one more ball to win and one life
     * fewer. Later touches just bounce. The Armoured Bahbreh already costs by popping balls, so it charges nothing here.
     */
    hitBahbreh(ball) {
      const sheep = this.sheep.find(s => !s.kind.pops && !s.penalised && GB.len(ball.x - s.x, ball.y - s.y) < s.radius + ball.radius + 1);
      if (!sheep) return;
      sheep.penalised = true;
      const { toWin, lives } = sheep.kind.swing || GB.CONFIG.rules.bahbrehSwing;   // a kind can charge more (the Bahteh)
      this.shiftRules(toWin, -lives);
      this.emit('bahbreh_hit', { ballId: ball.id, sheepId: sheep.id, toWin, lives: -lives, ballsToWin: this.ballsToWin, maxLost: this.maxLost }, sheep);
    }

    /** Change the target (ballsToWin += dWin) and the lives allowed (maxLost += dLives), never ending the round by itself. */
    shiftRules(dWin, dLives) {
      const { minToWin } = GB.CONFIG.rules;
      this.ballsToWin = Math.max(this.caught + 1, minToWin, this.ballsToWin + dWin);
      this.maxLost = Math.max(this.lost + 1, this.maxLost + dLives);
    }

    /** Ball-to-ball pushes (a crate's burst piles up) must never move a ball through a side wall or the floor. */
    keepBallsInside() {
      const { width } = GB.CONFIG;
      this.balls.forEach(ball => {
        ball.x = GB.clamp(ball.x, ball.radius, width - ball.radius);
        this.ground.collide(ball);
      });
    }

    stepCoins(dt) {
      for (const coin of this.coins.slice()) {
        coin.update(dt);
        if (this.hero.catchesCoin(coin)) {
          this.remove(this.coins, coin);
          this.coinCount++;
          this.coinsByKind[coin.kind.symbol]++;
          this.emit('coin_collected', { coinId: coin.id, kind: coin.kind.id, symbol: coin.kind.symbol, points: coin.kind.points }, coin);
        }
      }
    }

    stepCards(dt) {
      for (const card of this.cards.slice()) {
        card.update(dt);
        if (!this.hero.catchesCoin(card)) continue;
        this.remove(this.cards, card);
        this.cardsCollected.push(card.kind.id);
        const k = card.kind;
        this.emit('card_collected', { cardId: card.id, card: k.id, name: k.name, power: k.power, defense: k.defense, points: k.points }, card);
      }
    }

    stepChests(dt) {
      for (const chest of this.chests.slice()) {
        if (!chest.update(dt)) continue;
        this.remove(this.chests, chest);
        this.respawns.push({ at: this.tick + Math.ceil(GB.CONFIG.chest.respawnSeconds / GB.CONFIG.step), home: chest.home });
        GB.rewards[chest.outcome].apply(this, chest);
        if (chest.outcome !== 'sheep') {   // a chest with a sheep in it is the bad kind: no bonus
          const rules = GB.CONFIG.rules, { toWin, lives } = chest.outcome === 'coins' ? rules.coinChestSwing : rules.chestSwing;   // a coin chest helps more
          this.shiftRules(-toWin, lives);
          this.emit('chest_bonus', { chestId: chest.id, toWin: -toWin, lives, ballsToWin: this.ballsToWin, maxLost: this.maxLost }, chest);
        }
        this.emit('chest_revealed', { chestId: chest.id, outcome: chest.outcome }, chest);
      }
    }

    /** True if a spot (a level chest definition) cannot take a chest right now: a chest is already there, or any Bahbreh (walker or hopper) is on its platform, or is hopping onto it (never two on one platform). */
    spotTaken(def) {
      const platform = this.platforms[def.platform], x = platform.x + def.offsetX;
      return this.chests.some(c => c.platform === platform && Math.abs(c.x - x) < GB.CONFIG.chest.width)
        || this.sheep.some(s => s.platform === platform);
    }

    /** A chest that burst open comes back after CONFIG.chest.respawnSeconds: at its home spot if that is free; if the timer has run out and the home spot is blocked, on the first free spare spot (level.spareChests, a backup only); otherwise it waits. */
    stepRespawns() {
      if (!this.respawns.length) return;
      for (const entry of this.respawns.slice()) {
        if (entry.at > this.tick) continue;
        const spot = [entry.home, ...(this.level.spareChests || [])].find(def => !this.spotTaken(def));
        if (!spot) continue;
        this.remove(this.respawns, entry);
        const chest = new GB.Chest(this.nextId++, this.platforms[spot.platform], spot, entry.home);
        this.chests.push(chest);
        this.emit('chest_respawned', { chestId: chest.id, spare: spot !== entry.home }, chest);
      }
    }

    /** `ball` is the ball that hit it. If a sheep is inside, that ball is bounced up off the chest so it is not dropped onto the sheep. */
    openChest(chest, ball) {
      const d = GB.Difficulty.at(this);
      const odds = GB.CONFIG.chest.outcomes.map(o => ({ id: o.id, weight: o.weight * (o.id === 'sheep' ? d.sheepWeight : 1) }));
      chest.open(this.rng.weighted(odds).id);
      // A sheep inside: the ball bounces up off the lid, and the chest shakes for longer (the sheep is trying to get out) before it bursts.
      if (chest.outcome === 'sheep') {
        chest.timer = GB.CONFIG.chest.sheepRevealDelay;
        if (ball) { this.flingUp(ball, chest); this.emit('ball_saved', { ballId: ball.id, by: 'chest' }, ball); }
      }
      this.emit('chest_opening', { chestId: chest.id, shaking: chest.outcome === 'sheep' }, chest);
    }

    catchBall(ball) {
      this.remove(this.balls, ball);
      this.caught++;
      const streak = this.streak.hit(this.tick * GB.CONFIG.step), multiplier = this.streak.multiplier(streak), points = GB.CONFIG.scoring.ballPoints * multiplier;
      this.ballScore += points;
      this.bestStreak = Math.max(this.bestStreak, streak);
      this.ballsByMultiplier[multiplier] = (this.ballsByMultiplier[multiplier] || 0) + 1;
      this.emit('ball_caught', { ballId: ball.id, caught: this.caught, streak, multiplier, points }, ball);
    }

    popBall(ball, by) {
      this.remove(this.balls, ball);
      this.lost++;
      this.emit('ball_popped', { ballId: ball.id, lost: this.lost, by }, ball);
    }

    remove(list, item) {
      const i = list.indexOf(item);
      if (i >= 0) list.splice(i, 1);
    }

    checkEnd() {
      const { ballsToWin, maxLost } = this;
      if (this.caught >= ballsToWin) this.status = 'won';
      else if (this.lost >= maxLost) this.status = 'lost';
      else return;
      this.emit('round_ended', this.summary());
    }

    // Scoring lives in sim/scoring.js; these keep the World's public API short.
    ballPoints() { return GB.Scoring.ballPoints(this); }
    coinPoints() { return GB.Scoring.coinPoints(this); }
    cardPoints() { return GB.Scoring.cardPoints(this); }
    timeBonus() { return GB.Scoring.timeBonus(this); }
    points() { return GB.Scoring.total(this); }

    /** Everything a server needs to check a round: outcome plus the seed and drop log to replay it. */
    summary() {
      return {
        status: this.status,
        caught: this.caught,
        lost: this.lost,
        ballsToWin: this.ballsToWin,
        maxLost: this.maxLost,
        coins: this.coinCount,
        coinsByKind: Object.assign({}, this.coinsByKind),
        cards: this.cardsCollected.slice(),
        coinPoints: this.coinPoints(),
        ballPoints: this.ballPoints(),
        bestStreak: this.bestStreak,
        cardPoints: this.cardPoints(),
        timeBonus: this.timeBonus(),
        points: this.points(),
        ticks: this.tick,
        elapsed: this.elapsed,
        replay: {
          gameVersion: GB.VERSION,
          levelId: this.level.id,
          levelVersion: this.level.version,
          seed: this.seed,
          drops: this.drops.slice(),
        },
      };
    }
  }

  GB.World = World;
})(globalThis.GBlinko = globalThis.GBlinko || {});
