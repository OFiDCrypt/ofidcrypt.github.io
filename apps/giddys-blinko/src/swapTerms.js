/**
 * The words of a card swap, the same text the points engine builds (its src/swaps/terms.js, "giddys-card-swap/1"). Kept byte for byte the
 * same as the engine's termsText: tests/swapTerms.test.js checks this copy against a fixed text the engine's own test also checks.
 * Offline swaps (src/offlineSwaps.js) sign this text on each phone; the engine checks the signatures against the same text.
 *
 *   GB.SwapTerms.text({ id, a: { player, card, copy }, b: { player, card, copy }, until })  -> the terms text (throws on a bad part)
 */
(function (GB) {
  'use strict';
  const VERSION = 'giddys-card-swap/1';
  function text({ id, a, b, until }) {
    const part = (x, name) => {
      const s = String(x == null ? '' : x);
      if (!s || /[\n\r:#]/.test(s)) throw new Error(`swap terms: bad ${name}`);
      return s;
    };
    const side = (s, n) => `${n}:${part(s.player, `${n}.player`)}:${part(s.card, `${n}.card`)}#${Number.isInteger(s.copy) && s.copy > 0 ? s.copy : part(null, `${n}.copy`)}`;
    if (!Number.isInteger(until) || until <= 0) throw new Error('swap terms: bad until');
    return [VERSION, `swap:${part(id, 'id')}`, side(a, 'a'), side(b, 'b'), `until:${until}`].join('\n');
  }
  GB.SwapTerms = { text, VERSION };
})(globalThis.GBlinko = globalThis.GBlinko || {});
