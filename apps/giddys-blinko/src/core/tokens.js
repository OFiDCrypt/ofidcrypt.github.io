/**
 * LIQUIDITY UI COLOUR TOKENS (core note, Dec 18 2026): --bg --card --ink --mut --line --tan --acc --accInk --bad --good --gz --gzt --gzs.
 * Gold is the free default and is never changed; the seven colour families are overlays that set the same names. The drawers (and anything else
 * that follows the core look) read these names, never fixed colours, so a change of theme recolours them all.
 *
 *   GB.Tokens.resolve({ dark: true, themeId: 'trip-sheet/ocean' }) -> { bg: '#0f1418', card: '...', ... }   (every value a '#rrggbb' string)
 *   GB.Tokens.current(scene)   -> the same for this phone (dark when the phone is in dark mode) and the card back theme the player picked
 *   GB.Tokens.num('#f2c94c')   -> 0xf2c94c (for Phaser fills)
 *
 * The game's own play area keeps each character's colours; only the menus and drawers use these.
 */
(function (GB) {
  'use strict';

  const GOLD = {
    light: { bg: '#f9e9a5', card: '#fff5c6', ink: '#161616', mut: '#5b5320', line: '#2b2b2b', tan: '#f0d98a', acc: '#161616', accInk: '#f9e9a5', bad: '#b3261e', good: '#1b6b2a' },
    dark: { bg: '#17160f', card: '#25231a', ink: '#f6e7a8', mut: '#b9ac6a', line: '#6b6130', tan: '#34301c', acc: '#f2c94c', accInk: '#17160f', bad: '#ff8a80', good: '#7fd48c' },
  };
  // family: [hue, saturation, accent in dark mode, accent in light mode]
  const FAMILIES = {
    gold: [46, 70, '#f2c94c', '#8c6a10'], ocean: [204, 75, '#5ab4f2', '#1f6fb0'], emerald: [150, 55, '#4cd694', '#1b7a4c'], rose: [342, 70, '#f27aa5', '#b8325f'],
    violet: [256, 80, '#a78bfa', '#6a4bc4'], ember: [26, 90, '#ff9d4d', '#b85a10'], graphite: [210, 6, '#e8ecef', '#23272b'],
    bronze: [29, 55, '#d99a5b', '#8a4f1c'],   // Bronze (Dec 21, 2026): a deeper, darker gold, hue and accents taken from its card back
  };
  const CLASSIC_W = 30;   // the Classic style's default strength

  const hex2 = GB.Color.hex2;
  /** hsl (h in degrees, s and l in percent) -> '#rrggbb'. */
  function hsl(h, s, l) {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return '#' + hex2(f(0) * 255) + hex2(f(8) * 255) + hex2(f(4) * 255);
  }

  /** The tokens for a family in dark or light mode (Classic style). Dark follows the core note's formulas exactly; light follows the core note's exact Classic table. */
  function family(id, dark) {
    const [h, s, accDark, accLight] = FAMILIES[id], gold = GOLD[dark ? 'dark' : 'light'];
    const gz = accDark, gzt = hsl(h, Math.round(s * 0.9), 26), gzs = hsl(h, Math.min(100, Math.round(s * 1.4)), 87);
    if (id === 'gold') return { ...gold, gz, gzt, gzs };   // Gold is never modified
    if (dark) {
      const lift = (1 - CLASSIC_W / 100) * 5, sa = s * 0.35;
      return {
        bg: hsl(h, sa, 6 + lift * 0.6), card: hsl(h, sa, 11 + lift), tan: hsl(h, sa, 16 + lift), ink: hsl(h, Math.min(s, 60), 92), mut: hsl(h, sa, 68), line: hsl(h, sa, 35),
        acc: accDark, accInk: hsl(h, 30, 8), bad: gold.bad, good: gold.good, gz, gzt, gzs,
      };
    }
    // Light mode, Classic style at strength 30: the core note's exact table (bg 84%, card 88%, tan 78% lightness).
    return {
      bg: hsl(h, s, 84), card: hsl(h, s, 88), tan: hsl(h, s, 78), ink: '#161616', mut: hsl(h, 25, 30), line: '#2b2b2b',
      acc: accLight, accInk: '#ffffff', bad: gold.bad, good: gold.good, gz, gzt, gzs,
    };
  }

  /** 'trip-sheet/ocean' is the Ocean family ('trip-sheet/bronze' the Bronze one); every other card back (Classic, Blinko Original, Trip Sheet's original gold) is Gold. */
  function familyOf(themeId) {
    const m = /^trip-sheet\/(.+)$/.exec(themeId || '');
    return m && FAMILIES[m[1]] ? m[1] : 'gold';
  }

  /**
   * BLINKO LEGACY: the game's original menu look, kept as a theme. Deep purple panels, white text, gold outlines and pill buttons in the character's own
   * colour (the look every menu had before the Liquidity UI drawers). `accent` is the character's menuButton colour.
   * light: its light version (Tokin, Dec 23: "We should absolutely have a light mode ... We already built it for trip sheet"): the same colours Trip Sheet's
   * Blinko Legacy uses in light mode (its theme store, build 655: lavender page, deep purple text, darker gold lines), so the two apps match. The dark set
   * is never changed. Only `gzs` differs from Trip Sheet's: here it is text on the page (the theme store's captions), so it is a darker gold to read on lavender.
   */
  const LEGACY_LIGHT = {
    bg: '#f4effc',
    card: '#fbf8ff',
    ink: '#1a0f33',
    mut: '#5b4d80',
    line: '#9c7412',
    tan: '#e4d9f6',
    accInk: '#ffffff',
    bad: '#b3261e',
    good: '#1b6b2a',
    gz: '#c9a24a',
    gzt: '#5a4410',
    gzs: '#7a5a10',
  };
  function legacy(accent, light = false) {
    const acc = accent || '#d81b9a';
    if (light) return { ...LEGACY_LIGHT, acc, legacy: true, light: true };
    return {
      bg: '#120a24',
      card: '#1a0f33',
      ink: '#ffffff',
      mut: '#d8d0ee',
      line: '#f5c542',
      tan: '#3a1f6e',
      acc,
      accInk: '#ffffff',
      bad: '#ff8a8a',
      good: '#7dffa0',
      gz: '#f5c542',
      gzt: '#5a4410',
      gzs: '#f6e7a8',
      legacy: true,
    };
  }

  /**
   * APPEARANCE (Settings: DARK, LIGHT or AUTO; settings.appearance 0, 1 or 2, Trip Sheet's Light / Dark / Auto choice): whether the menus and drawers
   * use the light or the dark colours. Never chosen: Blinko Legacy stays dark (the game's own look) and the Liquidity look follows the phone, as before.
   * The play area keeps each character's colours either way.
   */
  function isLight(scene, look) {
    const a = scene && scene.settings ? scene.settings.appearance : undefined;
    if (a === 1) return true;
    if (a === 0) return false;
    if (a === 2) return !Tokens.prefersDark();
    return look === 'legacy' ? false : !Tokens.prefersDark();
  }

  const Tokens = {
    FAMILIES: Object.keys(FAMILIES),
    resolve({ dark = false, themeId = '' } = {}) {
      return family(familyOf(themeId), !!dark);
    },
    prefersDark() {
      try {
        return !!(globalThis.matchMedia && globalThis.matchMedia('(prefers-color-scheme: dark)').matches);
      } catch (e) {
        return false;
      }
    },
    legacy,
    /** Which look the menus use: 'liquidity' (the core Gold look, the default) or 'legacy' (Blinko Legacy, the original purple menus). Set by the mount option `menuTheme`. */
    menuTheme(scene) {
      const b = scene && scene.bridge;
      if (b && typeof b.menuLook === 'function') return b.menuLook();
      const o = b && b.options;
      return (o && o.menuTheme) || GB.CONFIG.menuTheme || 'legacy';
    },
    isLight,
    current(scene) {
      const look = Tokens.menuTheme(scene),
        light = isLight(scene, look);
      if (look === 'legacy') return legacy(scene && scene.theme && scene.theme.colors && scene.theme.colors.menuButton, light);
      const id = scene && scene.bridge && scene.bridge.selectedTheme ? scene.bridge.selectedTheme() : '';
      return Tokens.resolve({ dark: !light, themeId: id });
    },
    /**
     * The colours of a dialog box over the game (the engine's dialogs, the "Leave this round?" box): from menu tokens t (with t.look, as host tokens() gives
     * them), so Blinko Legacy, the Liquidity Gold look and every card back theme recolour it; Blinko's own gold on purple when there are none.
     */
    dialog(t) {
      // round: the buttons are pills in Blinko Legacy (its gold-edged pill buttons, as the drawers' chips draw them); in the Liquidity looks they are
      // rectangles with 10 px corners, like the drawers' chips and Trip Sheet's buttons.
      if (!t)
        return {
          shade: 'rgba(11,6,22,0.78)',
          card: '#1a0f33',
          body: '#d8d0ee',
          head: '#f5c542',
          ink: '#ffffff',
          field: '#0b0616',
          accent: '#f5c542',
          onAccent: '#1a0f33',
          round: true,
        };
      const legacy = t.look === 'legacy' || t.legacy === true;
      return {
        shade: 'rgba(0,0,0,0.7)',
        card: t.card,
        body: t.mut,
        head: legacy ? t.gz : t.acc,
        ink: t.ink,
        field: t.bg,
        accent: legacy ? t.gz : t.acc,
        onAccent: legacy ? t.card : t.accInk,
        round: legacy,
      };
    },
    /** dialog() for the game on screen now (its menu look and the card back the player chose). */
    dialogFor(scene) {
      return Tokens.dialog(Object.assign({}, Tokens.current(scene), { look: Tokens.menuTheme(scene) }));
    },
    num(color) {
      return parseInt(String(color).slice(1), 16);
    },
    hsl,
  };

  GB.Tokens = Tokens;
})(globalThis.GBlinko = globalThis.GBlinko || {});
