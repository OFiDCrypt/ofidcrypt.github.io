/**
 * LITE MODE: one switch that takes the game's heavier features away for phones that struggle (Tokin, Dec 23: "a lite mode spelled that way
 * with a simple toggle and then optional advanced features"; "lite mode is a disabling of advance features more than an area where you turn
 * things up"). Off, the game is exactly as it is without this file: the full experience is normal. On, the presets below apply, and the advanced
 * rows under the switch in Settings tune each one, only ever down from normal:
 *   liteFps       frame rate: AUTO (60, dropping to 30 while frames are missed, back up when they are not), 30, or 60
 *   liteSharp     canvas sharpness: MAX (the screen's own density, up to 3x), 2X or 1X (fewer pixels to draw; from the next time the game opens)
 *   liteShimmer   the card light passes (card back and holo strips): FULL, CALM (redrawn about 15 times a second) or OFF (they rest)
 *   liteSparkles  sparkles and confetti: FULL or HALF
 *   litePreload   characters: ALL at start (normal), LATER (the others once the home screen is still) or ONE (only the one in play)
 * The world runs in fixed steps (sim/stepper.js), so a lower frame rate never changes a round, its score or its replay.
 *
 * A plug-in: every place that asks goes through GB.LiteMode only if it is there (`GB.LiteMode ? ... : normal`), and Settings shows its rows only
 * when it is loaded, so removing this file and its script tag puts everything back to normal. Settings keys: liteMode plus the five above.
 */
