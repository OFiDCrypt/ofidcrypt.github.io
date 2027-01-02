/**
 * SPLASH: the Liquidity UX Games intro, then any sponsors, before the game shows (same idea as Trip Sheet's splash).
 * It is plain HTML/CSS over the game's element, so Phaser loads underneath and the home screen is already in place.
 *   GB.Splash.plan(options, CONFIG.splash) -> list of slides: the brand first, then sponsors in order.
 *   GB.Splash.play(element, plan, done)    -> plays them; a tap skips (after a short moment).
 * Add a sponsor: CONFIG.splash.sponsors.push({ name: 'Acme', image: 'assets/sponsors/acme.png' }) (or mount option `sponsors`).
 * Motion off (Settings) or the phone's reduce-motion: a still logo for a moment instead of the animation.
 */
(function (GB) {
  'use strict';

  const FONTS_CSS = 'assets/fonts/jost.css';   // Jost 400/500/700, latin, with its licence (assets/fonts/OFL.txt)
  const FONT_FILES = [FONTS_CSS, ...[400, 500, 700].map(w => `assets/fonts/jost-latin-${w}-normal.woff2`)];   // kept for offline (src/main.js)

  const CSS = `
.gbsp{position:absolute;inset:0;z-index:50;background:#000;display:flex;align-items:center;justify-content:center;font-family:Jost,"Helvetica Neue",Arial,sans-serif;color:#d9cfb4;transition:opacity .45s ease}
.gbsp.gbsp-out{opacity:0}
.gbsp-load{position:absolute;left:0;right:0;bottom:11%;text-align:center;letter-spacing:.3em;padding-left:.3em;font-size:12px;color:#b9ae92;opacity:0;animation:gbsp-pulse 1.6s ease-in-out infinite;z-index:2}
@keyframes gbsp-pulse{0%,100%{opacity:.25}50%{opacity:.9}}
.gbsp *{box-sizing:border-box}
.gbsp-stage{position:absolute;inset:0;overflow:hidden;background:linear-gradient(180deg,rgba(70,44,10,.32) 0%,rgba(0,0,0,0) 38%),radial-gradient(120% 80% at 50% 55%,#120e05 0%,#000 70%)}
.gbsp canvas{position:absolute;inset:0;width:100%;height:100%;opacity:0;image-rendering:pixelated}
.gbsp.go canvas{animation:gbsp-dust var(--dur) linear forwards}
@keyframes gbsp-dust{0%{opacity:0}8%{opacity:1}30%{opacity:1}42%{opacity:0}100%{opacity:0}}
.gbsp-bars{position:absolute;inset:0;display:flex;justify-content:space-around;opacity:0}
.gbsp-bars i{position:relative;width:15%;height:100%;background:linear-gradient(90deg,#0b0603 0 22%,#2a1909 22% 40%,#3a2410 40% 60%,#2a1909 60% 78%,#0b0603 78%)}
.gbsp-bars i::after{content:"";position:absolute;left:50%;width:34%;height:2.4%;margin-left:-17%;top:-5%;border-radius:0;background:linear-gradient(#ffe9a6 0 50%,#e0a43a 50%);box-shadow:0 0 0 3px rgba(255,190,80,.35);animation:gbsp-chip 1.7s steps(14) infinite;animation-delay:var(--d)}
@keyframes gbsp-chip{from{top:-5%}to{top:105%}}
.gbsp.go .gbsp-bars{animation:gbsp-bars var(--dur) linear forwards}
@keyframes gbsp-bars{0%,20%{opacity:0}26%{opacity:1}44%{opacity:1}52%{opacity:0}100%{opacity:0}}
.gbsp-sweep{position:absolute;left:-20%;right:-20%;top:38%;height:22%;opacity:0;transform:translateY(-120%) skewY(-6deg);background:linear-gradient(180deg,transparent 0 12%,#5a3a0a 12% 30%,#8a5a10 30% 42%,#ffd36a 42% 58%,#8a5a10 58% 70%,#5a3a0a 70% 88%,transparent 88%)}
.gbsp.go .gbsp-sweep{animation:gbsp-sweep var(--dur) steps(18) forwards}
@keyframes gbsp-sweep{0%,42%{opacity:0;transform:translateY(-160%) skewY(-6deg)}46%{opacity:1}56%{opacity:1;transform:translateY(160%) skewY(-6deg)}60%,100%{opacity:0;transform:translateY(200%) skewY(-6deg)}}
.gbsp-flash{position:absolute;inset:0;background:radial-gradient(circle at 50% 45%,rgba(255,220,130,.55),transparent 60%);opacity:0}
.gbsp.go .gbsp-flash{animation:gbsp-flash var(--dur) linear forwards}
@keyframes gbsp-flash{0%,50%{opacity:0}54%{opacity:1}68%,100%{opacity:0}}
.gbsp-lock{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none}
.gbsp-in{position:relative;display:flex;flex-direction:column;align-items:center;opacity:0;will-change:transform,opacity}
.gbsp-in svg{width:min(34vw,19vh,200px);height:auto;display:block}
.gbsp-word{margin-top:7%;font-weight:700;font-size:clamp(22px,7.4vw,52px);letter-spacing:.015em;line-height:1;color:#e8c766}
.gbsp-sub{margin-top:5%;font-weight:400;font-size:clamp(12px,3.6vw,26px);letter-spacing:.42em;padding-left:.42em;color:#b9ae92}
.gbsp-main{opacity:0}
.gbsp.go .gbsp-main{animation:gbsp-main var(--dur) cubic-bezier(.2,.7,.2,1) forwards}
@keyframes gbsp-main{0%,52%{opacity:0;transform:translateY(-8%) scale(1.04);filter:blur(6px)}64%{opacity:1;transform:none;filter:none}100%{opacity:1;transform:scale(1.035)}}
.gbsp-ghost{opacity:0}
.gbsp.go .gbsp-ghost{animation:gbsp-ghost var(--dur) ease-out forwards;animation-delay:calc(var(--i)*.07s)}
@keyframes gbsp-ghost{0%,50%{opacity:0;transform:translateY(calc(var(--i)*-9%))}56%{opacity:.34;transform:translateY(calc(var(--i)*-9%))}68%,100%{opacity:0;transform:none}}
.gbsp-shine{position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 42%,rgba(255,245,210,.07) 42% 45%,rgba(255,245,210,.14) 45% 48%,rgba(255,245,210,.22) 48% 52%,rgba(255,245,210,.14) 52% 55%,rgba(255,245,210,.07) 55% 58%,transparent 58%);background-size:250% 100%;background-position:130% 0;mix-blend-mode:screen}
.gbsp.go .gbsp-shine{animation:gbsp-shine var(--dur) steps(24) forwards}
@keyframes gbsp-shine{0%,78%{background-position:130% 0}92%,100%{background-position:-30% 0}}
.gbsp.still .gbsp-main{opacity:1;animation:none}
.gbsp.still canvas,.gbsp.still .gbsp-bars,.gbsp.still .gbsp-sweep,.gbsp.still .gbsp-flash,.gbsp.still .gbsp-ghost{display:none}
.gbsp-sponsor{display:flex;flex-direction:column;align-items:center;gap:18px;opacity:0;animation:gbsp-spon var(--dur) ease forwards;text-align:center;padding:24px}
.gbsp-sponsor small{letter-spacing:.42em;padding-left:.42em;color:#b9ae92;font-size:13px}
.gbsp-sponsor img{max-width:60vw;max-height:30vh}
.gbsp-sponsor b{font-size:clamp(24px,7vw,44px);color:#f3d684}
@keyframes gbsp-spon{0%{opacity:0}18%,82%{opacity:1}100%{opacity:0}}`;

  const MARK = `<svg viewBox="0 0 200 200" aria-hidden="true"><defs>
<linearGradient id="gbsp-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3bd"/><stop offset=".5" stop-color="#c9a24a"/><stop offset="1" stop-color="#f3d684"/></linearGradient>
<linearGradient id="gbsp-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6f6a58"/><stop offset=".48" stop-color="#2d2a20"/><stop offset=".52" stop-color="#201d15"/><stop offset="1" stop-color="#3b3626"/></linearGradient>
<linearGradient id="gbsp-ltr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b0"/><stop offset=".6" stop-color="#d9b25a"/><stop offset="1" stop-color="#9a7628"/></linearGradient></defs>
<rect x="12" y="12" width="176" height="176" rx="50" fill="url(#gbsp-face)" stroke="url(#gbsp-rim)" stroke-width="5"/>
<path d="M40 40 Q100 22 160 40 Q100 74 40 40Z" fill="#fff" opacity=".1"/>
<text x="100" y="128" text-anchor="middle" font-family="Jost,Arial,sans-serif" font-weight="700" font-size="92" fill="#000" opacity=".5" transform="translate(3 4)">LQ</text>
<text x="100" y="128" text-anchor="middle" font-family="Jost,Arial,sans-serif" font-weight="700" font-size="92" fill="url(#gbsp-ltr)">LQ</text></svg>`;

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  GB.Splash = {
    played: false,   // only once per page load, however many times a host mounts the game

    /** The slides to show: the Liquidity brand first, then each sponsor. false/off -> none. */
    plan(options, config) {
      options = options || {}; config = config || {};
      if (options.splash === false || config.enabled === false) return [];
      const sponsors = (options.sponsors || config.sponsors || []).filter(s => s && (s.image || s.name));
      return [{ type: 'brand', seconds: config.seconds || 6 }].concat(sponsors.map(s => ({ type: 'sponsor', name: s.name || '', image: s.image || '', seconds: config.sponsorSeconds || 2.5 })));
    },

    /** The font's files (stylesheet and the three weights), so the offline copy keeps every one (src/main.js). */
    fontFiles: FONT_FILES,

    /**
     * The Jost font, from the game's own files (assets/fonts/jost.css) rather than Google Fonts (Tokin, Jan 2 2027: "Do all four" privacy
     * changes). Added once; the splash and the loading-error screen both call it. Does nothing outside a browser.
     */
    fonts() {
      if (typeof document === 'undefined' || document.getElementById('gb-fonts')) return;
      const link = document.createElement('link');
      link.id = 'gb-fonts';
      link.rel = 'stylesheet';
      link.href = FONTS_CSS;
      document.head.appendChild(link);
    },

    /** Plays the slides over `element`, then calls done(). Does nothing outside a browser. */
    play(element, slides, done, { motion = true, brand = {}, waitFor = null, maxWaitMs = 20000 } = {}) {
      const finish = typeof done === 'function' ? done : () => {};
      if (typeof document === 'undefined' || !element || !slides.length || GB.Splash.played) { finish(); return null; }
      GB.Splash.played = true;

      if (!document.getElementById('gbsp-style')) {
        const st = document.createElement('style'); st.id = 'gbsp-style'; st.textContent = CSS; document.head.appendChild(st);
      }
      GB.Splash.fonts();
      if (getComputedStyle(element).position === 'static') element.style.position = 'relative';

      const root = document.createElement('div');
      root.className = 'gbsp';
      root.setAttribute('role', 'img'); root.setAttribute('aria-label', 'Liquidity UX Games');
      element.appendChild(root);

      let index = -1, timer = null, ended = false, raf = 0;
      const end = () => {
        if (ended) return; ended = true;
        clearTimeout(timer); cancelAnimationFrame(raf);
        // Do not lift the intro until the game behind it is ready (its pictures loaded and the home screen drawn); otherwise a slow
        // phone shows a plain purple screen. While it waits, a small "Loading" pulses; then the intro fades out over the home screen.
        let lifted = false;
        const lift = () => {
          if (lifted) return; lifted = true;
          root.classList.add('gbsp-out');
          setTimeout(() => { root.remove(); finish(); }, 450);
        };
        if (!waitFor) { lift(); return; }
        const loader = document.createElement('div'); loader.className = 'gbsp-load'; loader.textContent = 'LOADING';
        const showLoader = setTimeout(() => { if (!lifted) root.appendChild(loader); }, 250);
        const go = () => { clearTimeout(showLoader); lift(); };
        Promise.resolve(waitFor).then(go, go);
        // No timer lifts the intro any more: a game that never finished loading must not be shown half-built. The load error screen (loadError.js) takes over instead.
      };
      const next = () => {
        clearTimeout(timer); cancelAnimationFrame(raf);
        index++;
        if (index >= slides.length) { end(); return; }
        const s = slides[index];
        root.className = 'gbsp';
        root.style.setProperty('--dur', s.seconds + 's');
        if (s.type === 'brand') showBrand(s); else showSponsor(s);
        timer = setTimeout(next, s.seconds * 1000);
      };

      function showSponsor(s) {
        root.innerHTML = `<div class="gbsp-sponsor"><small>SPONSORED BY</small>${s.image ? `<img src="${esc(s.image)}" alt="${esc(s.name)}">` : ''}${s.name ? `<b>${esc(s.name)}</b>` : ''}</div>`;
      }

      function showBrand(s) {
        root.innerHTML = `<div class="gbsp-stage"><canvas></canvas>
<div class="gbsp-bars"><i style="--d:0s"></i><i style="--d:.5s"></i><i style="--d:.25s"></i><i style="--d:.9s"></i><i style="--d:.7s"></i></div>
<div class="gbsp-sweep"></div><div class="gbsp-flash"></div><div class="gbsp-ghosts"></div>
<div class="gbsp-lock"><div class="gbsp-in gbsp-main">${MARK}<div class="gbsp-word">${esc(brand.word || 'LIQUIDITY')}</div><div class="gbsp-sub">${esc(brand.sub || 'UX GAMES')}</div></div></div><div class="gbsp-shine"></div></div>`;
        const lock = root.querySelector('.gbsp-lock'), ghosts = root.querySelector('.gbsp-ghosts');
        if (!motion) { root.classList.add('still'); s.seconds = Math.min(s.seconds, 1.4); clearTimeout(timer); timer = setTimeout(next, s.seconds * 1000); return; }
        for (let i = 1; i <= 4; i++) {
          const c = lock.cloneNode(true), inner = c.querySelector('.gbsp-in');
          inner.classList.remove('gbsp-main'); inner.classList.add('gbsp-ghost'); inner.style.setProperty('--i', i); c.setAttribute('aria-hidden', 'true');
          const sh = c.querySelector('.gbsp-shine'); if (sh) sh.remove(); ghosts.appendChild(c);
        }
        void root.offsetWidth; root.classList.add('go');
        dust(root.querySelector('canvas'), root.querySelector('.gbsp-stage'), s.seconds);
      }

      function dust(cv, stage, seconds) {
        const ctx = cv.getContext && cv.getContext('2d'); if (!ctx) return;
        const r = stage.getBoundingClientRect(), d = globalThis.devicePixelRatio || 1;
        const W = cv.width = r.width * d, H = cv.height = r.height * d, t0 = performance.now(), dots = [];
        for (let i = 0; i < 260; i++) dots.push({ x: Math.random(), y: Math.random(),   // the whole height, so the top of the screen is never an empty black band
           r: .6 + Math.random() * 1.8, p: Math.random() * 6.28, v: .004 + Math.random() * .012, b: Math.random() });
        const draw = now => {
          const t = (now - t0) / 1000; ctx.clearRect(0, 0, W, H);
          dots.forEach(p => {
            p.y -= p.v * .016; if (p.y < 0) p.y = 1;
            const edge = 1 - Math.abs(p.x - .62) * 1.2, a = GB.clamp(edge, 0, 1) * (.25 + .75 * Math.abs(Math.sin(t * 2.2 + p.p))) * (.3 + p.b * .7);
            ctx.fillStyle = `rgba(255,${Math.floor(150 + p.b * 90)},${Math.floor(60 + p.b * 70)},${a})`;
            const px = Math.max(2, Math.round(3 * d)), sz = p.r > 1.4 ? px * 2 : px; ctx.fillRect(Math.round(p.x * W / px) * px, Math.round(p.y * H / px) * px, sz, sz);
          });
          if (t < seconds * .5) raf = requestAnimationFrame(draw);
        };
        raf = requestAnimationFrame(draw);
      }

      // A tap skips ahead (not in the first moment, so a stray touch on opening does not skip the logo).
      const armed = Date.now() + 700;
      root.addEventListener('pointerdown', () => { if (Date.now() > armed) next(); });
      next();
      return {
        skip: end,
        /** Closes the game from under it: stops the timers and removes the overlay at once. */
        remove() { ended = true; clearTimeout(timer); cancelAnimationFrame(raf); root.remove(); },
      };
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
