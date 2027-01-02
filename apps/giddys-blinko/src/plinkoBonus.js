/**
 * PLINKO BONUS ROUND IN THE GAME (build 119; Tokin, Dec 28: "I think we should add it and have it come up initially as a chance 1 in 39
 * between every game played"). A plug-in: delete this file, its <script> line and CONFIG.plinkoBonus, and the game is as before.
 *
 * Two ways a round opens (Madden, Dec 29: "make Plinko full screen and apply it after every round for now for testing"):
 *   - every counted round, prizes count: for players the admin panel's 'plinko-every-round' switch is on for (testers by default; read by
 *     src/gameFeatures.js). The points engine decides the three drops (POST /v1/rounds/<id>/plinko, its src/plinko.js) and pays them:
 *     points, silver and gold coins, and up to three cards with their copy numbers. Each card won plays the gift reveal by rarity.
 *   - the bonus round, 1 in 39, nothing counted: everyone else, as since build 119, unless the 'plinko-bonus' switch is off for them.
 *
 *   GB.PlinkoBonus.useEngine(api)            engineHost's api ({ request, state, flush, refreshMe }); without it every round is the 1 in 39 kind
 *   GB.PlinkoBonus.roll(seed, { roundId })   -> true when a finished game gets a Plinko round (roundId: the engine's round, null for practice)
 *   GB.PlinkoBonus.counts(roundId)           -> true when that round's Plinko prizes count (the every-round switch, a counted round, an engine)
 *   GB.PlinkoBonus.bonusSeed(seed)           -> the Plinko round's own seed, worked out from the game's round seed (the uncounted kind)
 *   GB.PlinkoBonus.show({ seed, roundId })   -> Promise, resolves when the player closes it. Full screen, plain DOM, page scrolling locked.
 *
 * The board itself is plinko/index.html in a frame. They talk by postMessage (type 'blinko-plinko'):
 *   game -> board  { plan, final: true }  the engine's drops (plan null: play the uncounted round from the seed)
 *                  { pause: bool }        hold the board still while a card's reveal plays over it
 *   board -> game  { ready: true }        loaded       { card, ball }   a ball landed on a card: play its reveal, then { pause: false }
 *                  { done: true }         the last ball landed            { close: true }  Continue on the board's scoreboard
 * Nothing here touches src/sim/ or sends anything itself but the one engine request for a counted round.
 *
 * The family version (src/familyMode.js, Dec 30): the bonus round is GIDDY DROP (plinko/drop.html, js/drop.js), a timing game with no
 * prizes, odds or chance (Google Play's Families policy: no real or simulated gambling). Nothing is counted, so the engine's counted
 * round never runs there; the 1 in 39 and the plinko-bonus switch still decide when it comes up.
 */