(function (GB) {
  'use strict';

  const PRESET = { liteFps: 0, liteSharp: 2, liteShimmer: 1, liteSparkles: 0.5, litePreload: 0 };   // what the switch sets the first time it goes on
  const NORMAL = { liteFps: 60, liteSharp: 0, liteShimmer: 2, liteSparkles: 1, litePreload: 2 };     // what the game does with Lite mode off
  const PRELOAD = { 2: 'all', 1: 'idle', 0: 'picked' };
  const AUTO = { slowMs: 22, windowMs: 2000, missShare: 0.3, retryMs: 12000 };   // AUTO: drop to 30 when 30% of 2 s of frames took over 22 ms; try 60 again after 12 s
  const CALM_MS = 66;   // CALM light passes: about 15 frames a second

  const LiteMode = {
    PRESET, NORMAL,

    /** The rows Settings shows: the switch, then (only while it is on) the advanced rows. Same shape as SettingsScreen's own rows. */
    rows(settings) {
      const main = { key: 'liteMode', label: 'Lite mode', note: 'A lighter game for phones that struggle: steadier frame rate, fewer effects, less memory.' };
      if (!(settings && settings.liteMode)) return [main];
      return [
        main,
        {
          key: 'liteFps',
          label: 'Frame rate',
          choices: [
            ['AUTO', 0],
            ['30', 30],
            ['60', 60],
          ],
          note: 'AUTO drops to 30 only while the phone is missing frames.',
          advanced: true,
        },
        {
          key: 'liteSharp',
          label: 'Sharpness',
          choices: [
            ['MAX', 0],
            ['2X', 2],
            ['1X', 1],
          ],
          note: 'Fewer pixels to draw. Applies the next time the game opens.',
          advanced: true,
        },
        {
          key: 'liteShimmer',
          label: 'Card shimmer',
          choices: [
            ['FULL', 2],
            ['CALM', 1],
            ['OFF', 0],
          ],
          note: 'The light that sweeps across the cards.',
          advanced: true,
        },
        {
          key: 'liteSparkles',
          label: 'Sparkles',
          choices: [
            ['FULL', 1],
            ['HALF', 0.5],
          ],
          note: 'Sparkles and confetti.',
          advanced: true,
        },
        {
          key: 'litePreload',
          label: 'Characters',
          choices: [
            ['ALL', 2],
            ['LATER', 1],
            ['ONE', 0],
          ],
          note: 'ALL loads every character at start, LATER the others once the home screen is still, ONE only the one you play. Applies the next time the game opens.',
          advanced: true,
        },
      ];
    },

    /** The switch went on: the presets fill in, the first time only (later the player's own tuning is kept). */
    switched(settings) {
      if (!settings || !settings.liteMode) return;
      Object.keys(PRESET).forEach(k => { if (typeof settings[k] !== 'number') settings[k] = PRESET[k]; });
    },

    /** One setting as the game should use it now: the player's Lite choice while Lite mode is on, else normal. */
    value(settings, key) {
      if (!(settings && settings.liteMode) || typeof settings[key] !== 'number') return NORMAL[key];
      return settings[key];
    },

    /** Before the game is made (host.js): the canvas density cap and which characters preload. dpr = the screen's pixel density. */
    boot(settings, dpr) {
      const sharp = LiteMode.value(settings, 'liteSharp'), res = GB.clamp(Math.ceil(dpr || 1), 1, 3);
      if (settings && settings.liteMode && GB.CONFIG.themeAssets) GB.CONFIG.themeAssets.preload = PRELOAD[LiteMode.value(settings, 'litePreload')] || GB.CONFIG.themeAssets.preload;
      return sharp ? Math.min(res, sharp) : res;
    },

    /** How often a card light pass may redraw (ms): its own pace normally, CALM_MS when calm, Infinity when off (it rests). */
    pace(scene, normalMs) {
      const s = LiteMode.value(scene && scene.settings, 'liteShimmer');
      return s >= 2 ? normalMs : s === 1 ? Math.max(normalMs, CALM_MS) : Infinity;
    },

    /** How many sparkles or confetti pieces to make (at least one). */
    count(scene, n) {
      const k = LiteMode.value(scene && scene.settings, 'liteSparkles');
      return k >= 1 ? n : Math.max(1, Math.round(n * k));
    },

    /** Apply the frame rate to the game now (on start and whenever Settings change). AUTO starts at 60 and watches the frames (tick). */
    apply(scene) {
      const fps = LiteMode.value(scene && scene.settings, 'liteFps');
      scene.liteAuto = fps === 0 ? { frames: [], at: 0, low: false, since: 0 } : null;
      LiteMode.limit(scene, fps === 30 ? 30 : 0);
    },

    /** Cap the game loop at `fps` (0 = no cap, the screen's own rate). Restarts the loop's timer only when it is running. */
    limit(scene, fps) {
      const loop = scene && scene.game && scene.game.loop;
      if (!loop || (loop.fpsLimit || 0) === fps) return;
      loop.fpsLimit = fps;
      loop.hasFpsLimit = fps > 0;
      loop._limitRate = fps > 0 ? 1000 / fps - 2 : 0;   // a little under a frame's length, so screen timing jitter never skips a frame
      if (loop.running && loop.raf && loop.raf.stop && loop.raf.start) {
        loop.raf.stop();
        loop.raf.start(fps > 0 ? loop.stepLimitFPS.bind(loop) : loop.step.bind(loop), loop.forceSetTimeOut, loop._target);
      }
    },

    /** Every frame (gameScene.update): AUTO watches how long frames take; also feeds the one-time Lite mode suggestion. now in ms. */
    tick(scene, delta, now) {
      const a = scene.liteAuto;
      LiteMode.watchSlow(scene, delta, now);
      if (!a) return;
      a.frames.push({ at: now, slow: delta > AUTO.slowMs });
      while (a.frames.length && now - a.frames[0].at > AUTO.windowMs) a.frames.shift();
      if (now - a.at < AUTO.windowMs || a.frames.length < 20) return;
      const miss = a.frames.filter(f => f.slow).length / a.frames.length;
      if (!a.low && miss > AUTO.missShare) { a.low = true; a.at = a.since = now; a.frames.length = 0; LiteMode.limit(scene, 30); return; }
      if (a.low && now - a.since > AUTO.retryMs) { a.low = false; a.at = now; a.frames.length = 0; LiteMode.limit(scene, 0); }   // try the full rate again; it drops back if frames still miss
    },

    /**
     * With Lite mode off, a phone that keeps missing frames during rounds gets one suggestion (once ever, settings.liteHint): onSuggest() is
     * called and the scene shows it. Never with Lite mode on, never twice.
     */
    watchSlow(scene, delta, now) {
      const s = scene.settings;
      if (!s || s.liteMode || s.liteHint || scene.state !== 'play' || typeof scene.onLiteSuggest !== 'function') return;
      const w = scene.liteWatch = scene.liteWatch || { frames: 0, slow: 0, from: now };
      w.frames++; if (delta > 28) w.slow++;
      if (now - w.from < 8000) return;
      const slow = w.frames > 60 && w.slow / w.frames > 0.4;
      scene.liteWatch = { frames: 0, slow: 0, from: now };
      if (slow) { s.liteHint = true; scene.onLiteSuggest(); }
    },
  };

  GB.LiteMode = LiteMode;
})(globalThis.GBlinko = globalThis.GBlinko || {});
