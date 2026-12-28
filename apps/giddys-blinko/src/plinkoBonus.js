/**
 * PLINKO BONUS ROUND IN THE GAME (build 119; Tokin, Dec 28: "I think we should add it and have it come up initially as a chance 1 in 39
 * between every game played"). A plug-in: delete this file, its <script> line and CONFIG.plinkoBonus, and the game is as before.
 *
 *   GB.PlinkoBonus.roll(seed)        -> true when a finished game wins a bonus round (CONFIG.plinkoBonus.enabled, 1 in oneIn; off in the store
 *                                       apps unless CONFIG.plinkoBonus.app is true, since their build doesn't carry plinko/ yet)
 *   GB.PlinkoBonus.bonusSeed(seed)   -> the Plinko round's own seed, worked out from the game's round seed
 *   GB.PlinkoBonus.show({ seed })    -> Promise, resolves when the player closes it. Full-screen, plain DOM, page scrolling locked.
 *
 * Both numbers come from the game's round seed, which the points engine issues to a signed-in player. So the engine can work out on its own
 * whether a round earned a bonus and which cups the Plinko round picks (the Plinko table picks each prize from its seed first and only then
 * steers the ball), without replaying any physics. Nothing here touches src/sim/, and nothing is counted or sent: the Plinko page shows its
 * prizes only, until the points decisions are made with the engine side.
 */
(function (GB) {
  'use strict';

  const cfg = () => (GB.CONFIG && GB.CONFIG.plinkoBonus) || {};
  function mix(n) {   // a small integer hash (same each time for the same seed)
    let h = (n >>> 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  /** True inside a store app's own web view (Capacitor). */
  const inApp = () => { const C = globalThis.Capacitor; return !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform()); };
  // Test switch (build 120; Tokin, Dec 28: "Add the test switch"): ?plinko=1 in the game's address opens the bonus round after the next finished
  // game, once per page load, even with the chance switched off, so he can see the whole ending. Web only (not the store apps), shown as a
  // test, and nothing is counted: when prizes count later, the engine works the roll out from the round's seed itself, so this can't earn anything.
  let testUsed = false, testShown = false;
  const testOn = () => !inApp() && new URLSearchParams((globalThis.location || {}).search || '').get('plinko') === '1';
  function roll(seed) {
    if (!testUsed && testOn()) { testUsed = testShown = true; return true; }
    const c = cfg();
    if (c.enabled !== true || !Number.isFinite(seed)) return false;
    if (c.app !== true && inApp()) return false;   // the store apps don't carry the Plinko page yet (CONFIG.plinkoBonus.app)
    const n = Math.max(1, Math.round(c.oneIn || 39));
    return mix(seed) % n === 0;
  }
  const bonusSeed = seed => (mix((seed >>> 0) ^ 0x504c4e4b) & 0x7fffffff) || 1;

  const CSS = `
.gb-pkb { position: fixed; inset: 0; z-index: 9000; background: rgba(8, 4, 18, 0.94); display: flex; flex-direction: column; align-items: center;
  justify-content: center; opacity: 0; transition: opacity .35s ease; font-family: Inter, system-ui, sans-serif; color: #efe8ff; }
.gb-pkb.gb-in { opacity: 1; }
.gb-pkb-card { width: min(88vw, 340px); background: #1a0f2e; border: 1px solid rgba(190, 160, 255, 0.25); border-radius: 18px; padding: 22px 20px 16px; text-align: center; }
.gb-pkb-card h2 { margin: 0 0 8px; font-size: 22px; color: #ffd34d; letter-spacing: .5px; }
.gb-pkb-card p { margin: 0 0 16px; font-size: 14px; line-height: 1.4; color: #cfc3ee; }
.gb-pkb-play { display: block; width: 100%; border: 0; border-radius: 12px; padding: 12px; font: 700 16px Inter, system-ui, sans-serif; color: #1a0f2e; background: #ffd34d; cursor: pointer; }
.gb-pkb-link { background: none; border: 0; color: #cfc3ee; font: 13px Inter, system-ui, sans-serif; text-decoration: underline; cursor: pointer; padding: 10px; }
.gb-pkb-frame { width: 100%; height: 100%; border: 0; opacity: 0; transition: opacity .35s ease; background: transparent; }
.gb-pkb-frame.gb-in { opacity: 1; }
.gb-pkb-top { position: absolute; top: max(6px, env(safe-area-inset-top)); right: 8px; z-index: 1; }
`;
  let styled = false, open = false;

  function show({ seed } = {}) {
    if (open || typeof document === 'undefined') return Promise.resolve(false);
    open = true;
    const test = testShown; testShown = false;   // opened by the test switch (?plinko=1)
    if (!styled) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); styled = true; }
    const root = document.createElement('div'), body = document.body, keep = body.style.overflow;
    root.className = 'gb-pkb'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Plinko bonus round');
    root.innerHTML = '<div class="gb-pkb-card"><h2>Bonus round!' + (test ? ' (test)' : '') + '</h2><p>Your game unlocked a Plinko bonus round. Prizes are shown for now, nothing is counted yet.</p>' +
      '<button class="gb-pkb-play" type="button">Play</button><button class="gb-pkb-link" type="button" data-close>Not now</button></div>';
    body.style.overflow = 'hidden';   // modals lock the page's scrolling
    const stopKeys = e => { if (e.key === 'Escape') close(); e.stopPropagation(); };   // the game's keys wait while it is open
    addEventListener('keydown', stopKeys, true);
    body.appendChild(root);
    requestAnimationFrame(() => root.classList.add('gb-in'));
    let done;
    const finished = new Promise(r => { done = r; });
    function close(played) {
      if (!open) return;
      open = false;
      removeEventListener('keydown', stopKeys, true); removeEventListener('message', onMsg);
      root.classList.remove('gb-in');
      setTimeout(() => { root.remove(); body.style.overflow = keep; done(!!played); }, 360);
    }
    function onMsg(e) {
      if (e.source !== (frame && frame.contentWindow) || !e.data || e.data.type !== 'blinko-plinko') return;
      if (e.data.done && link) link.textContent = 'Done';
    }
    let frame = null, link = null;
    root.querySelector('[data-close]').addEventListener('click', () => close(false));
    root.querySelector('.gb-pkb-play').addEventListener('click', () => {
      root.innerHTML = '<div class="gb-pkb-top"><button class="gb-pkb-link" type="button">Close</button></div>';
      link = root.querySelector('.gb-pkb-link');
      link.addEventListener('click', () => close(true));
      frame = document.createElement('iframe');
      frame.className = 'gb-pkb-frame'; frame.title = 'Plinko bonus round';
      frame.addEventListener('load', () => frame.classList.add('gb-in'));   // fades in, never pops in
      frame.src = `plinko/index.html?bonus=1&seed=${bonusSeed(seed)}${test ? '&test=1' : ''}`;
      root.appendChild(frame);
      addEventListener('message', onMsg);
    });
    return finished;
  }

  GB.PlinkoBonus = { roll, bonusSeed, show, isOpen: () => open, testOn };
})(globalThis.GBlinko = globalThis.GBlinko || {});
