/**
 * Sound effects, made on the spot with the browser's Web Audio (no sound files to load or swap).
 * It only listens: the game's rules never depend on it. Every call does nothing when sound is off,
 * the browser has no Web Audio, or the phone has not been touched yet (phones keep audio locked until a tap).
 *
 * Effects play through a bus (fx) that a voice clip can duck under itself (duck, clip, loadClip: the gifted card reveal's voice line).
 * Sounds: coin (a rising ladder that rolls over when coins come quickly, gold rings brighter than silver),
 * ball (a fun sparkly chime), pop (a pluck and a puff), baa (a sheep bleat), card.
 * Settings used: soundEffects (on/off; the Settings screen's one switch for every effect, which also sets menuSounds and sheepSounds), volume (0..1).
 */
(function (GB) {
  'use strict';

  const PENTATONIC = [0, 2, 4, 7, 9];   // notes that always sound happy together

  /** Semitones above the base note for the nth coin in a quick run. After two octaves it rolls over to the bottom again. */
  function comboSemitones(index) {
    const n = ((index % 10) + 10) % 10;
    return PENTATONIC[n % 5] + 12 * Math.floor(n / 5);
  }

  class Sound {
    /** getSettings() returns the live settings object, so changes in the Settings screen apply at once. */
    constructor(getSettings) {
      this.getSettings = getSettings || (() => ({}));
      this.ctx = null;
      this.master = null;
      this.coinRun = 0;          // how many coins in the current quick run
      this.lastCoinAt = -99;     // audio-clock time of the last coin
      this.lastBallAt = -99;
      this.ballRun = 0;
      this.lastBaaAt = -99;
    }

    get supported() { return typeof globalThis.AudioContext === 'function' || typeof globalThis.webkitAudioContext === 'function'; }

    get enabled() { return this.getSettings().soundEffects !== false; }

    /** Menu sounds (button taps, swipes, card flips) have their own switch on top of the main one. */
    get menuEnabled() { return this.getSettings().menuSounds !== false; }

    get volume() { const v = this.getSettings().volume; return typeof v === 'number' ? GB.clamp(v, 0, 1) : 0.65; }

    /** Call from a tap or touch: browsers only allow sound to start after one. Safe to call again and again. */
    unlock() {
      if (!this.supported) return;
      try {
        if (!this.ctx) {
          const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
          this.ctx = new Ctx();
          this.master = this.ctx.createGain();
          this.master.connect(this.ctx.destination);
          this.fx = this.ctx.createGain();   // every effect goes through here, so a voice clip can turn them down (duck)
          this.fx.connect(this.master);
        }
        if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
      } catch (e) { this.ctx = null; }
    }

    /** The audio clock when sound can play now, or null when it cannot. */
    now() {
      if (!this.enabled || !this.ctx || this.ctx.state === 'closed') return null;
      this.master.gain.value = this.volume;
      return this.ctx.currentTime;
    }

    // ---- building blocks --------------------------------------------------

    tone({ type = 'sine', freq, to, at, dur, gain = 0.3, attack = 0.005 }) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, at);
      if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(gain, at + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); g.connect(this.fx || this.master);
      o.start(at); o.stop(at + dur + 0.02);
    }

    /** Clapping: lots of short, bright noise pops at random, most of them in the middle of the `dur` seconds, so it swells and dies away like a small crowd. */
    applause(at, dur = 1.4) {
      const count = Math.round(34 + dur * 14);
      for (let i = 0; i < count; i++) {
        const when = at + dur * (Math.random() + Math.random()) / 2;
        this.noise({ at: when, dur: 0.03 + Math.random() * 0.03, gain: 0.1 + Math.random() * 0.14, from: 1600 + Math.random() * 2200, to: 900 });
      }
    }

    /** One hit of a wooden xylophone bar: a short ringing note with its bar overtones (about 3x and 6x the pitch) that die away quickly, and a tiny mallet click. */
    xylo({ freq, at, gain = 0.26 }) {
      this.tone({ type: 'sine', freq, at, dur: 0.42, gain, attack: 0.002 });
      this.tone({ type: 'sine', freq: freq * 3, at, dur: 0.14, gain: gain * 0.45, attack: 0.002 });
      this.tone({ type: 'sine', freq: freq * 6, at, dur: 0.06, gain: gain * 0.16, attack: 0.002 });
      this.noise({ at, dur: 0.012, gain: gain * 0.25, from: 4500, to: 2500 });
    }

    noise({ at, dur, gain = 0.25, from = 3000, to = 600 }) {
      const c = this.ctx, len = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + dur);
      g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      src.connect(f); f.connect(g); g.connect(this.fx || this.master);
      src.start(at);
    }

    // ---- voice clips (recorded files, e.g. assets/audio/voice/) -----------

    /** Fetches and decodes a clip once; resolves to an AudioBuffer, or null when it cannot (no sound, no file, a format the phone can't play). */
    loadClip(url) {
      if (!this.ctx || !url || typeof fetch !== 'function') return Promise.resolve(null);
      this.clips = this.clips || new Map();
      if (!this.clips.has(url)) {
        this.clips.set(url, fetch(url).then(r => (r.ok ? r.arrayBuffer() : null))
          .then(b => (b ? new Promise((ok, no) => this.ctx.decodeAudioData(b, ok, no)) : null)).catch(() => null));
      }
      return this.clips.get(url);
    }

    /** Plays a decoded clip at audio time `at` (straight to the master volume, not ducked). Returns its source, so it can be stopped, or null. */
    clip(buffer, at, gain = 1) {
      if (!buffer || !this.ctx) return null;
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = buffer; g.gain.value = gain;
      src.connect(g); g.connect(this.master);
      src.start(at);
      return src;
    }

    /** Turns the effects down to `level` from `at` for `dur` seconds, with short fades (a voice line speaking over them). */
    duck(at, dur, level = 0.45) {
      if (!this.fx) return;
      const g = this.fx.gain;
      g.cancelScheduledValues(at);
      g.setValueAtTime(1, at); g.linearRampToValueAtTime(level, at + 0.15);
      g.setValueAtTime(level, at + Math.max(0.15, dur - 0.25)); g.linearRampToValueAtTime(1, at + dur);
    }

    /** Lifts any duck at once (a skipped reveal stops its voice). */
    unduck() {
      if (!this.fx || !this.ctx) return;
      const t = this.ctx.currentTime;
      this.fx.gain.cancelScheduledValues(t); this.fx.gain.setValueAtTime(1, t);
    }

    // ---- Playing: dropping and catching ---------------------------

    /** A soft tap on the sky: a short, quiet blip so a drop feels answered without getting in the way. */
    tap() {
      const t = this.now(); if (t === null) return;
      this.tone({ type: 'sine', freq: 760, to: 520, at: t, dur: 0.06, gain: 0.1, attack: 0.002 });
    }

    /**
     * A streak catches fire: a whoosh as the flame catches (noise sweeping up), a campfire crackle (lots of tiny random ticks that thin out) and a bright
     * two-note chime on top so it still feels like a celebration. `level` 0 is the start of a streak (2x); 1, 2, 3 are the bigger multiples (3x, 4x, 5x):
     * a lower, longer whoosh and more crackle each time, so the fire sounds like it is building. Quiet and short, since streaks come often.
     */
    streakStart(level = 0) {
      const t = this.now(); if (t === null) return;
      const lv = GB.clamp(level, 0, 3), len = 0.6 + 0.1 * lv;
      this.noise({ at: t, dur: len * 0.8, gain: 0.2 + 0.03 * lv, from: 500 - 60 * lv, to: 3600 });   // whoosh: the flame catches
      this.tone({ type: 'sawtooth', freq: 90 - 8 * lv, to: 55, at: t, dur: len * 0.7, gain: 0.07 + 0.015 * lv, attack: 0.04 });   // the low roar under it
      const ticks = 18 + 8 * lv;
      for (let i = 0; i < ticks; i++) {   // the crackle: most of the ticks early, fewer later, each a different brightness
        const at = t + 0.04 + Math.pow(Math.random(), 1.6) * len;
        this.noise({ at, dur: 0.006 + Math.random() * 0.012, gain: (0.1 + Math.random() * 0.16) * (1 - (at - t) / (len + 0.1)), from: 2500 + Math.random() * 4500, to: 1800 });
      }
      const f = 660 * Math.pow(2, lv / 12 * 2);
      this.tone({ type: 'triangle', freq: f, at: t + 0.05, dur: 0.18, gain: 0.16 });
      this.tone({ type: 'triangle', freq: f * 1.5, at: t + 0.14, dur: 0.32, gain: 0.15 });
      this.tone({ type: 'sine', freq: f * 3, at: t + 0.14, dur: 0.22, gain: 0.05 });
    }

    /** A bouncy ball (EXPB): a bright two-step chime with a sparkle, a little higher for each quick catch in a row. */
    ball() {
      const t = this.now(); if (t === null) return;
      // Quick catches climb a happy ladder and roll over to the bottom after two octaves; a pause of BALL_GAP seconds starts again low.
      this.ballRun = t - this.lastBallAt < Sound.BALL_GAP ? this.ballRun + 1 : 0;
      this.lastBallAt = t;
      const f = 523 * Math.pow(2, comboSemitones(this.ballRun) / 12);
      this.tone({ type: 'sine', freq: f, to: f * 1.5, at: t, dur: 0.14, gain: 0.3 });
      this.tone({ type: 'triangle', freq: f * 2, at: t + 0.07, dur: 0.22, gain: 0.22 });
      this.tone({ type: 'sine', freq: f * 3, at: t + 0.13, dur: 0.2, gain: 0.1 });
    }

    /**
     * A coin: "cha-ching!" like a till. The first coin of a run gets the "cha" (a short metallic clack) and every coin gets the
     * "ching" (a bright bell). Coins that come within 0.8 s climb a happy ladder, rolling over after two octaves, and skip the
     * clack so a handful sounds like a shower of bells, not a wall of noise. Gold rings longer and brighter than silver.
     */
    coin(gold) {
      const t = this.now(); if (t === null) return;
      const first = t - this.lastCoinAt >= 0.8;
      this.coinRun = first ? 0 : this.coinRun + 1;
      this.lastCoinAt = t;
      const f = (gold ? 1760 : 1480) * Math.pow(2, comboSemitones(this.coinRun) / 12) / 2;
      const at = first ? t + 0.07 : t;
      if (first) {
        this.noise({ at: t, dur: 0.05, gain: 0.22, from: 6000, to: 2500 });
        this.tone({ type: 'square', freq: 330, to: 220, at: t, dur: 0.06, gain: 0.1, attack: 0.002 });
      }
      const ring = gold ? 0.7 : 0.4;
      this.tone({ type: 'sine', freq: f, at, dur: ring, gain: 0.26, attack: 0.002 });          // the bell
      this.tone({ type: 'sine', freq: f * 2.76, at, dur: ring * 0.45, gain: 0.12, attack: 0.002 });   // bell overtones are not whole multiples
      this.tone({ type: 'sine', freq: f * 5.4, at, dur: ring * 0.2, gain: 0.05, attack: 0.002 });
      if (gold) this.tone({ type: 'triangle', freq: f * 1.5, at: at + 0.06, dur: 0.5, gain: 0.1 });   // a second bell for gold
    }

    /** A card flip: a rising shimmer (a little louder than it was, so the reveal is heard). */
    card() {
      const t = this.now(); if (t === null) return;
      [0, 4, 7, 12].forEach((s, i) => this.tone({ type: 'sine', freq: 660 * Math.pow(2, s / 12), at: t + i * 0.07, dur: 0.3, gain: 0.26 }));
    }

    /**
     * The reveal fanfare on the end-of-game card screen (not for the small reveal in the corner during a round): a run of wooden xylophone notes that goes up
     * and lands on a chord. Common: three notes. Uncommon: a seven-note run and a two-note finish. Rare: an eleven-note run, a four-note chord, a warm swell and a
     * long glitter. A card you did not own before (`isNew`) also gets applause after the run, longer for a rarer card.
     */
    cardFlare(rarity, isNew = false) {
      const t = this.now(); if (t === null) return;
      const hz = semis => 523.25 * Math.pow(2, semis / 12);   // C5 and up
      const run = (steps, gap, from, gain) => steps.forEach((s, i) => this.xylo({ freq: hz(s), at: t + from + i * gap, gain }));
      let end;
      if (rarity === 'common') {
        run([0, 4, 7], 0.09, 0.25, 0.28);
        end = 0.25 + 0.27 + 0.3;
      } else if (rarity === 'uncommon') {
        run([0, 2, 4, 7, 9, 12, 16], 0.085, 0.25, 0.3);
        run([19, 24], 0.1, 0.25 + 7 * 0.085 + 0.05, 0.3);   // the finish
        this.noise({ at: t + 0.95, dur: 0.45, gain: 0.05, from: 9000, to: 5000 });
        end = 1.2;
      } else {
        run([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], 0.065, 0.25, 0.32);
        [12, 16, 19, 24].forEach(s => this.xylo({ freq: hz(s), at: t + 0.25 + 11 * 0.065 + 0.08, gain: 0.3 }));   // the chord
        [0, 7, 12].forEach(s => this.tone({ type: 'sine', freq: 165 * Math.pow(2, s / 12), at: t + 0.9, dur: 1.4, gain: 0.16, attack: 0.08 }));   // a warm swell underneath
        this.noise({ at: t + 1.1, dur: 1.2, gain: 0.08, from: 10000, to: 4000 });   // a long glitter
        end = 1.3;
      }
      if (isNew) this.applause(t + end - 0.1, rarity === 'rare' ? 1.9 : rarity === 'uncommon' ? 1.4 : 1.1);
    }

    /** A popped ball: a short falling pluck and a puff of air. */
    pop() {
      const t = this.now(); if (t === null) return;
      this.tone({ type: 'sine', freq: 520, to: 90, at: t, dur: 0.16, gain: 0.4 });
      this.noise({ at: t, dur: 0.12, gain: 0.3, from: 4000, to: 800 });
    }

    // ---- Chests ---------------------------------------------------

    /** A chest rattling with a sheep trying to get out: quick knocks for `seconds`. */
    rattle(seconds = 0.9) {
      const t = this.now(); if (t === null) return;
      for (let i = 0; i * 0.11 < seconds; i++) this.tone({ type: 'square', freq: i % 2 ? 150 : 190, to: 90, at: t + i * 0.11, dur: 0.07, gain: 0.09, attack: 0.002 });
    }

    /** A cartoon puff of smoke: a soft burst of air with a little pop. */
    poof() {
      const t = this.now(); if (t === null) return;
      this.noise({ at: t, dur: 0.28, gain: 0.3, from: 2500, to: 500 });
      this.tone({ type: 'sine', freq: 300, to: 120, at: t, dur: 0.12, gain: 0.2 });
    }

    /** A chest with something good in it: a magical harp sweep up, then a twinkle that hangs in the air. */
    magic() {
      const t = this.now(); if (t === null) return;
      [0, 4, 7, 11, 14, 19, 23].forEach((s, i) => this.tone({ type: 'sine', freq: 440 * Math.pow(2, s / 12), at: t + i * 0.055, dur: 0.45, gain: 0.17 }));
      [24, 28, 31].forEach((s, i) => this.tone({ type: 'triangle', freq: 440 * Math.pow(2, s / 12), at: t + 0.4 + i * 0.09, dur: 0.5, gain: 0.1 }));
      this.noise({ at: t + 0.3, dur: 0.5, gain: 0.05, from: 9000, to: 5000 });   // a glittery breath
    }

    /** A chest with a bad guy in it: a silly "dun-dun-DUUUN", low and wobbly, with a crash on the last note. */
    doom() {
      const t = this.now(); if (t === null) return;
      [[110, 0, 0.22], [98, 0.28, 0.22], [82.4, 0.56, 0.9]].forEach(([f, at, dur], i) => {
        this.tone({ type: 'sawtooth', freq: f, to: i === 2 ? f * 0.92 : undefined, at: t + at, dur, gain: i === 2 ? 0.34 : 0.26, attack: 0.02 });
        this.tone({ type: 'square', freq: f * 2.005, at: t + at, dur, gain: 0.06, attack: 0.02 });
      });
      this.noise({ at: t + 0.56, dur: 0.7, gain: 0.2, from: 6000, to: 1500 });
    }

    // ---- Sheep ----------------------------------------------------

    /**
     * A sheep bleat, a nasal "meh-eh-eh-eh": a buzzy voice that starts high and slides down, with a fast wobble in both pitch and
     * loudness (the bleat's stutter), shaped by three narrow vowel filters, with a tiny "b" puff at the start.
     * pitch < 1 is deeper (armoured). minGap = least seconds since the last bleat. Returns true when it played.
     */
    baa(pitch = 1, minGap = 0.6) {
      if (this.getSettings().sheepSounds === false) return false;
      const t = this.now(); if (t === null) return false;
      if (t - this.lastBaaAt < minGap) return false;   // two sheep (or a fast tapper) never bleat on top of each other
      this.lastBaaAt = t;
      const c = this.ctx, f0 = 330 * pitch, dur = 0.8;
      const o = c.createOscillator(), vib = c.createOscillator(), vibDepth = c.createGain();
      const trem = c.createOscillator(), tremDepth = c.createGain(), voice = c.createGain(), out = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0 * 1.3, t);
      o.frequency.exponentialRampToValueAtTime(f0, t + 0.09);
      o.frequency.linearRampToValueAtTime(f0 * 0.86, t + dur);
      vib.frequency.value = 31; vibDepth.gain.value = f0 * 0.07;   // pitch wobble
      vib.connect(vibDepth); vibDepth.connect(o.frequency);
      voice.gain.value = 0.55;                                      // loudness wobble: the gain swings 0.55 +- 0.4
      trem.frequency.value = 31; tremDepth.gain.value = 0.4;
      trem.connect(tremDepth); tremDepth.connect(voice.gain);
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.9, t + 0.04);
      out.gain.setValueAtTime(0.9, t + dur * 0.55);
      out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(voice);
      [[650, 1, 9], [1200, 0.7, 9], [2500, 0.3, 10]].forEach(([freq, level, q]) => {
        const f = c.createBiquadFilter(), lv = c.createGain();
        f.type = 'bandpass'; f.frequency.value = freq * (0.92 + pitch * 0.08); f.Q.value = q; lv.gain.value = level;
        voice.connect(f); f.connect(lv); lv.connect(out);
      });
      out.connect(this.master);
      o.start(t); vib.start(t); trem.start(t);
      [o, vib, trem].forEach(n => n.stop(t + dur + 0.05));
      this.noise({ at: t, dur: 0.04, gain: 0.12, from: 900, to: 300 });
      return true;
    }

    // ---- Lives ----------------------------------------------------

    /** An extra life: the little rising "1-up" jingle (bright, square-ish), then a sparkle. */
    lifeUp() {
      const t = this.now(); if (t === null) return;
      [0, 4, 7, 12, 16, 19].forEach((n, i) => this.tone({ type: 'square', freq: 659 * Math.pow(2, n / 12), at: t + i * 0.075, dur: 0.11, gain: 0.1, attack: 0.003 }));
      this.tone({ type: 'sine', freq: 2637, at: t + 0.45, dur: 0.35, gain: 0.1 });
    }

    /** A lost life: a glassy crack, then a heavy falling "bwomp". */
    lifeLoss() {
      const t = this.now(); if (t === null) return;
      this.noise({ at: t, dur: 0.07, gain: 0.25, from: 7000, to: 3000 });   // the crack
      this.tone({ type: 'sawtooth', freq: 330, to: 70, at: t + 0.04, dur: 0.45, gain: 0.22, attack: 0.01 });
      this.tone({ type: 'sine', freq: 165, to: 50, at: t + 0.1, dur: 0.4, gain: 0.25 });
    }

    // ---- End of a round -------------------------------------------

    /** A round won: a quick rising fanfare. */
    win() {
      const t = this.now(); if (t === null) return;
      [0, 4, 7, 12, 16].forEach((s, i) => this.tone({ type: 'triangle', freq: 523 * Math.pow(2, s / 12), at: t + i * 0.1, dur: i === 4 ? 0.7 : 0.2, gain: 0.22 }));
      this.tone({ type: 'sine', freq: 1046, at: t + 0.4, dur: 0.7, gain: 0.12 });
    }

    /** A round lost: a gentle, slightly comical sad slide down ("wah wah wah"). */
    lose() {
      const t = this.now(); if (t === null) return;
      [[392, 0], [349, 0.28], [330, 0.56]].forEach(([f, at]) => this.tone({ type: 'sawtooth', freq: f, to: f * 0.97, at: t + at, dur: 0.26, gain: 0.14, attack: 0.02 }));
      this.tone({ type: 'sawtooth', freq: 294, to: 220, at: t + 0.84, dur: 0.7, gain: 0.16, attack: 0.03 });
    }

    // ---- Menus (their own switch) ---------------------------------

    /** A button press in a menu: a small, clean tick. */
    click(soft = 1) {   // soft: 1 = the normal tick, lower = fainter (a finger resting on a slide knob)
      if (!this.menuEnabled) return;
      this.unlock();
      const t = this.now(); if (t === null) return;
      this.tone({ type: 'triangle', freq: 880, to: 660, at: t, dur: 0.05, gain: 0.14 * soft, attack: 0.002 });
    }

    /** The CARDS knob reaching the end: a small mechanical latch, a crisp double tick with a low clunk under it. */
    latch() {
      if (!this.menuEnabled) return;
      this.unlock();
      const t = this.now(); if (t === null) return;
      this.noise({ at: t, dur: 0.02, gain: 0.16, from: 6000, to: 3000 });
      this.tone({ type: 'square', freq: 1500, to: 1100, at: t, dur: 0.03, gain: 0.07, attack: 0.001 });
      this.noise({ at: t + 0.07, dur: 0.03, gain: 0.14, from: 4500, to: 1500 });
      this.tone({ type: 'triangle', freq: 220, to: 120, at: t + 0.07, dur: 0.09, gain: 0.2, attack: 0.002 });
    }

    /** Tapping an unlocked character: a short, bright two-note "yes" that goes with the START button's pulse. */
    affirm() {
      if (!this.menuEnabled) return;
      this.unlock();
      const t = this.now(); if (t === null) return;
      this.tone({ type: 'triangle', freq: 660, at: t, dur: 0.09, gain: 0.14, attack: 0.003 });
      this.tone({ type: 'triangle', freq: 990, at: t + 0.08, dur: 0.16, gain: 0.14, attack: 0.003 });
    }

    /** Swiping to another character: a soft airy swish with a note at the end. */
    swipe() {
      if (!this.menuEnabled) return;
      const t = this.now(); if (t === null) return;
      this.noise({ at: t, dur: 0.14, gain: 0.1, from: 1200, to: 3500 });
      this.tone({ type: 'sine', freq: 660, to: 880, at: t + 0.06, dur: 0.12, gain: 0.1 });
    }

    /** A card turning over: a papery swish, then a tap as it lands face up. */
    flip(inGame = false) {   // inGame: a card turning over during a round, which the menu-sounds switch does not silence
      if (!inGame && !this.menuEnabled) return;
      const t = this.now(); if (t === null) return;
      this.noise({ at: t, dur: 0.12, gain: 0.14, from: 5000, to: 1800 });
      this.noise({ at: t + 0.13, dur: 0.05, gain: 0.12, from: 2500, to: 900 });
      this.tone({ type: 'sine', freq: 520, to: 700, at: t + 0.13, dur: 0.08, gain: 0.08 });
    }

    /** A card dropping flat onto the pile: a soft low thump with a short papery slap. */
    slam(inGame = false, weight = 1) {   // in the round (inGame) it plays whatever the menu-sounds switch says; weight 1 = a card, bigger = a heavier hit
      if (!inGame && !this.menuEnabled) return;
      const t = this.now(); if (t === null) return;
      this.noise({ at: t, dur: 0.07 * weight, gain: 0.16 * weight, from: 2200, to: 500 });
      this.tone({ type: 'sine', freq: 150 / Math.sqrt(weight), to: 55, at: t, dur: 0.16 * weight, gain: 0.22 * weight });
    }

    destroy() {
      if (this.ctx && this.ctx.close) { try { this.ctx.close(); } catch (e) { /* already closed */ } }
      this.ctx = null; this.master = null; this.fx = null; this.clips = null;
    }
  }

  Sound.comboSemitones = comboSemitones;
  Sound.BALL_GAP = 0.7;   // seconds without a catch before the ball notes start again from the bottom
  GB.Sound = Sound;
})(globalThis.GBlinko = globalThis.GBlinko || {});
