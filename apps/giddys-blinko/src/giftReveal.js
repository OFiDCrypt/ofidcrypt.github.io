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
 *   GB.GiftReveal.show({ face, back, name, message, from, isNew, holoY, rarity, peel, ok, later, reduced, voice, sound, logo, stage }) -> Promise<boolean>  true on COLLECT
 *     logo: the Giddy's Cards logo's address, shown over the heading (CONFIG.gifts.logo); none leaves it out
 *     stage: the stage picture's address (CONFIG.gifts.stage, src/giftRevealStage.js): drawn behind the card in place of the painted lights
 *     later: the second button's words; false shows only the ok button (title: the heading, default A GIFT FOR YOU)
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
  const LOGO_MIN_H = 600;   // shorter screens (an iPhone SE turned upright is 568) leave the Giddy's Cards logo out of the reveal
  // the logo picture's height over its width, the same one the card book uses (CONFIG.cardBook.look.logoAspect)
  const LOGO_ASPECT = (GB.CONFIG && GB.CONFIG.cardBook && GB.CONFIG.cardBook.look && GB.CONFIG.cardBook.look.logoAspect) || 236 / 960;
  const BLOOM = 140;   // the soft light between close-ups: it rises over BLOOM ms before a cut and fades over 2.5 x BLOOM after it
  const CALM = Object.freeze({ lights: { at: 0, ms: 500 }, face: { at: 400, ms: 500 }, end: { at: 900, ms: 400 } });
  const NAVY = '#1b1437', GOLD = '#f5c242', PINK = '#d6249f', INK = '#fff', MUTED = '#b9add9';
  // The build-up's colour per rarity ('original' for the Originals collection).
  const GLOW = Object.freeze({ common: '#9fc4ff', uncommon: '#4fe0c2', rare: '#b07cff', epic: '#ff6ad5', original: '#f5c242' });
  const ART = { w: 750, h: 1050 }, HOLO = { x: 152, w: 276, h: 65 };   // the holo panel on the face art (view/holoStrip.js); its top is the card's holoY

  const CSS = `
.gr-stage{position:fixed;inset:0;z-index:45;background:#05030c;overflow:hidden;color:${INK};font:15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;touch-action:manipulation;user-select:none;-webkit-user-select:none}
/* The camera moves over the whole stage, but only between 1.9 times (up in the lamps) and 1. The close-ups zoom the card alone (.gr-lens):
   a phone paints a zoomed layer again at its zoom, and a full-screen layer at nearly 4 times broke up on Android (Madden, Dec 29). No will-change
   either: it made the browser keep the first zoom's picture for the whole reveal. */
.gr-camera{position:absolute;inset:0;transform-origin:50% 0;transform:translateY(18%) scale(1.9)}
.gr-calm .gr-camera{transform:none}
/* The spotlights, made to look like light (Madden, Dec 26: soft edges, haze and dust, light spill, breathing). Each is a canvas painted once
   (src/giftRevealLights.js): no CSS filter or blend mode, which cost a full-size picture each in the phone's graphics memory at every zoom. */
.gr-spot{position:absolute;top:-4%;width:120%;height:110%;pointer-events:none;opacity:0}
.gr-spot.l{left:-10%}.gr-spot.r{right:-10%}
.gr-spot canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.gr-dust{position:absolute;width:3px;height:3px;border-radius:50%;background:rgba(255,248,225,.6);box-shadow:0 0 6px 1px rgba(255,240,200,.45)}
.gr-spill{position:absolute;top:var(--gr-floor);width:min(46vw,280px);height:9vh;transform:translate(-50%,-55%);background:radial-gradient(ellipse at center,rgba(255,222,160,.30),rgba(255,222,160,0) 70%);opacity:0;pointer-events:none}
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
/* The Giddy's Cards logo over the heading (o.logo): fades in once its picture has loaded, never pops in. The stage is always dark, so the
   white "Giddy's" needs no backing, in the light theme too. logoIn() keeps its room from the start. */
.gr-logo{display:block;width:min(46vw,170px);height:auto;margin:0 auto 6px;opacity:0;transition:opacity .5s ease}
.gr-logo.gr-in{opacity:1}
/* Soft shadows so the heading and the card's name read over the stage picture's lamps and floor at any screen shape (Madden, Jan 2): em
   units, so they grow and shrink with the text */
.gr-head b{display:block;color:${GOLD};font-size:21px;letter-spacing:.06em;text-shadow:-.18em 0 .4em rgba(0,0,0,.7),.18em 0 .4em rgba(0,0,0,.7),0 .05em .12em rgba(0,0,0,.55)}
.gr-head span{color:${MUTED};font-size:13px}
.gr-card{position:relative;width:var(--gr-w);aspect-ratio:5/7;flex:none}
/* The turning card: nothing in this 3D tree may have a filter, blend mode or opacity, which would flatten it and show the back through */
/* The lens: the close-ups zoom the card's two sides here (up to about 3.6 times), a card-sized layer, never the whole stage */
.gr-lens{position:absolute;inset:0;transform-origin:0 0;perspective:1100px}   /* perspective on the turning card's own parent, as 3D needs */
.gr-flip{position:absolute;inset:0;transform-style:preserve-3d}
.gr-side{position:absolute;inset:0;border-radius:6%;overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden;box-shadow:0 18px 40px rgba(0,0,0,.6)}
/* The face is turned away and hidden until the turn's halfway point (switched by the turn itself, so it never shows through mirrored where a
   browser draws the back face of a turned side; WebKit did in the pictures, Dec 29) */
.gr-side.face{transform:rotateY(180deg);visibility:hidden}
.gr-shade{position:absolute;inset:0;background:#000;opacity:.82;pointer-events:none}
.gr-calm .gr-shade{opacity:0}
.gr-side img{position:absolute;inset:0;width:100%;height:100%;display:block}
.gr-holo{position:absolute;overflow:hidden;border-radius:6px;pointer-events:none}
.gr-holo i{position:absolute;top:-20%;bottom:-20%;width:40%;left:-60%;background:linear-gradient(100deg,rgba(255,170,235,0),rgba(255,190,240,.45),rgba(190,230,255,.5),rgba(200,255,225,.4),rgba(200,255,225,0));transform:skewX(-18deg)}
.gr-glow{position:absolute;left:50%;top:50%;width:190%;aspect-ratio:1;transform:translate(-50%,-50%) scale(.4);border-radius:50%;background:radial-gradient(circle,var(--gr-c) 0,color-mix(in srgb,var(--gr-c) 35%,transparent) 32%,transparent 66%);opacity:0;pointer-events:none}
.gr-beam{position:absolute;bottom:40%;width:9%;height:140vh;transform-origin:50% 100%;background:radial-gradient(ellipse 50% 100% at 50% 100%,var(--gr-c),color-mix(in srgb,var(--gr-c) 30%,transparent) 50%,transparent);opacity:0;pointer-events:none}
.gr-rays{position:absolute;left:50%;top:50%;width:260%;height:auto;aspect-ratio:1;transform:translate(-50%,-50%);opacity:0;pointer-events:none;display:block}
.gr-spark{position:absolute;left:50%;top:50%;width:7px;height:7px;margin:-3.5px;border-radius:50%;background:#fff6cf;box-shadow:0 0 8px 2px ${GOLD};opacity:0;pointer-events:none}
.gr-name{margin-top:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:0;text-shadow:0 .07em .14em rgba(0,0,0,.9),0 0 .55em rgba(0,0,0,.65),0 0 1.1em rgba(0,0,0,.4)}
.gr-tiles{display:flex;gap:3px;margin-top:8px;padding:5px;border-radius:8px;background:#141033;box-shadow:inset 0 2px 5px rgba(0,0,0,.6);opacity:0}
.gr-tiles span{transform:rotateY(180deg);width:22px;height:30px;border-radius:4px;display:grid;place-items:center;font:800 17px system-ui,sans-serif;color:${NAVY};background:linear-gradient(#fff3c4,${GOLD});backface-visibility:hidden}
.gr-tiles span.gap{background:transparent}
.gr-calm .gr-tiles span{transform:none}
/* The message, centred across and down (Madden, Jan 2); the admin keeps gift messages to one short line (admin/gifts.js MAX) */
.gr-msg{margin-top:12px;width:min(88vw,420px);min-height:48px;box-sizing:border-box;padding:12px 14px;border-radius:16px;background:#241a47;border:2px solid rgba(245,194,66,.45);display:flex;align-items:center;justify-content:center;text-align:center;white-space:pre-line;overflow-wrap:anywhere;max-height:24vh;overflow-y:auto;opacity:0}
.gr-btns{display:flex;gap:10px;margin-top:14px;width:min(88vw,420px);opacity:0}
.gr-btns button{flex:1;min-height:50px;border-radius:999px;border:3px solid ${GOLD};font:800 16px system-ui,sans-serif;letter-spacing:.06em;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.gr-btns .later{background:transparent;color:${GOLD}}.gr-btns .collect{background:${PINK};color:#fff}
.gr-btns button:focus-visible{outline:3px solid #fff;outline-offset:3px}
.gr-scan{position:absolute;left:0;right:0;overflow:hidden;pointer-events:none}
.gr-scan i{position:absolute;top:0;bottom:0;width:5.9%;left:0;background:linear-gradient(90deg,rgba(255,250,235,0),rgba(255,250,235,.95),rgba(255,250,235,0));opacity:0}
.gr-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}
.gr-lines{position:absolute;left:-20%;top:-20%;width:140%;height:140%;opacity:0;pointer-events:none;display:block}
/* Before the show, when the phone's sound is still locked (an iPhone until the first tap): the player taps once to open the gift, and that
   tap lets the sound play (Madden, Dec 29: on his iPhone it played without sound) */
.gr-gate{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;padding:24px;box-sizing:border-box}
.gr-gate b{color:${GOLD};font-size:21px;letter-spacing:.06em}
.gr-gate span{color:${MUTED};font-size:13px}
.gr-gate button{margin-top:18px;min-height:54px;padding:0 34px;border-radius:999px;border:3px solid ${GOLD};background:${PINK};color:#fff;font:800 16px system-ui,sans-serif;letter-spacing:.06em;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;animation:gr-pulse 1.6s ease-in-out infinite}
@keyframes gr-pulse{50%{transform:scale(1.06)}}
.gr-skip{position:absolute;right:14px;bottom:max(14px,env(safe-area-inset-bottom));color:${MUTED};font-size:12px;opacity:.7;pointer-events:none}
`;

  /** One animation on an element; returns it (finished with .finished, skipped with .finish()). */
  function anim(list, el, frames, { at = 0, ms = 300, ease = 'cubic-bezier(.2,.8,.2,1)' } = {}) {
    if (!el || typeof el.animate !== 'function') return null;
    // fill forwards only: before its start an animation leaves the element as the CSS (or the last finished step) has it, so several steps
    // on one property (the camera's pan, close-up and zoom out) hand over cleanly instead of the last one's first frame showing all along
    const a = el.animate(frames, { duration: Math.max(1, ms), delay: at, easing: ease, fill: 'forwards' });
    list.push(a);
    return a;
  }

  // A press on the reveal within this long of its start is the tap that opened it, not a skip.
  const SKIP_GUARD_MS = 250;

  // ---- tilt with the phone (build 128; Tokin, Dec 29, iPhone Safari: "no pan/tilt"; asked for motion that follows the phone) ----
  // iPhone and iPad only. The card sways gently by itself (up to TILT.sway degrees), round its own middle, so it stays centred.
  // It no longer asks for the phone's motion (Madden, Dec 29: the "motion and orientation" pop-up "was a misunderstanding of
  // what we wanted"; the close-ups glide without it). ask() is kept so a later build can turn motion back on in one place, but does nothing.
  const TILT = Object.freeze({ max: 6, sway: 2.2, swayMs: 5200, ease: 0.12 });
  function Tilt(el, on) {
    let raf = 0, live = false, base = null, want = { x: 0, y: 0 }, now = { x: 0, y: 0 }, t0 = 0, listening = false;
    const clamp = v => Math.max(-TILT.max, Math.min(TILT.max, v));
    const onTurn = e => {
      if (e.beta == null || e.gamma == null) return;
      if (!base) base = { b: e.beta, g: e.gamma };   // however the phone is held when it starts counts as level
      want = { x: clamp((e.beta - base.b) * 0.35), y: clamp((e.gamma - base.g) * 0.35) };
      listening = true;
    };
    const listen = () => { try { globalThis.addEventListener('deviceorientation', onTurn); } catch (e) { /* no motion */ } };
    function frame(t) {
      if (!live) return;
      if (!t0) t0 = t;
      if (!listening) { const k = ((t - t0) / TILT.swayMs) * Math.PI * 2; want = { x: Math.sin(k * 0.7) * TILT.sway * 0.6, y: Math.sin(k) * TILT.sway }; }
      now = { x: now.x + (want.x - now.x) * TILT.ease, y: now.y + (want.y - now.y) * TILT.ease };
      el.style.transform = `perspective(900px) rotateX(${(-now.x).toFixed(2)}deg) rotateY(${now.y.toFixed(2)}deg)`;
      raf = globalThis.requestAnimationFrame(frame);
    }
    return {
      /** Motion is off (no iPhone pop-up): the card only sways. To bring motion back: ask DeviceOrientationEvent.requestPermission()
       *  inside the tap and call listen() on 'granted'. */
      ask() { /* nothing: sway only */ },
      start() {
        if (!on || live || typeof globalThis.requestAnimationFrame !== 'function') return;
        live = true; el.style.transformOrigin = '50% 50%';
        raf = globalThis.requestAnimationFrame(frame);
      },
      stop() {
        if (!live) return;
        live = false;
        if (raf && globalThis.cancelAnimationFrame) globalThis.cancelAnimationFrame(raf);
        try { globalThis.removeEventListener('deviceorientation', onTurn); } catch (e) { /* gone */ }
        const from = el.style.transform;
        el.style.transform = 'none';   // the end shows the card straight on, easing back there
        try {
          if (from && from !== 'none' && el.animate)
            el.animate([{ transform: from }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
        } catch (e) {
          /* straight on at once */
        }
      },
    };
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

  // The camera's resting place after the pan down (the close-ups happen with the camera here and the card zoomed in its lens).
  const CAM_REST = { y: -0.04, s: 1.08 };
  const camAt = c => `translateY(${(c.y * 100).toFixed(1)}%) scale(${c.s})`;

  /**
   * The lens transform for a close-up: puts the point fx, fy of the card (0..1 across and down it) in the middle of the screen, zoomed to
   * `sc` times the card's resting size on the unscaled screen. The camera sits at CAM_REST meanwhile (scaling from the top middle), so the
   * lens adds sc / CAM_REST.s, and the point must land on the middle of the unscaled screen. box: the card's unscaled place in px.
   */
  function lensAim(box, view, fx, fy, sc) {
    const L = sc / CAM_REST.s, u = fx * box.w, v = fy * box.h;
    const tx = view.w / 2 - box.x - L * u, ty = (view.h / 2 - CAM_REST.y * view.h) / CAM_REST.s - box.y - L * v;
    return `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${L.toFixed(3)})`;
  }

  /** lensAim as numbers: { tx, ty, L } (the frame-driven glide below mixes these). */
  function lensAimParts(box, view, fx, fy, sc) {
    const L = sc / CAM_REST.s;
    return { tx: view.w / 2 - box.x - L * fx * box.w, ty: (view.h / 2 - CAM_REST.y * view.h) / CAM_REST.s - box.y - L * fy * box.h, L };
  }

  /** A CSS cubic-bezier(x1, y1, x2, y2) easing as a function of progress 0..1 (the same curve the browser uses). */
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx;
    return x => {
      if (x <= 0) return 0; if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 8; i++) { const e = X(t) - x, d = dX(t); if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break; t -= e / d; }
      for (let lo = 0, hi = 1, k = 0; Math.abs(X(t) - x) > 1e-5 && k < 30; k++) { if (X(t) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
      return Y(t);
    };
  }

  /**
   * The close-ups' lens, worked out frame by frame (iPhone and iPad; build 129). On Madden's iPhone the lens's Web Animations did not move it
   * (Dec 29, build 128: "the card still doesn't pan like it does on android"), as the full-screen camera's seemed not to before build 127
   * (it stayed zoomed in at the top). Likely Safari's own animator dropping several delayed transform animations on one element, or the
   * card's tilt (set every frame) restarting them. Here the same moves are set on the lens each frame, which Safari can't drop.
   *   steps: [{ at, ms, keys: [{ offset, tx, ty, L }], keyEase, ease }]   keyEase: the easing between keys; ease: over the whole step
   *   at(t) -> { tx, ty, L } at t ms from the start (identity before the first step and after the last one ends at identity)
   */
  function LensGlide(steps) {
    const id = { tx: 0, ty: 0, L: 1 }, mix = (a, b, k) => ({ tx: a.tx + (b.tx - a.tx) * k, ty: a.ty + (b.ty - a.ty) * k, L: a.L + (b.L - a.L) * k });
    function at(t) {
      let step = null;
      for (const s of steps) if (t >= s.at) step = s;   // the latest step that has started (a finished one holds its last frame, as fill forwards did)
      if (!step) return id;
      const p = step.ease ? step.ease(Math.min(1, (t - step.at) / step.ms)) : Math.min(1, (t - step.at) / step.ms);
      const keys = step.keys;
      if (p <= keys[0].offset) return keys[0];
      for (let i = 0; i < keys.length - 1; i++) {
        const a = keys[i], b = keys[i + 1];
        if (p <= b.offset) { const k = (p - a.offset) / Math.max(1e-6, b.offset - a.offset); return mix(a, b, step.keyEase ? step.keyEase(k) : k); }
      }
      return keys[keys.length - 1];
    }
    return { at, css: v => `translate(${v.tx.toFixed(1)}px, ${v.ty.toFixed(1)}px) scale(${v.L.toFixed(3)})` };
  }

  /**
   * The card's width: as big as it looks good, then smaller until the whole end screen (title, card, name, NEW CARD!, message, buttons) fits
   * the screen that is really there (Madden, Dec 29: the buttons didn't always show, and on his iPhone it didn't fit). `used` and `avail`
   * are px from a first layout; the card's height is 7/5 of its width.
   */
  function fitWidth(w, used, avail, least = 120) {
    if (!(used > avail)) return w;
    return Math.max(least, Math.floor(w - ((used - avail) * 5) / 7) - 2);
  }

  /** Whether the reveal should wait for one tap before it starts, so the phone lets its sound play (an iPhone keeps sound locked until a tap). */
  function needsTap(sfx, settings) {
    if (!sfx || (settings && settings.soundEffects === false)) return false;   // no sound to unlock
    const ctx = sfx.ctx;
    return !!(ctx && ctx.state !== 'running' && ctx.state !== 'closed');
  }

  /**
   * Resolves once the card pictures are decoded (at most `ms`), then one frame. On a first play they are not in the phone's cache yet, and a
   * timeline that starts at once draws them half loaded: choppy, in squares (Madden, Dec 26; "You can apply the two other reveal fixes", Jan 2).
   */
  function picturesReady(imgs, ms) {
    const one = i => (typeof i.decode === 'function' ? i.decode() : new Promise(r => { if (i.complete) r(); else { i.addEventListener('load', r); i.addEventListener('error', r); } })).catch(() => {});
    const all = Promise.all(imgs.filter(i => i && i.src).map(one));
    const frame = () => new Promise(r => (globalThis.requestAnimationFrame || (f => setTimeout(f, 16)))(() => r()));
    return Promise.race([all, new Promise(r => setTimeout(r, ms))]).then(frame);
  }

  function show(o = {}) {
    const doc = globalThis.document;
    if (!doc || !doc.body) return Promise.resolve(null);   // no page: the caller falls back to the plain window
    const reduced = o.reduced !== undefined ? !!o.reduced : !!(GB.Motion && !GB.Motion.enabled(o.settings || {}));
    if (!doc.getElementById('gr-style')) { const s = doc.createElement('style'); s.id = 'gr-style'; s.textContent = CSS; doc.head.appendChild(s); }
    const el = (tag, cls, parent, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
    const Lights = GB.GiftRevealLights || null;

    // ---- the stage ----
    const stage = el('div', reduced ? 'gr-stage gr-calm' : 'gr-stage', null);
    stage.setAttribute('role', 'dialog'); stage.setAttribute('aria-modal', 'true'); stage.setAttribute('aria-label', `${o.title || 'A gift for you'}: ${o.name || 'a card'}`);
    let vw = globalThis.innerWidth || 390, vh = globalThis.innerHeight || 844;
    // The Giddy's Cards logo (o.logo) only where the screen has the height for it (LOGO_MIN_H), and the card gives up the logo's room so
    // the heading, the card and the buttons all still fit (small phones, Dec 30 size check)
    const logoOn = !!o.logo && vh >= LOGO_MIN_H, logoRoom = W => (logoOn ? Math.min(W * 0.46, 170) * LOGO_ASPECT + 6 : 0);
    const widthFor = (W, H) => Math.round(Math.min(W * 0.62, (H - logoRoom(W)) * 0.36, 300));
    let w = widthFor(vw, vh);
    stage.style.setProperty('--gr-w', `${w}px`);
    const camera = el('div', 'gr-camera', stage);
    // The stage picture (o.stage, src/giftRevealStage.js), when there is one, takes the place of the painted lamps, beams, dust and floor light,
    // so nothing lights over the card. The timeline below is the same either way: spotL and spotR are then the lamps' lens glows.
    const Stage = o.stage && GB.GiftRevealStage ? GB.GiftRevealStage : null;
    const bd = Stage ? Stage.build(el, camera, o.stage) : null;
    const lampL = bd ? null : el('div', 'gr-lamp l', camera), lampR = bd ? null : el('div', 'gr-lamp r', camera);
    const spotL = bd ? bd.lenses[0] : el('div', 'gr-spot l', camera), spotR = bd ? bd.lenses[1] : el('div', 'gr-spot r', camera);
    const beamCanvases = bd ? [] : [spotL, spotR].map(sp => el('canvas', null, sp));   // halo, cone and haze, painted once below
    // slow dust in each beam: specks along the beam's middle
    const dust = reduced || bd ? [] : [spotL, spotR].flatMap((sp, side) => Array.from({ length: 7 }, (_, i) => {
      const d = el('div', 'gr-dust', sp), t = (i + 0.5) / 7;   // t: how far down the beam
      d.style.left = `${(side ? 90 - 26 * t : 10 + 26 * t) + ((i * 37) % 9) - 4}%`; d.style.top = `${70 * t + ((i * 53) % 7)}%`; d.style.opacity = String(0.35 + (i % 3) * 0.2);
      return d;
    }));
    const col = el('div', 'gr-col', camera);
    /** The Giddy's Cards logo (o.logo) at the top of `parent`: shown once loaded, with a fade. */
    const logoIn = parent => {
      if (!logoOn) return null;
      const img = el('img', 'gr-logo', parent); img.alt = 'Giddy\u2019s Cards'; img.decoding = 'async';
      // its room is kept before the picture arrives, so nothing under it moves down when it does (Madden, Jan 2: "a downwards small jolt"
      // of the gift screen before the tap) and the fit below counts it
      img.style.aspectRatio = String(1 / LOGO_ASPECT);
      const show = () => requestAnimationFrame(() => img.classList.add('gr-in'));
      img.addEventListener('load', show); img.addEventListener('error', () => img.remove());
      img.src = o.logo;
      if (img.complete && img.naturalWidth) show();
      return img;
    };
    const head = el('div', 'gr-head', col);
    logoIn(head);
    el('b', null, head, o.title || 'A GIFT FOR YOU'); el('span', null, head, o.from || 'From Giddy\u2019s');
    const card = el('div', 'gr-card', col);
    stage.style.setProperty('--gr-c', GLOW[o.rarity] || GLOW.rare);
    const glow = el('div', 'gr-glow', card);
    const beams = reduced
      ? []
      : [-34, -16, 0, 16, 34].map((deg, i) => {
          const b = el('div', 'gr-beam', card);
          b.style.left = `${45.5 + (i - 2) * 9}%`;
          b.style.transform = `rotate(${deg}deg) scaleY(0)`;
          b.dataset.deg = deg;
          return b;
        });
    const rays = el('canvas', 'gr-rays', card);
    const warm = el('div', 'gr-warm', card);   // the beams warming the card's edges (behind the card, outside its 3D turn)
    const lens = el('div', 'gr-lens', card);   // the close-ups zoom this, not the stage
    const flip = el('div', 'gr-flip', lens);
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
    if (o.later === false) later.style.display = 'none';   // later: false, one button only (a card already won in Plinko, src/plinkoBonus.js)
    const collect = el('button', 'collect', btns, o.ok || 'COLLECT'); collect.type = 'button';
    const pool = bd ? null : el('div', 'gr-pool', camera);
    const spills = bd ? [] : [el('div', 'gr-spill', camera), el('div', 'gr-spill', camera)];   // where each beam lands, beside the card
    const lines = el('canvas', 'gr-lines', stage), flash = el('div', 'gr-flash', stage);   // speed lines and the soft light between close-ups (outside the camera)
    doc.body.appendChild(stage);

    // ---- fit to the screen that is really there ----
    // The stage's own box, not innerHeight, which an iPhone can report before its toolbars settle; then the card shrinks until the end screen
    // fits (layout sizes, which the camera's zoom doesn't change).
    try {
      const sr = stage.getBoundingClientRect();
      if (sr.width > 0 && sr.height > 0) { vw = sr.width; vh = sr.height; }
      w = widthFor(vw, vh); stage.style.setProperty('--gr-w', `${w}px`);
      const cs = globalThis.getComputedStyle ? globalThis.getComputedStyle(col) : null;
      const pad = cs ? (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) : 36;
      const used = [...col.children].reduce((n, k) => {
        if (k.style.display === 'none') return n;
        const ks = globalThis.getComputedStyle ? globalThis.getComputedStyle(k) : null;
        return n + k.offsetHeight + (ks ? (parseFloat(ks.marginTop) || 0) + (parseFloat(ks.marginBottom) || 0) : 0);
      }, 0);
      const fitted = fitWidth(w, used, col.clientHeight - pad);
      if (fitted !== w) { w = fitted; stage.style.setProperty('--gr-w', `${w}px`); }
    } catch (e) { /* no layout: the first guess */ }

    // ---- the light, painted once into canvases (src/giftRevealLights.js) ----
    if (Lights) {
      beamCanvases.forEach((c, i) => Lights.spot(c, i ? 'r' : 'l', vw * 1.2, vh * 1.1));
      Lights.rays(rays, w * 2.6);
      Lights.lines(lines, vw * 1.4, vh * 1.4);
    }

    // the floor light sits under the card wherever the layout put it, and the close-ups aim at parts of it.
    // The camera is scaled while this is measured, so the card's place is worked back to the unscaled layout.
    let box = { x: vw * 0.2, y: vh * 0.17, w: vw * 0.6, h: vh * 0.4 };   // the card's place on the unscaled screen, in px
    try {
      const r = card.getBoundingClientRect(), sr = stage.getBoundingClientRect(), s0 = reduced ? 1 : 1.9, t0 = reduced ? 0 : 0.18 * vh;   // the camera's starting transform (CSS)
      const top = (r.top - sr.top - t0) / s0, h = r.height / s0;
      const left = (r.left - sr.left - vw / 2) / s0 + vw / 2;   // the camera scales from the top middle
      box = { x: left, y: top, w: r.width / s0, h };
      stage.style.setProperty('--gr-floor', `${Math.round(top + h + 6)}px`);
      if (spills.length) { spills[0].style.left = `${left + 4}px`; spills[1].style.left = `${left + box.w - 4}px`; }
    } catch (e) { /* no layout: the defaults */ }
    const view = { w: vw, h: vh };
    if (bd) Stage.place(bd, box, view);   // the card on the picture's floor, where the two beams meet

    // ---- the sound (src/giftRevealSound.js): its own GB.Sound, so the gate below can check whether the phone lets it play ----
    const sfx = o.sound || (typeof GB.Sound === 'function' ? new GB.Sound(() => o.settings || {}) : null);
    try { if (sfx) sfx.unlock(); } catch (e) { /* no sound */ }
    let audio = { skip() {}, collect() {}, close() {}, unlock() {} };
    const quiet = audio;

    // ---- tilt with the phone (build 128, iPhone and iPad only; Tokin, Dec 29) ----
    const tilt = Tilt(card, !reduced && !!(Lights && Lights.appleTouch && Lights.appleTouch()));

    // ---- the timeline (built by begin(), after the tap when one is needed) ----
    const run = [], endRun = [], ambient = [];   // ambient: the breathing and the dust, which keep going and are never skipped
    const P = PLAN;
    let ended = false, started = false, timer = null, hint = null, flat = false, lensGlide = null, lensRaf = 0;

    /** After the turn the card is drawn flat, its face simply showing: the same picture, but no 3D layers for the close-ups to zoom. */
    function flatten() {
      if (flat || reduced) return; flat = true;
      // the turn's animations stop and leave the list, so toEnd's finish() can't bring the turn back (which drew the face mirrored)
      for (let i = run.length - 1; i >= 0; i--) {
        const a = run[i], t = a && a.effect && a.effect.target;
        if (t === flip || t === faceSide || t === backSide) { try { a.cancel(); } catch (e) { /* gone */ } run.splice(i, 1); }
      }
      flip.style.transformStyle = 'flat'; flip.style.transform = 'none';
      faceSide.style.transform = 'none'; faceSide.style.visibility = 'visible'; backSide.style.display = 'none';
    }

    function begin() {
      if (started) return; started = true;
      hint = reduced ? null : el('div', 'gr-skip', stage, GB.say ? GB.say('Tap to skip') : 'Tap to skip');
      if (reduced) {
        anim(run, spotL, [{ opacity: 0 }, { opacity: 0.75 }], CALM.lights);
        anim(run, spotR, [{ opacity: 0 }, { opacity: 0.75 }], CALM.lights);
        if (bd) anim(run, bd.veil, [{ opacity: 0.92 }, { opacity: 0 }], CALM.lights);
        flip.style.transformStyle = 'flat';   // no turn here: the face simply fades in over the back
        faceSide.style.transform = 'none'; faceSide.style.opacity = '0'; faceSide.style.visibility = 'visible';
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
        // the stage picture: each lamp coming on lifts the dark a little, then the flicker below lifts it all
        if (bd) {
          anim(run, bd.veil, [{ opacity: 0.92 }, { opacity: 0.84 }], { ...P.spotLeft, ease: 'steps(3)' });
          anim(run, bd.veil, [{ opacity: 0.84 }, { opacity: 0.74 }], { ...P.spotRight, ease: 'steps(3)' });
        }
        // the camera starts up in the lights, then zooms out and pans down to the card (face down, in the shade)
        // (the camera scales from the top of the screen: translateY(18%) scale(1.9) shows the lamps above the card)
        anim(run, camera, [{ transform: 'translateY(18%) scale(1.9)' }, { transform: camAt(CAM_REST) }], { ...P.panDown, ease: 'cubic-bezier(.45,0,.2,1)' });
        // flicker: the lights stutter, and each flash catches the card a little more
        const flick = [
          { opacity: 0.8 },
          { opacity: 0.1, offset: 0.15 },
          { opacity: 0.95, offset: 0.3 },
          { opacity: 0.2, offset: 0.45 },
          { opacity: 1, offset: 0.62 },
          { opacity: 0.35, offset: 0.75 },
          { opacity: 1 },
        ];
        anim(run, spotL, flick, { ...P.flicker, ease: 'linear' });
        anim(run, spotR, flick, { ...P.flicker, ease: 'linear' });
        if (bd)
          anim(
            run,
            bd.veil,
            [
              { opacity: 0.74 },
              { opacity: 0.6, offset: 0.15 },
              { opacity: 0.1, offset: 0.3 },
              { opacity: 0.5, offset: 0.45 },
              { opacity: 0, offset: 0.62 },
              { opacity: 0.3, offset: 0.75 },
              { opacity: 0 },
            ],
            { ...P.flicker, ease: 'linear' }
          );
        // the shade is a dark layer on each side of the card that fades as the lights catch it (no filter in the 3D card: see the CSS)
        shades.forEach(sh => anim(run, sh, [{ opacity: 0.82 }, { opacity: 0.3, offset: 0.3 }, { opacity: 0.7, offset: 0.45 }, { opacity: 0 }], { ...P.flicker, ease: 'linear' }));
        anim(run, pool, [{ opacity: 0 }, { opacity: 1 }], P.flicker);
        spills.forEach(sp => anim(run, sp, [{ opacity: 0 }, { opacity: 1 }], P.flicker));
        // the warm edges come once the card has turned: they sit outside the 3D turn, so during it they would outline an empty card (Madden, Dec 26)
        anim(run, warm, [{ opacity: 0 }, { opacity: 1 }], { at: P.turn.at + P.turn.ms, ms: 600 });
        // once the lights have settled they breathe a very little, out of step with each other, and the dust drifts
        const settled = P.flicker.at + P.flicker.ms;
        beamCanvases.forEach((c, i) => {
          const a = c.animate
            ? c.animate([{ opacity: 1 }, { opacity: 0.84 }, { opacity: 1 }], {
                duration: 3400 + i * 700,
                delay: settled + i * 500,
                iterations: Infinity,
                easing: 'ease-in-out',
              })
            : null;
          if (a) ambient.push(a);
        });
        dust.forEach((d, i) => {
          const a = d.animate
            ? d.animate(
                [
                  { transform: 'translate(0,0)' },
                  { transform: `translate(${(i % 2 ? 1 : -1) * (6 + (i % 4) * 3)}px, ${-10 - (i % 5) * 4}px)` },
                  { transform: 'translate(0,0)' },
                ],
                { duration: 5200 + (i % 4) * 900, delay: -(i * 610), iterations: Infinity, easing: 'ease-in-out' }
              )
            : null;
          if (a) ambient.push(a);
        });
        // the build-up: the rarity glow swells behind the card, then the beams shoot up just before the turn
        anim(
          run,
          glow,
          [
            { opacity: 0, transform: 'translate(-50%,-50%) scale(.4)' },
            { opacity: 0.55, transform: 'translate(-50%,-50%) scale(.8)', offset: 0.6 },
            { opacity: 0.9, transform: 'translate(-50%,-50%) scale(1)' },
          ],
          { at: P.flicker.at + 150, ms: P.turn.at - P.flicker.at, ease: 'ease-in' }
        );
        beams.forEach((b, i) =>
          anim(
            run,
            b,
            [
              { opacity: 0, transform: `rotate(${b.dataset.deg}deg) scaleY(0)` },
              { opacity: 0.85, transform: `rotate(${b.dataset.deg}deg) scaleY(1)`, offset: 0.35 },
              { opacity: 0, transform: `rotate(${b.dataset.deg}deg) scaleY(1)` },
            ],
            { at: P.turn.at - 260 + Math.abs(i - 2) * 45, ms: 1100, ease: 'cubic-bezier(.2,.9,.3,1)' }
          )
        );
        anim(
          run,
          glow,
          [
            { opacity: 0.9, transform: 'translate(-50%,-50%) scale(1)' },
            { opacity: 0.35, transform: 'translate(-50%,-50%) scale(1.15)' },
          ],
          { at: P.turn.at + P.turn.ms, ms: 900, ease: 'ease-out' }
        );
        // the turn, with a lift; the face shows at the halfway point, where the sparks and the rays go off. Once it has turned the card goes
        // flat (flatten), so the close-ups zoom a plain picture and not a 3D one.
        const turn = anim(
          run,
          flip,
          [
            { transform: 'rotateY(0) translateZ(0) scale(1)' },
            { transform: 'rotateY(100deg) translateZ(60px) scale(1.12)', offset: 0.55 },
            { transform: 'rotateY(180deg) translateZ(0) scale(1)' },
          ],
          { ...P.turn, ease: 'cubic-bezier(.5,0,.25,1.25)' }
        );
        // which side shows: the back until the card is edge on, then the face (the same easing as the turn, and edge on at 49.5% of it)
        const edge = 0.495, side = show => [{ visibility: show[0] }, { visibility: show[0], offset: edge }, { visibility: show[1], offset: Math.min(1, edge + 0.0005) }, { visibility: show[1] }];
        anim(run, backSide, side(['visible', 'hidden']), { ...P.turn, ease: 'cubic-bezier(.5,0,.25,1.25)' });
        anim(run, faceSide, side(['hidden', 'visible']), { ...P.turn, ease: 'cubic-bezier(.5,0,.25,1.25)' });
        if (turn && turn.finished) turn.finished.then(flatten, () => {});
        const half = P.turn.at + P.turn.ms * 0.5;
        anim(
          run,
          rays,
          [
            { opacity: 0, transform: 'translate(-50%,-50%) rotate(0deg)' },
            { opacity: 1, offset: 0.2 },
            { opacity: 0, transform: 'translate(-50%,-50%) rotate(40deg)' },
          ],
          { at: half, ms: 1500, ease: 'ease-out' }
        );
        sparks.forEach((s, i) => {
          const a = (i / sparks.length) * Math.PI * 2, d = w * (0.75 + (i % 3) * 0.22);
          anim(
            run,
            s,
            [
              { opacity: 1, transform: 'translate(0,0) scale(1)' },
              { opacity: 0, transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(.3)` },
            ],
            { at: half + (i % 4) * 25, ms: 700, ease: 'cubic-bezier(.1,.7,.3,1)' }
          );
        });
        // Three close-ups, each a pan from left to right across one part of the card, then a fast zoom out. The lens zooms the card while the
        // camera rests (aim below); zooms are the same as the first version's camera ones, measured against the unscaled screen.
        const aim = (fx, fy, sc) => lensAim(box, view, fx, fy, sc);
        // On an iPhone or iPad the lens is moved frame by frame (LensGlide), the same moves; elsewhere by Web Animations, as in build 127.
        const byFrames = !!(Lights && Lights.appleTouch && Lights.appleTouch()) || o.lensByFrames === true;
        const glideSteps = [], SOFT_FN = bezier(0.42, 0, 0.28, 1);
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
          if (byFrames) glideSteps.push({ at: step.at, ms: step.ms, keys: path.map(([offset, fx, fy, sc]) => Object.assign({ offset }, lensAimParts(box, view, fx, fy, sc))), keyEase: SOFT_FN });
          else anim(run, lens, path.map(([offset, fx, fy, sc]) => ({ offset, transform: aim(fx, fy, sc), easing: SOFT })), { ...step, ease: 'linear' });
          anim(run, lines, [{ opacity: 0 }, { opacity: 0.22, offset: 0.3 }, { opacity: 0.08 }], { ...step, ease: 'ease-in-out' });   // faint speed lines
          // the bloom: soft light that rises just before the cut and lifts slowly after it, in place of a hard white flash
          anim(run, flash, [{ opacity: 0 }, { opacity: i ? 0.5 : 0.6, offset: 2 / 7 }, { opacity: 0 }], { at: step.at - BLOOM, ms: BLOOM * 3.5, ease: 'ease-in-out' });
        });
        // the warm edges and the glow stay at the card's resting size, so they step out of sight while the card is zoomed, and come back with the zoom out
        anim(run, warm, [{ opacity: 1 }, { opacity: 0 }], { at: P.panLogo.at - BLOOM, ms: BLOOM, ease: 'linear' });
        anim(run, warm, [{ opacity: 0 }, { opacity: 1 }], { at: P.zoomOut.at + 200, ms: 400 });
        anim(
          run,
          glow,
          [
            { opacity: 0.35, transform: 'translate(-50%,-50%) scale(1.15)' },
            { opacity: 0, transform: 'translate(-50%,-50%) scale(1.15)' },
          ],
          { at: P.panLogo.at - BLOOM, ms: BLOOM, ease: 'linear' }
        );
        anim(run, glow, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(1.15)' }, { opacity: 0.35, transform: 'translate(-50%,-50%) scale(1.15)' }], { at: P.zoomOut.at + 200, ms: 400 });
        const glideAt = P.panBottom.ms * (0.5 - GLIDE / 2), padMs = P.panBottom.ms * (0.5 - GLIDE / 2);
        PEEL.forEach((sh, k) => {   // each pad's light: across its part of the panel while the camera rests on that pad, brighter on the second
          const [x0, x1] = sh.sweep, peak = k ? 0.7 : 0.5;
          anim(
            run,
            scan.firstChild,
            [
              { left: `${(x0 / 750) * 100}%`, opacity: 0 },
              { opacity: peak, offset: 0.5 },
              { left: `${((x1 - 44) / 750) * 100}%`, opacity: 0 },
            ],
            { at: P.panBottom.at + k * (P.panBottom.ms - padMs), ms: k ? padMs : glideAt, ease: 'ease-in-out' }
          );
        });
        anim(run, lines, [{ opacity: 0.25 }, { opacity: 0 }], { at: P.zoomOut.at, ms: 360, ease: 'ease-out' });
        if (byFrames) {
          glideSteps.push({
            at: P.zoomOut.at,
            ms: P.zoomOut.ms,
            keys: [Object.assign({ offset: 0 }, lensAimParts(box, view, 0.78, 0.42, 2.9)), { offset: 1, tx: 0, ty: 0, L: 1 }],
            ease: bezier(0.3, 0.7, 0.2, 1.06),
          });
          lensGlide = LensGlide(glideSteps);
          const t0 = (globalThis.performance && performance.now) ? performance.now() : Date.now();
          const frame = () => {
            if (ended || !lensGlide) return;
            const t = ((globalThis.performance && performance.now) ? performance.now() : Date.now()) - t0;
            lens.style.transform = lensGlide.css(lensGlide.at(t));
            if (t < P.zoomOut.at + P.zoomOut.ms + 50) lensRaf = globalThis.requestAnimationFrame(frame);
          };
          if (typeof globalThis.requestAnimationFrame === 'function') lensRaf = globalThis.requestAnimationFrame(frame);
        } else anim(run, lens, [{ transform: aim(0.78, 0.42, 2.9) }, { transform: 'translate(0px, 0px) scale(1)' }], { ...P.zoomOut, ease: 'cubic-bezier(.3,.7,.2,1.06)' });
        // refocus: the face comes back from a blur, like a lens pulling sharp (the blur is on the picture, never on the turning card)
        anim(
          run,
          face,
          [{ filter: 'blur(7px)' }, { filter: 'blur(7px)', offset: 0.3 }, { filter: 'blur(1.5px)', offset: 0.7 }, { filter: 'blur(0)' }],
          { at: P.zoomOut.at, ms: 620, ease: 'ease-out' }
        );
        anim(run, holo.firstChild, [{ left: '-60%' }, { left: '130%' }], { at: P.zoomOut.at + 150, ms: 900, ease: 'ease-in-out' });
        anim(run, nameEl, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { at: P.zoomOut.at + 150, ms: 300 });
        if (tiles) {
          anim(run, tiles, [{ opacity: 0, transform: 'rotateX(90deg)' }, { opacity: 1, transform: 'none' }], { at: P.zoomOut.at + 200, ms: 190 });
          [...tiles.children].forEach((t, i) => anim(run, t, [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0)' }], { at: P.zoomOut.at + 380 + i * 60, ms: 170 }));
        }
        if (hint) anim(run, hint, [{ opacity: 0.7 }, { opacity: 0.7 }, { opacity: 0 }], { at: 0, ms: P.end.at });
      }
      timer = setTimeout(toEnd, reduced ? CALM.end.at : P.end.at);
      // the effects timed to PLAN and the voice clip; any tap also unlocks the phone's audio
      if (GB.GiftRevealSound) audio = GB.GiftRevealSound.start({ plan: P, rarity: o.rarity, isNew: !!o.isNew, reduced, voice: o.voice, settings: o.settings, sound: sfx, own: !o.sound });
      // A tap skips to the end, but only a tap that starts on the reveal itself (build 128). An iPhone sends the click of the tap that opened
      // the gift a moment later, after the reveal is already on top, with its press on the game underneath; Android sends it at once. That
      // late click used to count as a skip, so on iPhone the reveal jumped straight to its end with no pans (Tokin, Dec 29: "no pan" on
      // iPhone Safari with Motion effects on and Reduce Motion off). Now a click skips only after a press on the stage, after the start.
      const since = Date.now();
      let pressed = false;
      stage.addEventListener('pointerdown', () => { audio.unlock && audio.unlock(); if (Date.now() - since > SKIP_GUARD_MS) pressed = true; });
      setTimeout(() => stage.addEventListener('click', e => { if (pressed && !ended && !btns.contains(e.target)) { clearTimeout(timer); audio.skip(); toEnd(); } }), 0);
      tilt.start();
    }

    // the end: a push in on the card and the message, with the buttons (also where a skip lands)
    function toEnd() {
      if (ended) return; ended = true;
      tilt.stop();
      if (lensRaf && globalThis.cancelAnimationFrame) globalThis.cancelAnimationFrame(lensRaf);
      lensGlide = null; lens.style.transform = 'none';   // the frame-driven lens (iPhone) lands where the zoom out ends
      run.forEach(a => { try { a.finish(); } catch (e) { /* already done */ } });
      flatten();
      const E = reduced ? { at: 0, ms: CALM.end.ms } : { at: 0, ms: P.end.ms };
      if (!reduced) anim(endRun, camera, [{ transform: camAt(CAM_REST) }, { transform: 'translateY(0) scale(1)' }], { ...E, ease: 'cubic-bezier(.2,.8,.2,1)' });
      if (reduced) { anim(endRun, nameEl, [{ opacity: 0 }, { opacity: 1 }], E); if (tiles) anim(endRun, tiles, [{ opacity: 0 }, { opacity: 1 }], E); }
      [head, msg, btns].forEach((x, i) => anim(endRun, x, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { at: reduced ? 0 : 120 * i, ms: E.ms }));
      // the peel hint (it shows lifted, without moving, when motion is off)
      if (peelSet && reduced) peelLayers(peelSet, PEEL_HINT.lift * 0.7);
      if (peelSet && !reduced) peelHint(peelSet, endRun, E.ms + 300);
      if (hint) hint.remove();
      // Once the end has played, its words and buttons are set for good in the page itself, whatever the phone did with the animations
      // (Madden, Dec 29: "The final button selection doesn't always show"). Without the animations at all they show at once.
      const settle = () => {
        [head, nameEl, msg, btns].concat(tiles ? [tiles] : []).forEach(x => { x.style.opacity = '1'; x.style.transform = 'none'; });
        if (tiles) [...tiles.children].forEach(t => { t.style.transform = 'none'; });
        camera.style.transform = 'none'; lens.style.transform = 'none';
        try { collect.focus({ preventScroll: true }); } catch (e) { /* no focus */ }
      };
      if (typeof camera.animate !== 'function') settle(); else setTimeout(settle, E.ms + 360);
    }

    // ---- start: at once when the phone already lets sound play (or there is none), else after one tap on "Open"; either way only once the
    //      card pictures are ready, so the first play is as smooth as the next (the dark stage, or the Open gate, shows while they load) ----
    const ready = picturesReady([back, face, peelSet && peelSet.under, bd && bd.img], 1500);
    const beginWhenReady = () => ready.then(begin);
    const gate = needsTap(sfx, o.settings) ? (() => {
      const g = el('div', 'gr-gate', stage);
      logoIn(g);
      el('b', null, g, o.title || 'A GIFT FOR YOU'); el('span', null, g, o.from || 'From Giddy\u2019s');
      const b = el('button', null, g, o.open || 'TAP TO OPEN'); b.type = 'button';
      return { g, b };
    })() : null;
    if (gate) {
      const go = e => {
        if (e) { e.stopPropagation(); if (e.preventDefault) e.preventDefault(); }
        try { if (sfx) sfx.unlock(); } catch (err) { /* no sound */ }   // inside the tap: the phone lets the sound start now
        tilt.ask();   // inside the same tap: an iPhone only lets a page read its motion after the player taps
        gate.g.remove(); beginWhenReady();
      };
      gate.g.addEventListener('click', go, { once: true });
      setTimeout(() => { try { gate.b.focus({ preventScroll: true }); } catch (e) { /* no focus */ } }, 0);
    } else beginWhenReady();

    // the game underneath is hidden by the stage: hold it while the reveal shows, so the phone draws one thing at a time
    try { if (o.hold && o.hold.pause) o.hold.pause(); } catch (e) { /* the game carries on */ }

    return new Promise(resolve => {
      const done = yes => {
        clearTimeout(timer);
        const fade = stage.animate ? stage.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }) : null;
        audio.close();
        if (audio === quiet && sfx && !o.sound && sfx.destroy) setTimeout(() => { try { sfx.destroy(); } catch (e) { /* gone */ } }, 0);
        const gone = () => {
          tilt.stop();
          ambient.forEach(a => a.cancel()); stage.remove();
          try { if (o.hold && o.hold.resume) o.hold.resume(); } catch (e) { /* nothing to wake */ }
          resolve(yes);
        };
        if (fade && fade.finished) fade.finished.then(gone, gone); else gone();
        doc.removeEventListener('keydown', key);
      };
      const key = e => {
        if (e.key !== 'Escape') return;
        if (!started) { done(false); return; }   // closing before it opened: the gift waits, as LATER
        if (!ended) { audio.skip(); toEnd(); } else done(false);
      };
      doc.addEventListener('keydown', key);
      collect.addEventListener('click', e => { e.stopPropagation(); if (ended) { audio.collect(); done(true); } });
      later.addEventListener('click', e => { e.stopPropagation(); if (ended) done(false); });
    });
  }

  GB.GiftReveal = { show, PLAN, CALM, GLOW, PEEL_HINT, peelShapes, lensAim, fitWidth, needsTap, CAM_REST, TILT, SKIP_GUARD_MS, LensGlide, lensAimParts, bezier };
})(globalThis.GBlinko = globalThis.GBlinko || {});
