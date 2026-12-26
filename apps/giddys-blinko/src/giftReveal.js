/**
 * The gifted card reveal (Madden, Dec 25: "dramatic spotlight zoom top left spotlight switch on, right spotlight zoom switch on pan down card
 * shaded behind light flicker and turn reveal with prowess for gifted cards ... picture close up, quick zoom out reveal"; "Full screen and end
 * by zooming in to your card message"). Full screen, plain DOM and the Web Animations API (no Phaser, so it plays over the home screen in the
 * web game and in the store apps alike):
 *
 *   1. dark stage                     5. the lights flicker, the card comes out of the shade
 *   2. top left spotlight switches on 6. the card turns over with a lift, a burst of sparks and gold rays
 *   3. top right spotlight on          7. three slow close-ups, each gliding left to right, joined by a soft bloom of light
 *   4. the camera zooms out and pans      (Madden, Dec 26): the Giddy's logo at the top, the bottom of the card, then the picture;
 *                                         ("half speed and more elegant": long ease in and out, faint speed lines, no hard cuts)
 *                                         a fast zoom out, the card pulls back into focus, with the NEW CARD! tiles and the holo light
 *      down to the card, face down     8. the end: a push in on the card and the gift message, with COLLECT and LATER
 *      and shaded behind the lights
 *
 * The build-up follows the feel of a sports-card pack opening (Madden: "think like fifa football card reveals"), drawn all in Blinko's own look:
 * before the turn a glow in the card's rarity colour swells behind it and beams of that colour shoot up, so the player can guess how good
 * it is a moment before they see it (gold for an Original, purple for rare, teal for uncommon, silver-blue for common).
 *
 * A tap during 1 to 7 skips to the end. "Motion effects" off in Settings or the phone's reduce-motion setting (GB.Motion) plays a calm
 * version: the lights fade up, the card cross-fades from its back to its face, then the end. The NEW CARD! letter tiles of the round's reveal
 * (view/newCardStrip.js, drawn here in the same navy foam) show only for a card not in the player's collection yet (isNew), and the holo
 * strip gets its light pass (view/holoStrip.js).
 *
 *   GB.GiftReveal.show({ face, back, name, message, from, isNew, holoY, rarity, peel, ok, later, reduced, voice, sound }) -> Promise<boolean>  true on COLLECT
 *     voice: a voice clip's address played over the reveal (CONFIG.gifts.voice); sound: a GB.Sound to use (else it makes its own)
 *     The sounds and their timing live in src/giftRevealSound.js.
 *     peel: the card has a peelable sticker (Golden Giddy), under: the picture printed under it (kind.underImage): at the end the strip
 *       lifts a short way from the round badge and sticks back, twice, drawn exactly as the live peel draws it (view/cardPeel.js)
 *   GB.GiftReveal.PLAN   the timeline (ms from the start), the one place to change the pacing
 *
 * src/cardGifts.js uses it when CONFIG.gifts.reveal is on and the page has a document; otherwise it keeps the plain gift window.
 */