(function (GB) {
  'use strict';

  const cfg = () => (GB.CONFIG && GB.CONFIG.plinkoBonus) || {};
  const feat = id => (GB.GameFeatures ? GB.GameFeatures.on(id) : null);   // true, false, or null when the switches were never read
  function mix(n) {   // a small integer hash (same each time for the same seed)
    let h = (n >>> 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  /** True inside a store app's own web view (Capacitor). */
  const inApp = () => { const C = globalThis.Capacitor; return !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform()); };
  // Test switch (build 120; Tokin, Dec 28: "Add the test switch"): ?plinko=1 in the game's address opens the bonus round after the next finished
  // game, once per page load, even with the chance switched off, so he can see the whole ending. Web only (not the store apps), shown as a
  // test, and nothing is counted (unless the every-round switch is on for this player anyway).
  let testUsed = false, testShown = false;
  const testOn = () => !inApp() && new URLSearchParams((globalThis.location || {}).search || '').get('plinko') === '1';

  let engine = null;
  const useEngine = api => { engine = api || null; };
  const family = () => !!(GB.Family && GB.Family.on());
  /** Prizes count for this round: a round the engine issued, the every-round switch on for this player, and an engine to ask. Never in the family version. */
  const counts = roundId => !family() && !!(roundId && engine && feat('plinko-every-round') === true);

  function roll(seed, { roundId = null } = {}) {
    if (GB.GameFeatures) GB.GameFeatures.refresh();   // read the switches again for the next game (they may have changed in the panel)
    if (!testUsed && testOn()) { testUsed = testShown = true; return true; }
    const c = cfg();
    if (!Number.isFinite(seed)) return false;
    if (c.app !== true && inApp()) return false;   // the store apps don't carry the Plinko page yet (CONFIG.plinkoBonus.app)
    if (counts(roundId)) return true;              // every counted round, for the players the switch is on for
    if (c.enabled !== true || feat('plinko-bonus') === false) return false;   // the panel's plinko-bonus switch off for this player: no bonus round
    const n = Math.max(1, Math.round(c.oneIn || 39));
    return mix(seed) % n === 0;
  }
  const bonusSeed = seed => (mix((seed >>> 0) ^ 0x504c4e4b) & 0x7fffffff) || 1;

  // ---------- the counted round's prizes from the engine ----------
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  /** The engine's drops for a counted round, or null (no connection, the round not counted, the switch turned off): the board then plays the uncounted round. */
  async function prizesFor(roundId) {
    if (!engine || typeof engine.request !== 'function') return null;
    // the round's own result goes first (engineHost's outbox); usually already sent while the results showed
    for (let i = 0; i < 20; i++) {
      const box = engine.state ? (engine.state().outbox || []) : [];
      if (!box.some(o => o.roundId === roundId)) break;
      if (i === 0 && engine.flush) engine.flush();
      await sleep(500);
    }
    try { return await engine.request('POST', `/v1/rounds/${encodeURIComponent(roundId)}/plinko`, {}); }
    catch (e) { return null; }
  }

  // ---------- a card won: the gift reveal by rarity (src/giftReveal.js), as for a gifted card ----------
  const WORDS = { title: 'YOU WON A CARD', from: 'Plinko bonus round', ok: 'COLLECT',
    message: c => `${c.copy ? `Copy No. ${c.copy}. ` : ''}It\u2019s in your collection now.` };
  async function revealCard(card) {
    const CG = GB.CardGifts, R = GB.GiftReveal;
    if (!R || !CG || typeof document === 'undefined') return;
    const look = CG.revealLook({ card: card.id, rarity: card.rarity });
    const settings = (() => { try { return GB.Storage && GB.Storage.getSettings ? GB.Storage.getSettings() : {}; } catch (e) { return {}; } })();
    try {
      await R.show(Object.assign({ face: CG.pictureOf({ card: card.id }), name: card.name || 'A card', title: WORDS.title, from: WORDS.from, message: WORDS.message(card),
        isNew: card.isNew !== false, ok: WORDS.ok, later: false, settings, voice: null, stage: (GB.CONFIG.gifts || {}).stage || null, logo: (GB.CONFIG.gifts || {}).logo || null }, look));
    } catch (e) { /* the board's own prize line already said it */ }
  }

  const CSS = `
.gb-pkb { position: fixed; inset: 0; z-index: 9000; background: rgba(8, 4, 18, 0.94); display: flex; flex-direction: column; align-items: center;
  justify-content: center; opacity: 0; transition: opacity .35s ease; font-family: Inter, system-ui, sans-serif; color: #efe8ff; }
.gb-pkb.gb-in { opacity: 1; }
.gb-pkb.gb-under { z-index: 44; }   /* a card's reveal (z-index 45) plays over the board */
.gb-pkb-card { width: min(88vw, 340px); background: #1a0f2e; border: 1px solid rgba(190, 160, 255, 0.25); border-radius: 18px; padding: 22px 20px 14px; text-align: center; }
.gb-pkb-card h2 { margin: 0 0 8px; font-size: 22px; color: #ffd34d; letter-spacing: .5px; }
.gb-pkb-card p { margin: 0 0 18px; font-size: 14px; line-height: 1.4; color: #cfc3ee; }
.gb-pkb-play { display: block; width: 100%; min-height: 48px; border: 0; border-radius: 12px; padding: 12px; font: 700 16px Inter, system-ui, sans-serif; color: #1a0f2e; background: #ffd34d; cursor: pointer; }
/* the small link under the big Play button: its own line, a finger's height, a clear gap above it (Madden: careful with small buttons under large) */
.gb-pkb-link { display: block; margin: 10px auto 0; min-height: 40px; min-width: 120px; background: none; border: 0; color: #cfc3ee; font: 13px Inter, system-ui, sans-serif; text-decoration: underline; cursor: pointer; padding: 8px 14px; }
.gb-pkb-frame { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; opacity: 0; transition: opacity .35s ease; background: #0b0616; }
.gb-pkb-frame.gb-in { opacity: 1; }
/* full screen: the board fills the screen; Close is a small round button in the top right, clear of the phone's notch */
.gb-pkb-close { position: absolute; z-index: 1; top: calc(env(safe-area-inset-top, 0px) + 10px); right: 10px; width: 40px; height: 40px; border-radius: 50%;
  border: 2px solid rgba(245, 194, 66, 0.9); background: rgba(26, 15, 51, 0.82); color: #f5c242; font: 700 22px/1 Inter, system-ui, sans-serif; cursor: pointer; padding: 0; }
`;
  let styled = false, open = false;

  function show({ seed, roundId = null } = {}) {
    if (open || typeof document === 'undefined') return Promise.resolve(false);
    open = true;
    const test = testShown; testShown = false;   // opened by the test switch (?plinko=1)
    const counted = counts(roundId);
    if (!styled) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); styled = true; }
    const root = document.createElement('div'), body = document.body, keep = body.style.overflow;
    const drop = family();   // the family version: GIDDY DROP, a timing game with no prizes (plinko/drop.html)
    if (drop && GB.AppReports) GB.AppReports.count('giddy-drop');
    const name = drop ? 'Giddy Drop' : 'Plinko bonus round';
    root.className = 'gb-pkb'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', name);
    const lead = drop ? 'Your game unlocked Giddy Drop. Tap to drop three balls into the moving basket. It\u2019s just for fun: nothing is won or lost.'
      : counted ? 'Your round unlocked a Plinko bonus round. Three balls, and the points, coins and cards you win count.'
      : 'Your game unlocked a Plinko bonus round. Prizes are shown for now, nothing is counted yet.';
    root.innerHTML = '<div class="gb-pkb-card"><h2>' + (drop ? 'Giddy Drop!' : 'Bonus round!') + (test && !counted ? ' (test)' : '') + '</h2><p>' + lead + '</p>' +
      '<button class="gb-pkb-play" type="button">Play</button><button class="gb-pkb-link" type="button" data-close>Not now</button></div>';
    body.style.overflow = 'hidden';   // modals lock the page's scrolling
    let done, frame = null, plan = null, planned = !counted, paid = false, revealing = false;
    const stopKeys = e => { if (e.key === 'Escape' && !revealing) close(); e.stopPropagation(); };   // the game's keys wait while it is open
    addEventListener('keydown', stopKeys, true);
    body.appendChild(root);
    requestAnimationFrame(() => root.classList.add('gb-in'));
    const finished = new Promise(r => { done = r; });
    // the player's chosen card back (the theme store), shown on the board for a card until its picture is there (core/cardFaces.js)
    const backNow = () => (GB.CardFaces && GB.CardBack ? GB.CardFaces.back(GB.CardBack.themeId) : null);
    const tell = msg => { try { if (frame && frame.contentWindow) frame.contentWindow.postMessage(Object.assign({ type: 'blinko-plinko' }, msg), '*'); } catch (e) { /* frame gone */ } };
    function close(played) {
      if (!open) return;
      open = false;
      removeEventListener('keydown', stopKeys, true); removeEventListener('message', onMsg);
      root.classList.remove('gb-in');
      if (paid && engine && engine.refreshMe) engine.refreshMe().catch(() => {});   // the collection and points show the Plinko prizes
      setTimeout(() => { root.remove(); body.style.overflow = keep; done(!!played); }, 360);
    }
    // one card reveal at a time, in the order the balls landed; the board holds still meanwhile
    let chain = Promise.resolve();
    function onMsg(e) {
      if (!frame || e.source !== frame.contentWindow || !e.data || e.data.type !== 'blinko-plinko') return;
      const d = e.data;
      if (d.ready && planned) tell({ plan, final: true, back: backNow() });   // the board loaded: hand it the engine's drops (null: the uncounted round)
      if (d.card && plan) {
        const card = (plan.drops || []).map(x => x.card).find(c => c && c.id === d.card.id && c.copy === d.card.copy);
        if (card) chain = chain.then(async () => {
          revealing = true; tell({ pause: true }); root.classList.add('gb-under');
          await revealCard(card);
          root.classList.remove('gb-under'); tell({ pause: false }); revealing = false;
        });
      }
      if (d.close) chain.then(() => close(true));
    }
    root.querySelector('[data-close]').addEventListener('click', () => close(false));
    root.querySelector('.gb-pkb-play').addEventListener('click', async () => {
      root.innerHTML = `<button class="gb-pkb-close" type="button" aria-label="Close ${drop ? 'Giddy Drop' : 'the bonus round'}">\u00d7</button>`;
      root.querySelector('.gb-pkb-close').addEventListener('click', () => { if (!revealing) close(true); });
      addEventListener('message', onMsg);
      frame = document.createElement('iframe');
      frame.className = 'gb-pkb-frame'; frame.title = name;
      frame.addEventListener('load', () => frame.classList.add('gb-in'));   // fades in, never pops in
      const win = test && !counted && new URLSearchParams((globalThis.location || {}).search || '').get('win');   // 145: ?plinko=1&win=card shows a winning round (never a counted one)
      frame.src = drop
        ? 'plinko/drop.html'
        : `plinko/index.html?bonus=1&seed=${bonusSeed(seed)}${test && !counted ? '&test=1' : ''}${counted ? '&counted=1' : ''}${win && /^[a-z0-9]+$/.test(win) ? `&win=${win}` : ''}`;
      root.insertBefore(frame, root.firstChild);
      // the engine's drops for a counted round: asked once Play is pressed, so "Not now" leaves the round's prizes unclaimed
      if (counted) { plan = await prizesFor(roundId); paid = !!(plan && plan.counted); planned = true; tell({ plan, final: true, back: backNow() }); }
    });
    return finished;
  }

  GB.PlinkoBonus = { roll, counts, bonusSeed, show, useEngine, prizesFor, isOpen: () => open, testOn, WORDS };
})(globalThis.GBlinko = globalThis.GBlinko || {});
