/**
 * Decides which animation clip the character plays and keeps it going: standing, walking (flipped
 * for direction), turning round through the front, reaching for a falling ball, and holding the ball
 * up to celebrate a win. It drives a Phaser sprite but never changes game state. New moves are added
 * here (and as clips in the theme), so the sprite and shadow code in HeroView stays untouched.
 */
(function (GB) {
  'use strict';

  class HeroAnimator {
    /** sprite = the Phaser sprite to animate, hero = the simulation Hero, theme = has animations.hero */
    constructor(scene, sprite, hero, theme) {
      this.scene = scene;
      this.sprite = sprite;
      this.hero = hero;
      this.theme = theme;
      this.def = theme.animations.hero;
      this.clip = null;
      this.facing = hero.dir;      // which way the walk pose faces (+1 right, -1 left)
      this.turn = null;            // while turning round: { stage: 'out' | 'in', until, newDir }
      this.reachFlip = false;
      this.lastBallAt = -1e9;      // when a ball last made her reach (for the linger)
      this.setClip('idle');
    }

    /** Switch clip. It only restarts when the clip changes (or restart is true), so it never stutters. */
    setClip(name, restart = false) {
      if ((this.clip === name && !restart) || !this.def.clips[name]) return;
      this.clip = name;
      this.sprite.play(`${GB.heroAnimKey(this.theme)}/${name}`, true);
    }

    clipMs(name) {
      const c = this.def.clips[name];
      return ((c.end - c.start + 1) / c.fps) * 1000;
    }

    /** The nearest falling ball above her, if any: it decides whether she reaches and which arm goes up. */
    fallingBall(balls) {
      const h = this.hero, pose = GB.CONFIG.pose;
      let best = null;
      balls.forEach(b => {
        if (b.resting || b.vy <= 0 || Math.abs(b.x - h.x) >= pose.reachSide || h.y - b.y <= 0 || h.y - b.y >= pose.reachAbove) return;
        if (!best || h.y - b.y < h.y - best.y) best = b;
      });
      return best;
    }

    /** Call once per frame. */
    update(world) {
      const now = this.scene.time.now, dir = this.hero.dir, clips = this.def.clips;

      if (world.status === 'won') {        // celebrate: facing front, ball held up
        this.turn = null; this.facing = dir;
        this.setClip('reach'); this.sprite.setFlipX(false);
        return;
      }
      if (world.status !== 'playing') {    // lost, or between rounds: standing, facing forward
        this.turn = null; this.facing = dir;
        this.setClip('idle'); this.sprite.setFlipX(false);
        return;
      }

      // A character with a front-facing start (Rex): on the home screen he stands level, facing front and blinking, instead of walking on the spot.
      // When the round starts he slides off still facing front, and turns into his walk only when he reaches the first rope, so there is no
      // half-finished walk or early turn at the start.
      if (this.def.frontStart && this.scene.state !== undefined) {
        if (this.scene.state !== GB.STATE.PLAY) {
          this.turn = null; this.facing = dir; this.standing = true;
          this.setClip('idle'); this.sprite.setFlipX(false);
          return;
        }
        if (this.standing) { this.standing = false; this.turn = { stage: 'front', newDir: dir }; this.facing = dir; }
      }

      const ball = this.fallingBall(world.balls), pose = GB.CONFIG.pose;
      if (ball) this.lastBallAt = now;
      if (ball || (this.clip === 'reach' && now - this.lastBallAt < pose.reachLingerMs)) {
        // Arm up early so it is raised by the time the ball arrives, and held a moment after.
        // The art has her left arm up; she switches arms only when the ball is clearly on the other side.
        this.turn = null; this.facing = dir;
        if (ball) {
          const off = ball.x - this.hero.x;
          if (this.clip !== 'reach') this.reachFlip = off > 0;
          else if (this.reachFlip && off < -pose.flipDeadZone) this.reachFlip = false;
          else if (!this.reachFlip && off > pose.flipDeadZone) this.reachFlip = true;
        }
        this.setClip('reach'); this.sprite.setFlipX(this.reachFlip);
        return;
      }

      // Turning round: side-on -> front-on -> side-on the other way, instead of snapping across.
      // It starts a little before the edge, so he is facing front just as he reaches it and then pushes off the ropes, instead of turning after he has already left.
      if (!this.turn && clips.turnOut && clips.turnIn) {
        const { speed, edgeMargin } = GB.CONFIG.hero, h = this.hero;
        const toEdge = dir > 0 ? GB.CONFIG.width - edgeMargin - h.x : h.x - edgeMargin;
        const lead = speed * this.clipMs('turnOut') / 1000 * 0.9;
        if (dir !== this.facing) {
          this.turn = { stage: 'out', until: now + this.clipMs('turnOut'), newDir: dir };
          this.setClip('turnOut', true);
        } else if (toEdge <= lead) {
          this.turn = { stage: 'out', until: now + this.clipMs('turnOut'), newDir: -dir };
          this.setClip('turnOut', true);
        }
      }
      if (this.turn) {
        if (this.turn.stage === 'front') {
          this.setClip('idle'); this.sprite.setFlipX(false);
          if (dir !== this.turn.newDir) { this.turn = { stage: 'in', until: now + this.clipMs('turnIn'), newDir: dir }; this.setClip('turnIn', true); }
        } else if (this.turn.stage === 'out') {
          this.sprite.setFlipX(this.facing < 0);
          if (now >= this.turn.until) {
            this.turn = { stage: 'in', until: now + this.clipMs('turnIn'), newDir: dir };
            this.setClip('turnIn', true);
          }
        } else {
          this.sprite.setFlipX(this.turn.newDir < 0);
          if (now >= this.turn.until) { this.facing = this.turn.newDir; this.turn = null; this.setClip('move', true); }
        }
        return;
      }
      this.facing = dir;
      this.setClip('move');
      this.sprite.setFlipX(dir < 0);
    }

    /** Where collected things fly to: her raised hand while reaching, otherwise her body. Returns {x, y}. */
    catchPoint() {
      const s = this.sprite, a = this.def;
      if (!a.hand || this.clip !== 'reach') return s;
      const k = a.displaySize / a.frameWidth;
      return { x: s.x + (s.flipX ? -a.hand.x : a.hand.x) * k, y: s.y + a.hand.y * k };
    }
  }

  GB.HeroAnimator = HeroAnimator;
})(globalThis.GBlinko = globalThis.GBlinko || {});
