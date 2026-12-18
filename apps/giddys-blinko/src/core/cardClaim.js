/**
 * Card claim: the placeholder for what a server would receive at the end of a round that caught cards. Nothing is sent anywhere yet.
 * It carries the replay (seed and drops) so the server can play the round back and confirm the cards were really caught, plus one entry
 * per card with an empty `serial` and `mint` for the server to fill in later (a fixed supply, for example "No. 37 of 500").
 * Card kind ids (bahbreh, armoured, laine) stay the permanent design ids; the serial is per copy. See docs/Card-claims.md.
 */
(function (GB) {
  'use strict';

  GB.CardClaim = {
    SCHEMA: 'giddys-blinko.card-claim/1',

    /** `summary` is world.summary(); `account` is the player's id ('guest' when signed out). Returns null when no card was caught. */
    build(summary, account) {
      const kinds = {};
      GB.CONFIG.card.kinds.forEach(k => { kinds[k.id] = k; });
      const cards = (summary.cards || []).filter(id => kinds[id]).map((id, i) => ({
        index: i,                     // the order caught in this round
        kind: id,
        rarity: kinds[id].rarity,
        serial: null,                 // filled in by the server: this copy's number within the fixed supply
        mint: null,                   // filled in by the server if the player redeems it (a Solana mint address)
        status: 'pending',            // pending -> claimed (serial assigned) -> minted
      }));
      if (!cards.length) return null;
      const r = summary.replay;
      return {
        schema: GB.CardClaim.SCHEMA,
        claimId: `${account}:${r.levelId}:${r.seed}:${summary.ticks}`,   // the same round always gives the same id, so a resend cannot claim twice
        account: String(account || 'guest'),
        createdAt: Date.now(),
        replay: r,                    // the server plays this back (Replay.verify) before it hands out anything
        claimedResult: { status: summary.status, points: summary.points, caught: summary.caught, ticks: summary.ticks },
        cards,
      };
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