(function (GB) {
  'use strict';

  // The timeline, in ms from the start. Each step starts at `at` and lasts `ms`.
  const PLAN = Object.freeze({
    spotLeft: { at: 250, ms: 420 },     // switches on with a stutter
    spotRight: { at: 900, ms: 420 },
    panDown: { at: 1250, ms: 1050 },    // from up in the lights, down to the card
    flicker: { at: 2350, ms: 650 },     // the lights flicker and the card comes out of the shade
    turn: { at: 3000, ms: 800 },        // the card turns over; sparks at the halfway point
    // The three close-ups run at half the speed of the first version (Madden, Dec 26: "half speed and more elegant"). Each is joined to
    // the next by BLOOM ms of soft light that starts just before the cut, so the jump never shows.
    panLogo: { at: 3850, ms: 840 },     // close up, gliding left to right across the Giddy's logo at the top of the card
    panBottom: { at: 4830, ms: 1120 },  // the strip panel's two sticker pads, as the large card's peel showcase does it, gliding from one to the other
    panPicture: { at: 6090, ms: 840 },  // then across the picture
    zoomOut: { at: 7070, ms: 520 },     // a quick zoom out to the whole card, which pulls back into focus; tiles and holo light
    end: { at: 7700, ms: 650 },         // the card and the message, with the buttons
  });
  const BLOOM = 140;   // the soft light between close-ups: it rises over BLOOM ms before a cut and fades over 2.5 x BLOOM after it
  const CALM = Object.freeze({ lights: { at: 0, ms: 500 }, face: { at: 400, ms: 500 }, end: { at: 900, ms: 400 } });
  const NAVY = '#1b1437', GOLD = '#f5c242', PINK = '#d6249f', INK = '#fff', MUTED = '#b9add9';
  // The build-up's colour per rarity ('original' for the Originals collection).
  const GLOW = Object.freeze({ common: '#9fc4ff', uncommon: '#4fe0c2', rare: '#b07cff', epic: '#ff6ad5', original: '#f5c242' });
  const ART = { w: 750, h: 1050 }, HOLO = { x: 152, w: 276, h: 65 };   // the holo panel on the face art (view/holoStrip.js); its top is the card's holoY

  const CSS = `
.gr-stage{position:fixed;inset:0;z-index:45;background:#05030c;overflow:hidden;color:${INK};font:15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.gr-camera{position:absolute;inset:0;transform-origin:50% 0;transform:translateY(18%) scale(1.9);will-change:transform}
.gr-calm .gr-camera{transform:none}
/* The spotlights, made to look like light (Madden, Dec 26: soft edges, haze and dust, light spill, breathing). The wrapper blurs what the cone
   inside it cuts out, so the beam's sides feather off instead of ending in a hard line; a wider, fainter halo sits round each beam; haze and
   slow dust float inside the beam only; the cone's brightness breathes very slightly once the lights have settled. */
.gr-spot{position:absolute;top:-4%;width:120%;height:110%;pointer-events:none;opacity:0;mix-blend-mode:screen;filter:blur(14px)}
.gr-spot.l{left:-10%}.gr-spot.r{right:-10%}
.gr-cone,.gr-halo{position:absolute;inset:0;overflow:hidden}
.gr-spot.l .gr-cone{clip-path:polygon(5% 0,15% 0,64% 74%,36% 78%);background:linear-gradient(152deg,rgba(255,244,214,.62),rgba(255,226,160,.2) 52%,rgba(255,226,160,0) 84%)}
.gr-spot.r .gr-cone{clip-path:polygon(85% 0,95% 0,64% 78%,36% 74%);background:linear-gradient(-152deg,rgba(255,244,214,.62),rgba(255,226,160,.2) 52%,rgba(255,226,160,0) 84%)}
.gr-spot.l .gr-halo{clip-path:polygon(0 0,20% 0,74% 80%,26% 84%);background:linear-gradient(152deg,rgba(255,236,200,.16),rgba(255,226,160,0) 75%)}
.gr-spot.r .gr-halo{clip-path:polygon(80% 0,100% 0,74% 84%,26% 80%);background:linear-gradient(-152deg,rgba(255,236,200,.16),rgba(255,226,160,0) 75%)}
.gr-haze{position:absolute;inset:-10%;background:radial-gradient(ellipse 18% 9% at 30% 30%,rgba(255,255,255,.10),transparent),radial-gradient(ellipse 22% 10% at 55% 52%,rgba(255,255,255,.08),transparent),radial-gradient(ellipse 16% 8% at 42% 68%,rgba(255,255,255,.07),transparent)}
.gr-dust{position:absolute;width:3px;height:3px;border-radius:50%;background:rgba(255,248,225,.85);box-shadow:0 0 4px rgba(255,240,200,.8)}
.gr-spill{position:absolute;top:var(--gr-floor);width:min(46vw,280px);height:9vh;transform:translate(-50%,-55%);background:radial-gradient(ellipse at center,rgba(255,222,160,.30),rgba(255,222,160,0) 70%);opacity:0;pointer-events:none;filter:blur(4px)}
.gr-warm{position:absolute;inset:0;border-radius:6%;box-shadow:-14px 6px 34px -8px rgba(255,214,150,.42),14px 6px 34px -8px rgba(255,214,150,.42);opacity:0;pointer-events:none}
.gr-peel{position:absolute;inset:0;pointer-events:none}
.gr-peel img{position:absolute;inset:0;width:100%;height:100%;display:block}
.gr-peel b{position:absolute;inset:0;display:block}
.gr-peel .sh{background:rgba(20,12,2,.45);transform:translate(0.667%,0.381%)}
.gr-peel .fl{background:#e6e1d4}
.gr-lamp{position:absolute;top:1.5%;width:26px;height:26px;border-radius:50%;background:radial-gradient(circle,#fffbe8 0,#ffd97a 45%,rgba(255,200,90,0) 72%);opacity:.15;pointer-events:none}
.gr-lamp.l{left:6%}.gr-lamp.r{right:6%}
.gr-pool{position:absolute;left:50%;top:var(--gr-floor);width:min(90vw,560px);height:12vh;transform:translate(-50%,-50%);background:radial-gradient(ellipse at center,rgba(255,230,170,.35),rgba(255,230,170,0) 70%);opacity:0;pointer-events:none}
.gr-col{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:max(18px,env(safe-area-inset-top)) 18px max(18px,env(safe-area-inset-bottom));box-sizing:border-box}
.gr-head{text-align:center;opacity:0;margin-bottom:10px}
.gr-head b{display:block;color:${GOLD};font-size:21px;letter-spacing:.06em}
.gr-head span{color:${MUTED};font-size:13px}
.gr-card{position:relative;width:var(--gr-w);aspect-ratio:5/7;perspective:1100px;flex:none}
/* The turning card: nothing in this 3D tree may have a filter, blend mode or opacity, which would flatten it and show the back through */
.gr-flip{position:absolute;inset:0;transform-style:preserve-3d;will-change:transform}
.gr-side{position:absolute;inset:0;border-radius:6%;overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden;box-shadow:0 18px 40px rgba(0,0,0,.6)}
.gr-side.face{transform:rotateY(180deg)}
.gr-shade{position:absolute;inset:0;background:#000;opacity:.82;pointer-events:none}
.gr-calm .gr-shade{opacity:0}
.gr-side img{position:absolute;inset:0;width:100%;height:100%;display:block}
.gr-holo{position:absolute;overflow:hidden;border-radius:6px;pointer-events:none}
.gr-holo i{position:absolute;top:-20%;bottom:-20%;width:40%;left:-60%;background:linear-gradient(100deg,rgba(255,170,235,0),rgba(255,190,240,.45),rgba(190,230,255,.5),rgba(200,255,225,.4),rgba(200,255,225,0));transform:skewX(-18deg)}
.gr-glow{position:absolute;left:50%;top:50%;width:190%;aspect-ratio:1;transform:translate(-50%,-50%) scale(.4);border-radius:50%;background:radial-gradient(circle,var(--gr-c) 0,color-mix(in srgb,var(--gr-c) 35%,transparent) 32%,transparent 66%);opacity:0;pointer-events:none;mix-blend-mode:screen}
.gr-beam{position:absolute;bottom:40%;width:9%;height:140vh;transform-origin:50% 100%;background:linear-gradient(to top,var(--gr-c),color-mix(in srgb,var(--gr-c) 30%,transparent) 50%,transparent);filter:blur(3px);opacity:0;pointer-events:none;mix-blend-mode:screen}
.gr-rays{position:absolute;left:50%;top:50%;width:260%;aspect-ratio:1;transform:translate(-50%,-50%);background:repeating-conic-gradient(rgba(245,194,66,.32) 0 6deg,rgba(245,194,66,0) 6deg 18deg);-webkit-mask:radial-gradient(circle,#000 0,transparent 62%);mask:radial-gradient(circle,#000 0,transparent 62%);opacity:0;pointer-events:none}
.gr-spark{position:absolute;left:50%;top:50%;width:7px;height:7px;margin:-3.5px;border-radius:50%;background:#fff6cf;box-shadow:0 0 8px 2px ${GOLD};opacity:0;pointer-events:none}
.gr-name{margin-top:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:0}
.gr-tiles{display:flex;gap:3px;margin-top:8px;padding:5px;border-radius:8px;background:#141033;box-shadow:inset 0 2px 5px rgba(0,0,0,.6);opacity:0}
.gr-tiles span{transform:rotateY(180deg);width:22px;height:30px;border-radius:4px;display:grid;place-items:center;font:800 17px system-ui,sans-serif;color:${NAVY};background:linear-gradient(#fff3c4,${GOLD});backface-visibility:hidden}
.gr-tiles span.gap{background:transparent}
.gr-calm .gr-tiles span{transform:none}
.gr-msg{margin-top:12px;width:min(88vw,420px);box-sizing:border-box;padding:12px 14px;border-radius:16px;background:#241a47;border:2px solid rgba(245,194,66,.45);white-space:pre-line;overflow-wrap:anywhere;max-height:24vh;overflow-y:auto;opacity:0}
.gr-btns{display:flex;gap:10px;margin-top:14px;width:min(88vw,420px);opacity:0}
.gr-btns button{flex:1;min-height:50px;border-radius:999px;border:3px solid ${GOLD};font:800 16px system-ui,sans-serif;letter-spacing:.06em;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.gr-btns .later{background:transparent;color:${GOLD}}.gr-btns .collect{background:${PINK};color:#fff}
.gr-btns button:focus-visible{outline:3px solid #fff;outline-offset:3px}
.gr-scan{position:absolute;left:0;right:0;overflow:hidden;pointer-events:none}
.gr-scan i{position:absolute;top:0;bottom:0;width:5.9%;left:0;background:linear-gradient(90deg,rgba(255,250,235,0),rgba(255,250,235,.95),rgba(255,250,235,0));opacity:0}
.gr-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}
.gr-lines{position:absolute;inset:-20%;background:repeating-conic-gradient(rgba(255,255,255,.55) 0 .6deg,rgba(255,255,255,0) .6deg 7deg);-webkit-mask:radial-gradient(circle,transparent 0 34%,#000 70%);mask:radial-gradient(circle,transparent 0 34%,#000 70%);opacity:0;pointer-events:none}
.gr-skip{position:absolute;right:14px;bottom:max(14px,env(safe-area-inset-bottom));color:${MUTED};font-size:12px;opacity:.7;pointer-events:none}
`;

  /**
   * Waits until the card pictures are decoded (at most `ms`), then one frame. On a first play the pictures are not in the phone's cache yet,
   * and a timeline that starts at once draws them half loaded under its blurs and zooms: choppy, in squares (Madden, Dec 26).
   */
  function picturesReady(imgs, ms) {
    const one = i => (typeof i.decode === 'function' ? i.decode() : new Promise(r => { if (i.complete) r(); else { i.addEventListener('load', r); i.addEventListener('error', r); } })).catch(() => {});
    const all = Promise.all(imgs.filter(i => i && i.src).map(one));
    const frame = () => new Promise(r => (globalThis.requestAnimationFrame || (f => setTimeout(f, 16)))(() => r()));
    return Promise.race([all, new Promise(r => setTimeout(r, ms))]).then(frame);
  }

  /** One animation on an element; returns it (finished with .finished, skipped with .finish()). */
  function anim(list, el, frames, { at = 0, ms = 300, ease = 'cubic-bezier(.2,.8,.2,1)' } = {}) {
    if (!el || typeof el.animate !== 'function') return null;
    // fill forwards only: before its start an animation leaves the element as the CSS (or the last finished step) has it, so several steps
    // on one property (the camera's pan, close-up and zoom out) hand over cleanly instead of the last one's first frame showing all along
    const a = el.animate(frames, { duration: Math.max(1, ms), delay: at, easing: ease, fill: 'forwards' });
    list.push(a);
    return a;
  }

  // ---- the peel hint, copied from the live sticker peel (view/cardPeel.js; Madden, Dec 26: "copy the peel loft from the actual live peel") ----
  // The strip lifts from the round badge a short way, as a finger drags it, folding back on itself and showing a sliver of what is printed
  // underneath, then sticks back with the release's spring; twice. Same shape, fold and colours as the live peel, as CSS clip paths.
  const PEEL_HINT = Object.freeze({ lift: 0.16, liftMs: 420, holdMs: 260, gapMs: 520, times: 2, points: 24 });

  /** The three layers' clip paths with the strip `r` of the way off (0..1), in % of the card (the live peel's paint()). */
  function peelShapes(r) {
    const G = GB.CardPeel.GEOMETRY, H = G.ART * 7 / 5;   // the face art is 750 x 1050
    const xr = G.STRIP.x0 + (G.STRIP.x1 - G.STRIP.x0) * r, from = G.BALL.x - G.RING + 0.5;
    const pct = (x, y) => `${((x / G.ART) * 100).toFixed(2)}% ${((y / H) * 100).toFixed(2)}%`;
    const top = [], bottom = [];
    for (let k = 0; k <= PEEL_HINT.points; k++) {   // always the same number of points, so the browser can blend one shape into the next
      const x = xr - (xr - from) * (k / PEEL_HINT.points), e = xr > from ? G.edge(x) : null;
      if (!e) { top.push(pct(xr, G.BALL.y)); bottom.push(pct(xr, G.BALL.y)); continue; }
      const fx = xr + (xr - x) * G.FOLD;
      top.push(pct(fx, e[0])); bottom.push(pct(fx, e[1]));
    }
    const flap = `polygon(${top.concat(bottom.reverse()).join(',')})`;
    const right = r > 0 ? 100 - (xr / G.ART) * 100 : 100;   // nothing of the printed panel shows until the strip has started to come off
    const under = `inset(${((G.STRIP.y0 / H) * 100).toFixed(2)}% ${right.toFixed(2)}% ${(100 - (G.STRIP.y1 / H) * 100).toFixed(2)}% 0)`;
    return { flap, under };
  }
  function peelLayers(set, r) {
    const sh = peelShapes(r);
    set.under.style.clipPath = set.under.style.webkitClipPath = sh.under;
    set.flap.style.clipPath = set.flap.style.webkitClipPath = set.shadow.style.clipPath = set.shadow.style.webkitClipPath = sh.flap;
  }
  /** The hint's keyframes: the lift (Quad.easeOut, like the drag settling), a hold, then back (Back.easeOut, the live release's spring). */
  function peelHint(set, list, at) {
    const quadOut = t => 1 - (1 - t) * (1 - t), backOut = t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
    const back = GB.CardPeel.RELEASE.back, cycle = PEEL_HINT.liftMs + PEEL_HINT.holdMs + back + PEEL_HINT.gapMs, total = cycle * PEEL_HINT.times;
    const rAt = ms => {
      const t = ms % cycle;
      if (t < PEEL_HINT.liftMs) return PEEL_HINT.lift * quadOut(t / PEEL_HINT.liftMs);
      if (t < PEEL_HINT.liftMs + PEEL_HINT.holdMs) return PEEL_HINT.lift;
      if (t < PEEL_HINT.liftMs + PEEL_HINT.holdMs + back) return Math.max(0, PEEL_HINT.lift * (1 - backOut((t - PEEL_HINT.liftMs - PEEL_HINT.holdMs) / back)));
      return 0;
    };
    const steps = Math.ceil(total / 30), frames = { under: [], flap: [] };
    for (let i = 0; i <= steps; i++) {
      const ms = Math.min(total - 1, (i / steps) * total), sh = peelShapes(rAt(ms)), offset = i / steps;
      frames.under.push({ offset, clipPath: sh.under }); frames.flap.push({ offset, clipPath: sh.flap });
    }
    const opts = { at, ms: total, ease: 'linear' };
    anim(list, set.under, frames.under, opts); anim(list, set.flap, frames.flap, opts); anim(list, set.shadow, frames.flap, opts);
  }

  function show(o = {}) {
    const doc = globalThis.document;
    if (!doc || !doc.body) return Promise.resolve(null);   // no page: the caller falls back to the plain window
    const reduced = o.reduced !== undefined ? !!o.reduced : !!(GB.Motion && !GB.Motion.enabled(o.settings || {}));
    if (!doc.getElementById('gr-style')) { const s = doc.createElement('style'); s.id = 'gr-style'; s.textContent = CSS; doc.head.appendChild(s); }
    const el = (tag, cls, parent, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };

    // ---- the stage ----
    const stage = el('div', reduced ? 'gr-stage gr-calm' : 'gr-stage', null);
    stage.setAttribute('role', 'dialog'); stage.setAttribute('aria-modal', 'true'); stage.setAttribute('aria-label', `${o.title || 'A gift for you'}: ${o.name || 'a card'}`);
    const vw = globalThis.innerWidth || 390, vh = globalThis.innerHeight || 844;
    const w = Math.round(Math.min(vw * 0.62, vh * 0.36, 300));
    stage.style.setProperty('--gr-w', `${w}px`);
    const camera = el('div', 'gr-camera', stage);
    const lampL = el('div', 'gr-lamp l', camera), lampR = el('div', 'gr-lamp r', camera);
    const spotL = el('div', 'gr-spot l', camera), spotR = el('div', 'gr-spot r', camera);
    const cones = [spotL, spotR].map(sp => { el('div', 'gr-halo', sp); const c = el('div', 'gr-cone', sp); el('div', 'gr-haze', c); return c; });
    // slow dust in each beam: specks along the beam's middle (they only show inside the cone, which clips them)
    const dust = reduced ? [] : cones.flatMap((c, side) => Array.from({ length: 7 }, (_, i) => {
      const d = el('div', 'gr-dust', c), t = (i + 0.5) / 7;   // t: how far down the beam
      d.style.left = `${(side ? 90 - 26 * t : 10 + 26 * t) + ((i * 37) % 9) - 4}%`; d.style.top = `${70 * t + ((i * 53) % 7)}%`; d.style.opacity = String(0.35 + (i % 3) * 0.2);
      return d;
    }));
    const col = el('div', 'gr-col', camera);
    const head = el('div', 'gr-head', col);
    el('b', null, head, o.title || 'A GIFT FOR YOU'); el('span', null, head, o.from || 'From Giddy\u2019s');
    const card = el('div', 'gr-card', col);
    stage.style.setProperty('--gr-c', GLOW[o.rarity] || GLOW.rare);
    const glow = el('div', 'gr-glow', card);
    const beams = reduced ? [] : [-34, -16, 0, 16, 34].map((deg, i) => { const b = el('div', 'gr-beam', card); b.style.left = `${45.5 + (i - 2) * 9}%`; b.style.transform = `rotate(${deg}deg) scaleY(0)`; b.dataset.deg = deg; return b; });
    const rays = el('div', 'gr-rays', card);
    const warm = el('div', 'gr-warm', card);   // the beams warming the card's edges (behind the card, outside its 3D turn)
    const flip = el('div', 'gr-flip', card);
    const backSide = el('div', 'gr-side back', flip), faceSide = el('div', 'gr-side face', flip);
    const back = el('img', null, backSide); back.alt = ''; if (o.back) back.src = o.back;
    const face = el('img', null, faceSide); face.alt = o.name ? `${o.name} card` : ''; if (o.face) face.src = o.face;
    face.addEventListener('error', () => { face.style.visibility = 'hidden'; });
    const holo = el('div', 'gr-holo', faceSide); el('i', null, holo);
    const hy = Number(o.holoY) || 924;   // the holo panel's place on the face, in the art's units (view/holoStrip.js)
    Object.assign(holo.style, { left: `${(HOLO.x / ART.w) * 100}%`, top: `${(hy / ART.h) * 100}%`, width: `${(HOLO.w / ART.w) * 100}%`, height: `${(HOLO.h / ART.h) * 100}%` });
    // the light that runs across the printed strip panel in the bottom close-up (view/cardPeel.js showcase: PANEL_Y 921.5, PANEL_H 59)
    const scan = el('div', 'gr-scan', faceSide); el('i', null, scan);
    Object.assign(scan.style, { top: `${((921.5 - 29.5) / ART.h) * 100}%`, height: `${(59 / ART.h) * 100}%` });
    // a peelable card's sticker: the peel hint at the end (peelHint below). Three layers over the face, as view/cardPeel.js paints them: the
    // printed panel as far as the strip has come off, the flap's shadow, the flap (the strip folded back on itself). The reveal never peels it.
    const peelSet = o.peel && o.under && GB.CardPeel && GB.CardPeel.GEOMETRY ? (() => {
      const box = el('div', 'gr-peel', faceSide), under = el('img', null, box);
      under.src = o.under; under.alt = '';
      return { under, shadow: el('b', 'sh', box), flap: el('b', 'fl', box) };
    })() : null;
    if (peelSet) peelLayers(peelSet, 0);
    const shades = [el('div', 'gr-shade', backSide), el('div', 'gr-shade', faceSide)];   // the card in the shade until the lights catch it
    const sparks = Array.from({ length: reduced ? 0 : 16 }, () => el('div', 'gr-spark', card));
    const nameEl = el('div', 'gr-name', col, o.name || '');
    const tiles = o.isNew === false ? null : el('div', 'gr-tiles', col);
    if (tiles) for (const ch of 'NEW CARD!') { const t = el('span', ch === ' ' ? 'gap' : '', tiles, ch === ' ' ? '' : ch); t.setAttribute('aria-hidden', 'true'); }
    if (tiles) tiles.setAttribute('aria-label', 'New card');
    const msg = el('div', 'gr-msg', col, o.message || ''); if (!o.message) msg.style.display = 'none';
    const btns = el('div', 'gr-btns', col);
    const later = el('button', 'later', btns, o.later || 'LATER'); later.type = 'button';
    const collect = el('button', 'collect', btns, o.ok || 'COLLECT'); collect.type = 'button';
    const pool = el('div', 'gr-pool', camera);
    const spills = [el('div', 'gr-spill', camera), el('div', 'gr-spill', camera)];   // where each beam lands, beside the card
    const lines = el('div', 'gr-lines', stage), flash = el('div', 'gr-flash', stage);   // speed lines and the flash between close-ups (outside the camera)
    const hint = reduced ? null : el('div', 'gr-skip', stage, GB.say ? GB.say('Tap to skip') : 'Tap to skip');
    doc.body.appendChild(stage);
    // the floor light sits under the card wherever the layout put it, and the close-up aims at its picture (the upper part of the face).
    // The camera is scaled while this is measured, so the card's place is worked back to the unscaled layout.
    let picY = 0.32, cardBox = { x: 0.2, y: 0.17, w: 0.6, h: 0.4 };   // the card's place on the unscaled screen, as fractions of it
    try {
      const r = card.getBoundingClientRect(), s0 = reduced ? 1 : 1.9, t0 = reduced ? 0 : 0.18 * vh;   // the camera's starting transform (CSS)
      const top = (r.top - t0) / s0, h = r.height / s0;
      stage.style.setProperty('--gr-floor', `${Math.round(top + h + 6)}px`);
      picY = Math.min(0.6, Math.max(0.15, (top + h * 0.38) / vh));
      const left = (r.left - vw / 2) / s0 + vw / 2;   // the camera scales from the top middle
      cardBox = { x: left / vw, y: top / vh, w: (r.width / s0) / vw, h: h / vh };
      spills[0].style.left = `${left + 4}px`; spills[1].style.left = `${left + r.width / s0 - 4}px`;
    } catch (e) { /* no layout: the defaults */ }

    // ---- the timeline ----
    const run = [], endRun = [], ambient = [];   // ambient: the breathing and the dust, which keep going and are never skipped
    const P = PLAN;
    let ended = false, closed = false;
    if (reduced) {
      anim(run, spotL, [{ opacity: 0 }, { opacity: 0.75 }], CALM.lights);
      anim(run, spotR, [{ opacity: 0 }, { opacity: 0.75 }], CALM.lights);
      flip.style.transformStyle = 'flat';   // no turn here: the face simply fades in over the back
      faceSide.style.transform = 'none'; faceSide.style.opacity = '0';
      anim(run, faceSide, [{ opacity: 0 }, { opacity: 1 }], CALM.face);
      anim(run, pool, [{ opacity: 0 }, { opacity: 1 }], CALM.lights);
      anim(run, glow, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(1)' }, { opacity: 0.35, transform: 'translate(-50%,-50%) scale(1)' }], CALM.face);
      spills.forEach(sp => anim(run, sp, [{ opacity: 0 }, { opacity: 1 }], CALM.lights));
      anim(run, warm, [{ opacity: 0 }, { opacity: 1 }], CALM.face);
    } else {
      const on = [{ opacity: 0 }, { opacity: 0.9, offset: 0.12 }, { opacity: 0.15, offset: 0.24 }, { opacity: 0.85, offset: 0.4 }, { opacity: 0.3, offset: 0.52 }, { opacity: 0.8 }];
      anim(run, spotL, on, { ...P.spotLeft, ease: 'linear' });
      anim(run, lampL, [{ opacity: 0.15 }, { opacity: 1 }], { ...P.spotLeft, ease: 'steps(3)' });
      anim(run, spotR, on, { ...P.spotRight, ease: 'linear' });
      anim(run, lampR, [{ opacity: 0.15 }, { opacity: 1 }], { ...P.spotRight, ease: 'steps(3)' });
      // the camera starts up in the lights, then zooms out and pans down to the card (face down, in the shade)
      // (the camera scales from the top of the screen: translateY(18%) scale(1.9) shows the lamps above the card; translateY(t) scale(s) puts a point at y on screen at t + s * y)
      anim(run, camera, [{ transform: 'translateY(18%) scale(1.9)' }, { transform: 'translateY(-4%) scale(1.08)' }], { ...P.panDown, ease: 'cubic-bezier(.45,0,.2,1)' });
      // flicker: the lights stutter, and each flash catches the card a little more
      const flick = [{ opacity: 0.8 }, { opacity: 0.1, offset: 0.15 }, { opacity: 0.95, offset: 0.3 }, { opacity: 0.2, offset: 0.45 }, { opacity: 1, offset: 0.62 }, { opacity: 0.35, offset: 0.75 }, { opacity: 1 }];
      anim(run, spotL, flick, { ...P.flicker, ease: 'linear' });
      anim(run, spotR, flick, { ...P.flicker, ease: 'linear' });
      // the shade is a dark layer on each side of the card that fades as the lights catch it (no filter in the 3D card: see the CSS)
      shades.forEach(sh => anim(run, sh, [{ opacity: 0.82 }, { opacity: 0.3, offset: 0.3 }, { opacity: 0.7, offset: 0.45 }, { opacity: 0 }], { ...P.flicker, ease: 'linear' }));
      anim(run, pool, [{ opacity: 0 }, { opacity: 1 }], P.flicker);
      spills.forEach(sp => anim(run, sp, [{ opacity: 0 }, { opacity: 1 }], P.flicker));
      // the warm edges come once the card has turned: they sit outside the 3D turn, so during it they would outline an empty card (Madden, Dec 26)
      anim(run, warm, [{ opacity: 0 }, { opacity: 1 }], { at: P.turn.at + P.turn.ms, ms: 600 });
      // once the lights have settled they breathe a very little, out of step with each other, and the dust drifts
      const settled = P.flicker.at + P.flicker.ms;
      cones.forEach((c, i) => { const a = c.animate ? c.animate([{ opacity: 1 }, { opacity: 0.84 }, { opacity: 1 }], { duration: 3400 + i * 700, delay: settled + i * 500, iterations: Infinity, easing: 'ease-in-out' }) : null; if (a) ambient.push(a); });
      dust.forEach((d, i) => { const a = d.animate ? d.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${(i % 2 ? 1 : -1) * (6 + (i % 4) * 3)}px, ${-10 - (i % 5) * 4}px)` }, { transform: 'translate(0,0)' }], { duration: 5200 + (i % 4) * 900, delay: -(i * 610), iterations: Infinity, easing: 'ease-in-out' }) : null; if (a) ambient.push(a); });
      // the build-up: the rarity glow swells behind the card, then the beams shoot up just before the turn
      anim(run, glow, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.4)' }, { opacity: 0.55, transform: 'translate(-50%,-50%) scale(.8)', offset: 0.6 }, { opacity: 0.9, transform: 'translate(-50%,-50%) scale(1)' }], { at: P.flicker.at + 150, ms: P.turn.at - P.flicker.at, ease: 'ease-in' });
      beams.forEach((b, i) => anim(run, b, [{ opacity: 0, transform: `rotate(${b.dataset.deg}deg) scaleY(0)` }, { opacity: 0.85, transform: `rotate(${b.dataset.deg}deg) scaleY(1)`, offset: 0.35 }, { opacity: 0, transform: `rotate(${b.dataset.deg}deg) scaleY(1)` }], { at: P.turn.at - 260 + Math.abs(i - 2) * 45, ms: 1100, ease: 'cubic-bezier(.2,.9,.3,1)' }));
      anim(run, glow, [{ opacity: 0.9, transform: 'translate(-50%,-50%) scale(1)' }, { opacity: 0.35, transform: 'translate(-50%,-50%) scale(1.15)' }], { at: P.turn.at + P.turn.ms, ms: 900, ease: 'ease-out' });
      // the turn, with a lift; the face shows at the halfway point, where the sparks and the rays go off
      anim(run, flip, [{ transform: 'rotateY(0) translateZ(0) scale(1)' }, { transform: 'rotateY(100deg) translateZ(60px) scale(1.12)', offset: 0.55 }, { transform: 'rotateY(180deg) translateZ(0) scale(1)' }], { ...P.turn, ease: 'cubic-bezier(.5,0,.25,1.25)' });
      const half = P.turn.at + P.turn.ms * 0.5;
      anim(run, rays, [{ opacity: 0, transform: 'translate(-50%,-50%) rotate(0deg)' }, { opacity: 1, offset: 0.2 }, { opacity: 0, transform: 'translate(-50%,-50%) rotate(40deg)' }], { at: half, ms: 1500, ease: 'ease-out' });
      sparks.forEach((s, i) => {
        const a = (i / sparks.length) * Math.PI * 2, d = w * (0.75 + (i % 3) * 0.22);
        anim(run, s, [{ opacity: 1, transform: 'translate(0,0) scale(1)' }, { opacity: 0, transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(.3)` }], { at: half + (i % 4) * 25, ms: 700, ease: 'cubic-bezier(.1,.7,.3,1)' });
      });
      // a quick close-up on the picture, then a fast zoom out to the whole card
      // Three close-ups, each a pan from left to right across one part of the card. aim(fx, fy, s): the camera transform that puts the point
      // fx, fy of the card (0..1 across and down it) in the middle of the screen at scale s (it scales from the top middle of the screen).
      const aim = (fx, fy, sc) => {
        const px = cardBox.x + fx * cardBox.w, py = cardBox.y + fy * cardBox.h;
        return `translate(${((-sc * (px - 0.5)) * 100).toFixed(1)}%, ${((0.5 - sc * py) * 100).toFixed(1)}%) scale(${sc})`;
      };
      // The bottom one is the strip panel's sticker pads, the way the large card's peel showcase shows them (Madden, Dec 26: "mimic the
      // bottom ... we already use on large preview sticker peel", view/cardPeel.js SHOTS): in on the left pad with a slow push and drift,
      // then a smooth glide across to the right pad, each with a soft light running across the printed panel, kept inside it.
      // GLIDE: the share of panBottom spent moving from the left pad to the right one (the middle of the step).
      const strip = 921.5 / ART.h, PEEL = [{ x: 235 / 750, z: 3.1, sweep: [164, 492] }, { x: 596 / 750, z: 3.6, sweep: [510, 668] }];
      const GLIDE = 0.2, pad = (sh, from, to) => [[from, sh.x, strip, sh.z], [to, sh.x + 14 / 750, strip, sh.z * 1.07]];
      const SOFT = 'cubic-bezier(.42,0,.28,1)';   // a long, gentle ease in and out for every close-up
      const pans = [
        [P.panLogo, [[0, 0.22, 0.09, 3.4], [1, 0.78, 0.09, 3.4]]],
        [P.panBottom, [...pad(PEEL[0], 0, 0.5 - GLIDE / 2), ...pad(PEEL[1], 0.5 + GLIDE / 2, 1)]],
        [P.panPicture, [[0, 0.22, 0.42, 2.9], [1, 0.78, 0.42, 2.9]]],
      ];   // [step, [[when, across, down, zoom], ...]]
      pans.forEach(([step, path], i) => {
        // each segment eases on its own (a keyframe's easing runs to the next keyframe), so the pads push gently and the glide is smooth
        anim(run, camera, path.map(([offset, fx, fy, sc]) => ({ offset, transform: aim(fx, fy, sc), easing: SOFT })), { ...step, ease: 'linear' });
        anim(run, lines, [{ opacity: 0 }, { opacity: 0.22, offset: 0.3 }, { opacity: 0.08 }], { ...step, ease: 'ease-in-out' });   // faint speed lines
        // the bloom: soft light that rises just before the cut and lifts slowly after it, in place of a hard white flash
        anim(run, flash, [{ opacity: 0 }, { opacity: i ? 0.5 : 0.6, offset: 2 / 7 }, { opacity: 0 }], { at: step.at - BLOOM, ms: BLOOM * 3.5, ease: 'ease-in-out' });
      });
      const glideAt = P.panBottom.ms * (0.5 - GLIDE / 2), padMs = P.panBottom.ms * (0.5 - GLIDE / 2);
      PEEL.forEach((sh, k) => {   // each pad's light: across its part of the panel while the camera rests on that pad, brighter on the second
        const [x0, x1] = sh.sweep, peak = k ? 0.7 : 0.5;
        anim(run, scan.firstChild, [{ left: `${(x0 / 750) * 100}%`, opacity: 0 }, { opacity: peak, offset: 0.5 }, { left: `${((x1 - 44) / 750) * 100}%`, opacity: 0 }], { at: P.panBottom.at + k * (P.panBottom.ms - padMs), ms: k ? padMs : glideAt, ease: 'ease-in-out' });
      });
      anim(run, lines, [{ opacity: 0.25 }, { opacity: 0 }], { at: P.zoomOut.at, ms: 360, ease: 'ease-out' });
      anim(run, camera, [{ transform: aim(0.78, 0.42, 2.9) }, { transform: 'translateY(-4%) scale(1.08)' }], { ...P.zoomOut, ease: 'cubic-bezier(.3,.7,.2,1.06)' });
      // refocus: the face comes back from a blur, like a lens pulling sharp (the blur is on the picture, never on the turning card)
      anim(run, face, [{ filter: 'blur(7px)' }, { filter: 'blur(7px)', offset: 0.3 }, { filter: 'blur(1.5px)', offset: 0.7 }, { filter: 'blur(0)' }], { at: P.zoomOut.at, ms: 620, ease: 'ease-out' });
      anim(run, holo.firstChild, [{ left: '-60%' }, { left: '130%' }], { at: P.zoomOut.at + 150, ms: 900, ease: 'ease-in-out' });
      anim(run, nameEl, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { at: P.zoomOut.at + 150, ms: 300 });
      if (tiles) {
        anim(run, tiles, [{ opacity: 0, transform: 'rotateX(90deg)' }, { opacity: 1, transform: 'none' }], { at: P.zoomOut.at + 200, ms: 190 });
        [...tiles.children].forEach((t, i) => anim(run, t, [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0)' }], { at: P.zoomOut.at + 380 + i * 60, ms: 170 }));
      }
      if (hint) anim(run, hint, [{ opacity: 0.7 }, { opacity: 0.7 }, { opacity: 0 }], { at: 0, ms: P.end.at });
    }

    // the end: a push in on the card and the message, with the buttons (also where a skip lands)
    function toEnd() {
      if (ended) return; ended = true;
      run.forEach(a => { try { a.finish(); } catch (e) { /* already done */ } });
      const E = reduced ? { at: 0, ms: CALM.end.ms } : { at: 0, ms: P.end.ms };
      if (!reduced) anim(endRun, camera, [{ transform: 'translateY(-4%) scale(1.08)' }, { transform: 'translateY(0) scale(1)' }], { ...E, ease: 'cubic-bezier(.2,.8,.2,1)' });
      if (reduced) { anim(endRun, nameEl, [{ opacity: 0 }, { opacity: 1 }], E); if (tiles) anim(endRun, tiles, [{ opacity: 0 }, { opacity: 1 }], E); }
      [head, msg, btns].forEach((x, i) => anim(endRun, x, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { at: reduced ? 0 : 120 * i, ms: E.ms }));
      // the peel hint (it shows lifted, without moving, when motion is off)
      if (peelSet && reduced) peelLayers(peelSet, PEEL_HINT.lift * 0.7);
      if (peelSet && !reduced) peelHint(peelSet, endRun, E.ms + 300);
      if (hint) hint.remove();
      setTimeout(() => { try { collect.focus({ preventScroll: true }); } catch (e) { /* no focus */ } }, E.ms);
    }
    const lastAt = reduced ? CALM.end.at : P.end.at;
    // The timeline is built, then held on the dark stage until the card pictures are ready (picturesReady), so the first play is as smooth
    // as the next; the sound and the timer start with it. A tap before then skips to the end as usual.
    let timer = null, audio = { skip() {}, collect() {}, close() {}, unlock() {} };
    run.concat(ambient).forEach(a => a.pause());
    picturesReady([back, face, peelSet && peelSet.under], 1500).then(() => {
      ambient.forEach(a => a.play());
      if (ended || closed) return;
      run.forEach(a => a.play());
      timer = setTimeout(toEnd, lastAt);
      // sound (src/giftRevealSound.js): the effects timed to PLAN and the voice clip; any tap also unlocks the phone's audio
      if (GB.GiftRevealSound) audio = GB.GiftRevealSound.start({ plan: P, rarity: o.rarity, isNew: !!o.isNew, reduced, voice: o.voice, settings: o.settings, sound: o.sound });
    });
    stage.addEventListener('pointerdown', () => audio.unlock && audio.unlock());
    stage.addEventListener('click', e => { if (!ended && !btns.contains(e.target)) { clearTimeout(timer); audio.skip(); toEnd(); } });

    return new Promise(resolve => {
      const done = yes => {
        closed = true;
        clearTimeout(timer);
        const fade = stage.animate ? stage.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }) : null;
        audio.close();
        const gone = () => { ambient.forEach(a => a.cancel()); stage.remove(); resolve(yes); };
        if (fade && fade.finished) fade.finished.then(gone, gone); else gone();
        doc.removeEventListener('keydown', key);
      };
      const key = e => { if (e.key === 'Escape') { if (!ended) { audio.skip(); toEnd(); } else done(false); } };
      doc.addEventListener('keydown', key);
      collect.addEventListener('click', e => { e.stopPropagation(); if (ended) { audio.collect(); done(true); } });
      later.addEventListener('click', e => { e.stopPropagation(); if (ended) done(false); });
    });
  }

  GB.GiftReveal = { show, PLAN, CALM, GLOW, PEEL_HINT, peelShapes };
})(globalThis.GBlinko = globalThis.GBlinko || {});
