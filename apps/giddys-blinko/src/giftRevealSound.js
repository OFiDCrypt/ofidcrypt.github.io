/**
 * Sound for the gifted card reveal (src/giftReveal.js). Madden, Dec 26: "Add the sounds", then a voice clip "over top".
 *
 * Every effect is one Blinko already makes in code (src/view/sound.js), timed to the reveal's PLAN:
 *   spotlights switching on   latch           the glow and beams    streakStart (the streak whoosh)
 *   the flicker               faint clicks    the card turning      flip
 *   each close-up glide       swipe           the zoom out          cardFlare (the end-of-game fanfare, applause when new)
 *   COLLECT                   affirm (played by the reveal on the press)
 * The voice line (CONFIG.gifts.voice, assets/audio/voice/the-result-is-positive.m4a) plays on top, and the effects duck under it. Its
 * word "positive!" starts VOICE.word ms into the clip and is lined up with the zoom out. Set CONFIG.gifts.voice to null to drop it.
 *
 * Everything follows the game's Sound effects switch and volume (GB.Sound). Phones keep sound locked until the player has tapped once (an
 * iPhone always does), so when the sound is still locked the reveal waits behind a "Tap to open" button, and that tap unlocks it
 * (src/giftReveal.js needsTap; Madden, Dec 29: on his iPhone the reveal played without sound). An iPhone's silent switch still mutes it.
 *
 *   GB.GiftRevealSound.cues(plan, { rarity, isNew, reduced }) -> [{ at, name, play(sound) }]   the timed effects (the recording uses these too)
 *   GB.GiftRevealSound.voiceAt(plan)                           -> ms after the start that the voice clip begins
 *   GB.GiftRevealSound.start({ plan, rarity, isNew, reduced, voice, settings, sound, own }) -> { skip(), collect(), close(), unlock() }
 *     own: true when `sound` was made for this reveal and should be closed with it
 */
(function (GB) {
  'use strict';

  // Where "positive!" starts in the clip, in ms (found from the clip's loudness: it is the burst after the pause that follows "the result is").
  const VOICE = Object.freeze({ word: 6350, duck: 0.3 });   // duck: the effects at 30% while he speaks (a deep trailer-style announcer, Madden Dec 26)

  // The fanfare is Blinko's card fanfare; it knows common, uncommon and rare, so the higher rarities use the rare one.
  const flareRarity = r => (r === 'common' || r === 'uncommon' ? r : 'rare');

  function cues(P, { rarity = 'common', isNew = true, reduced = false } = {}) {
    if (reduced) return [{ at: 400, name: 'fanfare', play: s => s.cardFlare(flareRarity(rarity), isNew) }];   // the calm version: the fanfare as the face fades in
    const f = P.flicker;
    return [
      { at: P.spotLeft.at, name: 'left spotlight', play: s => s.latch() },
      { at: P.spotRight.at, name: 'right spotlight', play: s => s.latch() },
      ...[0, 0.3, 0.45, 0.7].map((k, i) => ({ at: Math.round(f.at + k * f.ms), name: `flicker ${i + 1}`, play: s => s.click(0.5) })),
      { at: P.turn.at - 450, name: 'glow and beams', play: s => s.streakStart(1) },
      { at: P.turn.at, name: 'turn', play: s => s.flip(true) },
      { at: P.panLogo.at, name: 'glide: logo', play: s => s.swipe() },
      { at: P.panBottom.at, name: 'glide: sticker pads', play: s => s.swipe() },
      { at: P.panPicture.at, name: 'glide: picture', play: s => s.swipe() },
      { at: P.zoomOut.at, name: 'zoom out fanfare', play: s => s.cardFlare(flareRarity(rarity), isNew) },
    ].sort((a, b) => a.at - b.at);   // in time order (the whoosh starts during the flicker)
  }

  const voiceAt = P => Math.max(0, P.zoomOut.at - VOICE.word);

  function start({ plan, rarity, isNew, reduced, voice, settings, sound, own: ownGiven } = {}) {
    // own: this reveal made the GB.Sound, so it closes it when done (the reveal makes one before its "Tap to open" check and passes it in)
    const own = ownGiven !== undefined ? !!ownGiven : !sound && typeof GB.Sound === 'function';
    const sfx = sound || (own ? new GB.Sound(() => settings || {}) : null);
    const quiet = { skip() {}, collect() {}, close() {} };
    if (!sfx) return quiet;
    try { sfx.unlock(); } catch (e) { /* no sound */ }
    const list = cues(plan, { rarity, isNew, reduced });
    const timers = [], played = new Set();
    let voiceSrc = null, stopped = false;
    const fire = c => { played.add(c.name); try { c.play(sfx); } catch (e) { /* a sound never stops the reveal */ } };
    list.forEach(c => timers.push(setTimeout(() => fire(c), c.at)));
    // the voice: decoded while the lights come up, started at its moment, the effects ducked under it
    if (voice && !reduced && typeof sfx.loadClip === 'function') {
      const loading = sfx.loadClip(voice);
      timers.push(setTimeout(() => loading.then(buf => {
        const t = sfx.now && sfx.now();
        if (!buf || t === null || t === undefined || stopped) return;
        voiceSrc = sfx.clip(buf, t);
        sfx.duck(t, buf.duration, VOICE.duck);
      }), voiceAt(plan)));
    }
    const stop = () => {
      stopped = true; timers.forEach(clearTimeout);
      if (voiceSrc) { try { voiceSrc.stop(); } catch (e) { /* already stopped */ } voiceSrc = null; }
      if (sfx.unduck) sfx.unduck();
    };
    return {
      /** A tap skipped to the end: the rest of the effects and the voice stop; the fanfare still plays if it hadn't. */
      skip() { stop(); const flare = list.find(c => c.name.endsWith('fanfare')); if (flare && !played.has(flare.name)) fire(flare); },
      collect() { try { sfx.unlock(); sfx.affirm(); } catch (e) { /* no sound */ } },
      close() { stop(); if (own) setTimeout(() => sfx.destroy(), 2500); },   // let the last notes ring out
      unlock() { try { sfx.unlock(); } catch (e) { /* no sound */ } },
    };
  }

  GB.GiftRevealSound = { cues, voiceAt, start, VOICE };
})(globalThis.GBlinko = globalThis.GBlinko || {});
