/**
 * LEVEL BUILDER PAGE (internal testing): place shelves, spinners, spikes and crates on the game's 360 x 640 screen, pick a theme from the kit,
 * check the placement rules as you go, then test play the level in the real game (a practice round: nothing is counted).
 *
 * What it can place today is what the game's rules already know: shelves of any length, spinners that spin either way at three speeds or stand
 * still, spikes that start left or right, crate spots, nubs (short shelves on a side wall) and a Random level (js/random.js). Spinner sizes, the alternating and varying modes, building blocks and ball looping need
 * a game rules update first (asset sheets pages 17 to 19), so they are not offered yet.
 */
(function () {
  'use strict';

  const GB = globalThis.GBlinko, KIT = globalThis.BlinkoBuilderKit, RULES = globalThis.BlinkoBuilderRules;
  const CFG = GB.CONFIG, W = CFG.width, H = CFG.height;
  const $ = id => document.getElementById(id);
  // The loading screen (index.html, js/loading.js) stays over the page until the board's first frame is drawn (frame() below), then fills its
  // bar and fades out as the builder shows under it. Until Jan 1 it was lifted here, before anything was drawn.
  const LOADING = globalThis.BlinkoBuilderLoading;
  const lift = () => { if (LOADING) LOADING.done(); else { const w = $('loading'); if (w) w.remove(); } };
  if (CFG.builder && CFG.builder.enabled === false) { lift(); $('off').hidden = false; return; }
  $('app').hidden = false;

  const STORE = 'blinko-builder-levels', DRAFT = 'blinko-builder-draft';
  const SNAP = 4, FADE_MS = 320, ART_SCALE = 4;   // object art is drawn at 4 art pixels per game pixel
  const SPEEDS = [{ name: 'Slow', v: 1.2 }, { name: 'Medium', v: 1.5 }, { name: 'Fast', v: 1.8 }];
  const N = RULES.numbers(CFG);

  const clone = o => JSON.parse(JSON.stringify(o));
  const snap = v => Math.round(v / SNAP) * SNAP;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fromLevel(lv) {
    return { platforms: clone(lv.platforms || []), chests: clone(lv.chests || []), bars: clone(lv.bars || []), spikes: clone(lv.spikes || []) };
  }

  // review: set by js/review.js while a submitted level is open from the admin site (its board is then kept off this device's draft)
  const state = { level: fromLevel(GB.levels.level1), pal: 'PAL-01', swap: {}, sel: null, history: [], name: 'My level', problems: [], review: null };
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT) || 'null');
    if (d && d.level) Object.assign(state, { level: fromLevel(d.level), pal: d.pal || state.pal, swap: d.swap || {}, name: d.name || state.name });
  } catch (e) { /* no saved draft */ }

  // ---------- pictures (each fades in once loaded; a picture never pops in) ----------
  const pics = {};
  function pic(path) {
    if (!path) return null;
    if (!pics[path]) {
      const el = new Image(), rec = { el, t0: 0 };
      el.onload = () => { rec.t0 = performance.now(); };
      el.src = '../' + path;
      pics[path] = rec;
    }
    return pics[path];
  }
  const alphaOf = rec => (rec && rec.t0 ? clamp((performance.now() - rec.t0) / FADE_MS, 0, 1) : 0);

  function theme() { return KIT.theme(GB, state.pal, state.swap); }
  const hex = n => '#' + (n >>> 0).toString(16).padStart(6, '0');

  // ---------- drawing ----------
  const canvas = $('board'), ctx = canvas.getContext('2d');
  let scale = 1;
  function resize() {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 3);
    const cssW = canvas.clientWidth || 360;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssW * H / W * dpr);
    scale = canvas.width / W;
    refold();   // the drop-downs' closed height follows the tile size, which follows the page width
  }

  function drawPic(path, x, y, w, h, rot) {
    const rec = pic(path), a = alphaOf(rec);
    if (!a) return false;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); if (rot) ctx.rotate(rot);
    ctx.drawImage(rec.el, -w / 2, -h / 2, w, h); ctx.restore();
    return true;
  }

  function bad(kind, i) { return state.problems.some(p => p.items.some(it => it.kind === kind && it.index === i)); }

  function draw(now) {
    const t = theme(), img = t.images, col = t.colors, lv = state.level, time = now / 1000;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = col.background || '#120a24'; ctx.fillRect(0, 0, W, H);
    drawPic(img.background, W / 2, H / 2, W, H);
    // sky zone
    const sky = hex(col.skyZone || 0xff80d5);
    ctx.globalAlpha = 0.18; ctx.fillStyle = sky; ctx.fillRect(0, 0, W, N.sky); ctx.globalAlpha = 0.75;
    ctx.fillRect(0, N.sky - 1, W, 1.5); ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '600 10px Inter, system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SKY: TAP ZONE', W / 2, 18);
    // ground and the character line
    if (img.ground) drawPic(img.ground, W / 2, N.groundTop + 20, W, 40); else { ctx.fillStyle = hex(col.ground || 0x461870); ctx.fillRect(0, N.groundTop, W, 40); }
    ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, N.lowest); ctx.lineTo(W, N.lowest); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillText('KEEP CLEAR FOR THE CHARACTER', W / 2, N.lowest + 14);
    drawPic(img.hero, W / 2, CFG.hero.y - 6, 52, 52);

    // spike lanes (under everything)
    lv.spikes.forEach((s, i) => {
      ctx.setLineDash([3, 5]); ctx.strokeStyle = bad('spikes', i) ? '#ff6b6b' : 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(N.laneMin, s.y); ctx.lineTo(N.laneMax, s.y); ctx.stroke(); ctx.setLineDash([]);
    });
    // shelves
    lv.platforms.forEach((p, i) => {
      const w = p.w * CFG.art.platformScaleX, h = p.h * CFG.art.platformScaleY;
      if (!(img.platform && drawPic(img.platform, p.x, p.y, w, h))) { ctx.fillStyle = hex(col.solid || 0x3a0d5c); ctx.fillRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h); }
      outline('platforms', i, () => ctx.strokeRect(p.x - p.w / 2 - 3, p.y - p.h / 2 - 3, p.w + 6, p.h + 6));
    });
    // crates
    lv.chests.forEach((c, i) => {
      const p = lv.platforms[c.platform]; if (!p) return;
      const cx = p.x + c.offsetX, cy = p.y - p.h / 2 - CFG.chest.height / 2;
      drawPic('assets/shared/items/chest_closed.webp', cx, cy, CFG.chest.width, CFG.chest.height);
      outline('chests', i, () => ctx.strokeRect(cx - 20, cy - 16, 40, 32));
    });
    // spinners: the dashed ring is the full sweep
    const barPath = img.bar || KIT.spinners['SP-01'].path;
    lv.bars.forEach((b, i) => {
      ctx.setLineDash([4, 4]); ctx.strokeStyle = bad('bars', i) ? '#ff6b6b' : 'rgba(255,255,255,.3)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(b.x, b.y, N.R, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      const rec = pic(barPath),
        w = rec && rec.el.naturalWidth ? rec.el.naturalWidth / ART_SCALE : CFG.bar.length,
        h = rec && rec.el.naturalHeight ? rec.el.naturalHeight / ART_SCALE : CFG.bar.thickness;
      drawPic(barPath, b.x, b.y, w, h, b.spin ? time * b.spin : 0);
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(b.x, b.y, 2.2, 0, Math.PI * 2); ctx.fill();
      outline('bars', i, () => { ctx.beginPath(); ctx.arc(b.x, b.y, 24, 0, Math.PI * 2); ctx.stroke(); });
    });
    // spikes
    const spikePath = img.spike || KIT.spikes['SK-A-ST'].path;
    lv.spikes.forEach((s, i) => {
      const rec = pic(spikePath), size = rec && rec.el.naturalWidth ? rec.el.naturalWidth / ART_SCALE : CFG.spike.size;
      drawPic(spikePath, s.x, s.y, size, size, time * CFG.spike.rotationSpeed * (s.speed < 0 ? -1 : 1));
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '700 9px Inter, system-ui, sans-serif';
      ctx.fillText(s.speed < 0 ? '◀' : '▶', s.x + (s.speed < 0 ? -26 : 26), s.y + 3);
      outline('spikes', i, () => { ctx.beginPath(); ctx.arc(s.x, s.y, 21, 0, Math.PI * 2); ctx.stroke(); });
    });
  }

  function outline(kind, i, path) {
    const sel = state.sel && state.sel.kind === kind && state.sel.index === i, wrong = bad(kind, i);
    if (!sel && !wrong) return;
    ctx.save(); ctx.lineWidth = sel ? 2 : 1.5; ctx.strokeStyle = wrong ? '#ff6b6b' : '#ffffff';
    if (sel && wrong) ctx.setLineDash([5, 3]);
    path(); ctx.restore();
  }

  function frame(now) {
    draw(now || 0);
    if (!canvas.classList.contains('bl-ready')) { canvas.classList.add('bl-ready'); lift(); }   // first frame: the builder is ready
    requestAnimationFrame(frame);
  }

  // ---------- changes, history, rules ----------
  function remember() { state.history.push(JSON.stringify(state.level)); if (state.history.length > 60) state.history.shift(); }
  const listeners = [];   // other builder parts (js/submit.js) told after every change, to show whether the board is saved
  function changed() {
    state.problems = RULES.check(levelOut(), CFG);
    if (!state.review) {
      try {
        localStorage.setItem(DRAFT, JSON.stringify({ level: state.level, pal: state.pal, swap: state.swap, name: state.name }));
      } catch (e) {
        /* storage full or private mode */
      }
    }
    renderRules(); renderProps();
    listeners.forEach(fn => { try { fn(); } catch (e) { /* one part's fault */ } });
  }
  function levelOut() {
    const slug = (state.name || 'level').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level';
    return Object.assign({ id: 'built-' + slug, version: 1 }, clone(state.level));
  }

  function renderRules() {
    const box = $('rules');
    if (!state.problems.length) box.innerHTML = '<p class="bl-pass">All rules pass.</p>';
    else box.innerHTML = state.problems.map((p, i) => `<div class="bl-rule" data-rule="${i}"><b>${esc(ruleName(p.rule))}</b><span>${esc(p.text)}</span></div>`).join('');
    $('rules-numbers').textContent = `Ball ${N.d} px wide, safety margin ${N.m}. Spinner sweep radius ${N.R}. Nothing below y ${N.lowest}.`;
  }
  const ruleName = r => ({ A: 'Rule A', B: 'Rule B', C: 'Rule C', D: 'Rule D', E: 'Rule E', top: 'Top', bottom: 'Bottom', wall: 'Edge', crate: 'Crate', pocket: 'Pocket', limits: 'Limits' }[r] || r);
  $('rules').addEventListener('click', e => {
    const row = e.target.closest('[data-rule]'); if (!row) return;
    const p = state.problems[+row.dataset.rule]; if (p && p.items[0]) { state.sel = Object.assign({}, p.items[0]); renderProps(); }
  });

  // ---------- selected piece ----------
  function seg(name, options, current) {
    return `<div class="bl-seg" data-seg="${name}">${options.map(o => `<button type="button" data-v="${esc(o.v)}" aria-pressed="${String(o.v) === String(current)}">${esc(o.name)}</button>`).join('')}</div>`;
  }
  function renderProps() {
    const body = $('props-body'), sel = state.sel, lv = state.level;
    const item = sel && lv[sel.kind] && lv[sel.kind][sel.index];
    $('props-empty').hidden = !!item;
    if (!item) { state.sel = null; body.innerHTML = ''; return; }
    let html = '';
    if (sel.kind === 'platforms') {
      html = `<p><strong>Shelf ${sel.index + 1}</strong> <span class="bl-muted">x ${item.x}, y ${item.y}</span></p>
        <label class="bl-field">Length <input type="range" min="${RULES.NUB.min}" max="180" step="10" value="${item.w}" data-prop="w"><span>${item.w}</span></label>
        <div class="bl-row"><button class="bl-btn" data-act="crate-here">Add a crate here</button><button class="bl-btn bl-danger" data-act="delete">Delete</button></div>`;
    } else if (sel.kind === 'bars') {
      const moving = item.spin !== 0, dir = item.spin < 0 ? -1 : 1, speed = Math.abs(item.spin) || 1.5;
      html = `<p><strong>Spinner ${sel.index + 1}</strong> <span class="bl-muted">x ${item.x}, y ${item.y}</span></p>
        <label class="bl-field">Mode ${seg('mode', [{ name: 'Spinning', v: 'spin' }, { name: 'Stationary', v: 'still' }], moving ? 'spin' : 'still')}</label>
        ${moving ? `<label class="bl-field">Direction ${seg('dir', [{ name: 'Clockwise', v: 1 }, { name: 'Anticlockwise', v: -1 }], dir)}</label>
        <label class="bl-field">Speed ${seg('speed', SPEEDS.map(s => ({ name: s.name, v: s.v })), speed)}</label>`
        : `<p class="bl-note"><strong>Standing still</strong>Its angle is picked at random each round for now. A fixed angle needs a game rules update.</p>`}
        <p class="bl-muted bl-small">Alternating (swinging back and forth) and other sizes need a game rules update, so they come later.</p>
        <div class="bl-row"><button class="bl-btn bl-danger" data-act="delete">Delete</button></div>`;
    } else if (sel.kind === 'spikes') {
      html = `<p><strong>Spike ${sel.index + 1}</strong> <span class="bl-muted">lane y ${item.y}</span></p>
        <label class="bl-field">Starts moving ${seg('sdir', [{ name: 'Left', v: -1 }, { name: 'Right', v: 1 }], item.speed < 0 ? -1 : 1)}</label>
        <label class="bl-field">Speed <input type="range" min="40" max="90" step="5" value="${Math.abs(item.speed)}" data-prop="speed"><span>${Math.abs(item.speed)}</span></label>
        <label class="bl-field">Random start spot <input type="checkbox" data-prop="randomStart" ${item.randomStart ? 'checked' : ''}></label>
        <p class="bl-muted bl-small">Varying (unpredictable) needs a game rules update, so it comes later.</p>
        <div class="bl-row"><button class="bl-btn bl-danger" data-act="delete">Delete</button></div>`;
    } else if (sel.kind === 'chests') {
      html = `<p><strong>Crate ${sel.index + 1}</strong> <span class="bl-muted">on shelf ${item.platform + 1}</span></p>
        <p class="bl-muted bl-small">Drag it along its shelf. Crates give balls, coins, cards and sheep, as in level 1.</p>
        <div class="bl-row"><button class="bl-btn bl-danger" data-act="delete">Delete</button></div>`;
    }
    body.innerHTML = html;
  }

  $('props-body').addEventListener('input', e => {
    const el = e.target, sel = state.sel; if (!sel || !el.dataset.prop) return;
    const item = state.level[sel.kind][sel.index];
    if (el.type === 'range') { if (!el.dataset.live) { remember(); el.dataset.live = '1'; } el.nextElementSibling.textContent = el.value; }
    if (el.dataset.prop === 'w') {
      item.w = +el.value;
      item.x = clamp(item.x, item.w / 2, W - item.w / 2);
      state.level.chests.forEach(c => {
        if (c.platform === sel.index) c.offsetX = clamp(c.offsetX, -(item.w / 2 - 18), item.w / 2 - 18);
      });
    }
    if (el.dataset.prop === 'speed') item.speed = (item.speed < 0 ? -1 : 1) * +el.value;
    if (el.dataset.prop === 'randomStart') { remember(); item.randomStart = el.checked; }
    state.problems = RULES.check(levelOut(), CFG); renderRules();
  });
  $('props-body').addEventListener('change', () => changed());
  $('props-body').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const sel = state.sel, item = sel && state.level[sel.kind][sel.index];
    const group = b.parentElement.dataset.seg;
    if (group && item) {
      remember();
      const v = b.dataset.v;
      if (group === 'mode') item.spin = v === 'still' ? 0 : 1.5;
      if (group === 'dir') item.spin = Math.abs(item.spin) * +v;
      if (group === 'speed') item.spin = (item.spin < 0 ? -1 : 1) * +v;
      if (group === 'sdir') item.speed = Math.abs(item.speed) * +v;
      changed(); return;
    }
    if (b.dataset.act === 'delete') { remember(); remove(sel); state.sel = null; changed(); }
    if (b.dataset.act === 'crate-here') addPiece('chests', sel.index);
  });

  function remove(sel) {
    const lv = state.level;
    lv[sel.kind].splice(sel.index, 1);
    if (sel.kind === 'platforms') {
      lv.chests = lv.chests.filter(c => c.platform !== sel.index).map(c => (c.platform > sel.index ? Object.assign(c, { platform: c.platform - 1 }) : c));
    }
  }

  function addPiece(kind, shelfIndex) {
    const lv = state.level;
    if (kind === 'chests') {
      const k = shelfIndex !== undefined ? shelfIndex : lv.platforms.findIndex((p, i) => !lv.chests.some(c => c.platform === i));
      if (k < 0 || !lv.platforms[k]) { notice('Add a shelf first', 'A crate sits on a shelf, so place a shelf and then add the crate.'); return; }
      remember(); lv.chests.push({ platform: k, offsetX: 0 });
    } else {
      remember();
      if (kind === 'platforms') lv.platforms.push({ x: 180, y: 420, w: 110, h: 14 });
      if (kind === 'bars') lv.bars.push({ x: 180, y: 300, spin: 1.5 });
      if (kind === 'spikes') lv.spikes.push({ x: 180, y: 240, speed: 60, randomStart: true });
    }
    state.sel = { kind, index: lv[kind].length - 1 };
    changed();
  }

  // ---------- board: pick and drag ----------
  function toGame(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }
  function hit(pt) {
    const lv = state.level;
    for (let i = lv.chests.length - 1; i >= 0; i--) {
      const c = lv.chests[i], p = lv.platforms[c.platform]; if (!p) continue;
      const cx = p.x + c.offsetX, cy = p.y - p.h / 2 - CFG.chest.height / 2;
      if (Math.abs(pt.x - cx) < 20 && Math.abs(pt.y - cy) < 16) return { kind: 'chests', index: i };
    }
    for (let i = lv.spikes.length - 1; i >= 0; i--) if (Math.hypot(pt.x - lv.spikes[i].x, pt.y - lv.spikes[i].y) < 22) return { kind: 'spikes', index: i };
    for (let i = lv.bars.length - 1; i >= 0; i--) if (Math.hypot(pt.x - lv.bars[i].x, pt.y - lv.bars[i].y) < 26) return { kind: 'bars', index: i };
    for (let i = lv.platforms.length - 1; i >= 0; i--) {
      const p = lv.platforms[i];
      if (Math.abs(pt.x - p.x) < p.w / 2 + 6 && Math.abs(pt.y - p.y) < p.h / 2 + 8) return { kind: 'platforms', index: i };
    }
    return null;
  }

  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    const pt = toGame(e), found = hit(pt);
    state.sel = found; renderProps();
    if (!found) return;
    const item = state.level[found.kind][found.index];
    drag = { found, start: pt, orig: clone(item), moved: false };
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const pt = toGame(e), dx = pt.x - drag.start.x, dy = pt.y - drag.start.y;
    if (!drag.moved) { if (Math.hypot(dx, dy) < 2) return; remember(); drag.moved = true; }
    const { kind, index } = drag.found, item = state.level[kind][index], o = drag.orig;
    if (kind === 'platforms') { item.x = clamp(snap(o.x + dx), item.w / 2, W - item.w / 2); item.y = clamp(snap(o.y + dy), N.sky + item.h / 2, N.groundTop - item.h / 2); }
    if (kind === 'bars') { item.x = clamp(snap(o.x + dx), 0, W); item.y = clamp(snap(o.y + dy), N.sky, N.groundTop); }
    if (kind === 'spikes') { item.x = clamp(snap(o.x + dx), N.laneMin, N.laneMax); item.y = clamp(snap(o.y + dy), N.sky, N.groundTop - 16); }
    if (kind === 'chests') { const p = state.level.platforms[item.platform], lim = p.w / 2 - CFG.chest.width / 2; item.offsetX = clamp(Math.round((o.offsetX + dx) / 2) * 2, -lim, lim); }
    state.problems = RULES.check(levelOut(), CFG); renderRules();
  });
  const endDrag = () => { if (drag && drag.moved) changed(); else if (drag) renderProps(); drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // ---------- themes ----------
  // The themes sit in a drop-down (Jan 2): one row shows closed, and the theme in use is named beside the heading, so it is clear even when
  // its tile is in a closed row.
  function renderPalettes() {
    const tiles = KIT.palettes.map(p => {
      const bg = p.background || `assets/themes/${p.base}/background.webp`;
      return `<button class="bl-pal" data-pal="${p.id}" aria-pressed="${p.id === state.pal}"><img alt="" src="../${bg}" onload="this.classList.add('bl-in')"><span>${esc(p.name)}</span></button>`;
    }).join('');
    $('palettes').innerHTML = dropdown('themes', 'bl-palettes', 1, 3, tiles, '', KIT.palettes.length);
    $('pal-name').textContent = KIT.byId(state.pal).name;
    fit($('palettes'));
    renderLooks();
  }
  $('palettes').addEventListener('click', e => { const b = e.target.closest('[data-pal]'); if (!b) return; state.pal = b.dataset.pal; renderPalettes(); changed(); });

  // ---------- drop-downs (Jan 2, Tokin: "themes and icons have a drop down with 1 preview row for themes closed and 3 for spikes") ----------
  // A list of tiles in a grid of `cols` columns that shows `rows` rows when closed; its Show all button opens it to every row. The height moves
  // (the shared 240 ms), so rows slide in rather than pop. Which lists are open is kept while the page is open, so a theme pick keeps them.
  const opened = new Set();
  /** The markup: the grid, then a foot row with `lead` on the left (a slot's Theme look button) and Show all on the right. */
  function dropdown(key, cls, rows, cols, tiles, lead, count) {
    return `<div class="bl-fold ${cls}" data-fold="${key}" data-rows="${rows}" style="--cols:${cols}">${tiles}</div>` +
      `<div class="bl-fold-foot">${lead}<button class="bl-chip bl-more" data-more="${key}" aria-expanded="false">Show all ${count}</button></div>`;
  }
  /** Set one drop-down's height to its closed rows or all of them; `box` holds the list and its foot. A list that fits closed has no button. */
  function fit(box, animate) {
    const list = box.querySelector('[data-fold]'), more = box.querySelector('[data-more]'); if (!list || !list.firstElementChild) return;
    const open = opened.has(list.dataset.fold), cs = getComputedStyle(list), gap = parseFloat(cs.rowGap) || 0;
    const pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0), rows = +list.dataset.rows;
    const shut = Math.ceil(list.firstElementChild.getBoundingClientRect().height * rows + gap * (rows - 1) + pad);
    const all = list.scrollHeight, needed = all > shut + 1;
    if (!animate) list.classList.add('bl-still');
    list.style.maxHeight = (open && needed ? all : Math.min(shut, all)) + 'px';
    list.classList.toggle('bl-open', open && needed);
    if (!animate) requestAnimationFrame(() => list.classList.remove('bl-still'));
    more.hidden = !needed;
    more.setAttribute('aria-expanded', String(open && needed));
    more.textContent = open ? 'Show fewer' : `Show all ${list.children.length}`;
  }
  /** Refit every drop-down (after a resize, when the tiles change size). */
  function refold() { document.querySelectorAll('.bl-fold').forEach(l => fit(l.parentElement)); }
  $('app').addEventListener('click', e => {
    const b = e.target.closest('[data-more]'); if (!b) return;
    const k = b.dataset.more; if (opened.has(k)) opened.delete(k); else opened.add(k);
    fit(b.closest('.bl-fold-box'), true);
  });

  // ---------- swap looks (147: a picture of every look, Tokin Dec 30: "add asset preview to the world builder") ----------
  // Each slot: the look in use, larger, with its name and id; under it every look as a picture to tap, in a drop-down (Jan 2): shelves and
  // spinners show one row of four closed, spikes three rows of eight (shape by colour, as on the asset sheet). The theme's own look is the
  // Theme look button under the grid (it was a full-width tile, which ran past the panel on iPhone). Pictures load when shown and fade in.
  const LOOKS = [{ key: 'shelf', label: 'Shelf', table: KIT.shelves, def: 'shelf', cols: 4, rows: 1 },
    { key: 'spinner', label: 'Spinner', table: KIT.spinners, def: 'spinner', cols: 4, rows: 1 },
    { key: 'spike', label: 'Spike', table: KIT.spikes, def: 'spike', cols: 8, rows: 3, grid: true }];
  const img = (path, cls) => `<img class="${cls}" alt="" loading="lazy" decoding="async" src="../${path}" onload="this.classList.add('bl-in')">`;
  /** The look in use for one slot: the swapped one, or the theme's own. */
  function inUse(L) {
    const defId = KIT.byId(state.pal)[L.def],
      id = state.swap[L.key] && L.table[state.swap[L.key]] ? state.swap[L.key] : defId;
    return { id, it: L.table[id], own: id === defId && !state.swap[L.key] };
  }
  function renderLooks() {
    $('looks').innerHTML = LOOKS.map(L => {
      const tile = id => `<button class="bl-thumb" data-look="${L.key}" data-id="${id}" title="${esc(id + ' ' + L.table[id].name)}">${img(L.table[id].path, 'bl-thumb-img')}</button>`;
      const own = `<button class="bl-chip" data-look="${L.key}" data-id="" title="Use the theme's own ${L.label.toLowerCase()}">Theme look</button>`;
      return `<div class="bl-look bl-fold-box" data-slot="${L.key}"><div class="bl-look-head"><strong>${L.label}</strong><span class="bl-muted bl-look-name"></span></div>` +
        `<div class="bl-look-show bl-look-${L.key}"></div>` +
        dropdown(L.key, L.grid ? 'bl-look-grid' : 'bl-look-wide', L.rows, L.cols, Object.keys(L.table).map(tile).join(''), own, Object.keys(L.table).length);
    }).join('');
    LOOKS.forEach(L => { showLook(L); fit($('looks').querySelector(`[data-slot="${L.key}"]`)); });
  }
  /** One slot after a pick: which tile is pressed, the name, and the larger picture (crossing over, the shared 240 ms). */
  function showLook(L) {
    const box = $('looks').querySelector(`[data-slot="${L.key}"]`); if (!box) return;
    const u = inUse(L);
    box.querySelectorAll('[data-look]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id ? b.dataset.id === state.swap[L.key] : !state.swap[L.key])));
    box.querySelector('.bl-look-name').textContent = `${u.id} ${u.it.name}${u.own ? ' (theme)' : ''}`;
    const show = box.querySelector('.bl-look-show'), olds = [...show.querySelectorAll('img')];
    if (olds.length && olds[olds.length - 1].getAttribute('src') === '../' + u.it.path) return;
    show.insertAdjacentHTML('beforeend', img(u.it.path, 'bl-look-img'));
    olds.forEach(o => { o.classList.remove('bl-in'); setTimeout(() => o.remove(), 260); });
  }
  $('looks').addEventListener('click', e => {
    const b = e.target.closest('[data-look]'); if (!b) return;
    const L = LOOKS.find(x => x.key === b.dataset.look);
    if (b.dataset.id) state.swap[L.key] = b.dataset.id; else delete state.swap[L.key];
    showLook(L); changed();
  });

  // ---------- dialogs ----------
  // opts.ownButtons: the dialog's body has its own Cancel beside its main button (data-act="modal-close"), so the foot's lone Cancel is hidden
  function openModal(title, html, opts) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = html;
    $('modal').classList.toggle('bl-own-btns', !!(opts && opts.ownButtons));
    $('modal').hidden = false;
    lock(true);
  }
  function closeModal() { $('modal').hidden = true; lock(false); }
  function lock(on) { document.documentElement.classList.toggle('bl-locked', on || !$('play').hidden || !$('modal').hidden); }
  function notice(title, text) { openModal(title, `<p>${esc(text)}</p>`); }
  $('modal').addEventListener('click', e => { if (e.target === $('modal') || (e.target.dataset && e.target.dataset.act === 'modal-close')) closeModal(); });

  function saved() { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch (e) { return []; } }
  function keep(list) { localStorage.setItem(STORE, JSON.stringify(list)); }
  /** The saved copy of the board as it is now (same name, same pieces and looks), or null when the board has changes that aren't saved. */
  function savedCopy() {
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const s = saved().find(x => x.name === state.name);
    return s && same(fromLevel(s.level), fromLevel(state.level)) && (s.pal || 'PAL-01') === state.pal && same(s.swap || {}, state.swap) ? s : null;
  }

  function saveDialog() {
    openModal('Save this level', `<label class="bl-field">Name <input type="text" id="save-name" maxlength="40" value="${esc(state.name)}"></label>
      <p class="bl-muted bl-small">Saved on this device only.</p><div class="bl-row"><button class="bl-btn bl-primary" id="save-go">Save</button></div>`);
    $('save-go').onclick = () => {
      state.name = ($('save-name').value || '').trim() || 'My level';
      const list = saved().filter(s => s.name !== state.name);
      list.unshift({ name: state.name, savedAt: Date.now(), pal: state.pal, swap: state.swap, level: state.level });
      keep(list.slice(0, 40)); changed(); closeModal();
    };
  }
  function openDialog() {
    const list = saved();
    openModal(
      'Open a level',
      list.length
        ? `<div class="bl-list">${list.map((s, i) => `<button data-open="${i}"><span>${esc(s.name)}</span><span class="bl-muted">${new Date(s.savedAt).toLocaleDateString()}</span></button>`).join('')}</div>
      <p class="bl-muted bl-small">Opening one replaces the board. Undo brings the board back.</p>`
        : '<p class="bl-muted">No saved levels on this device yet.</p>'
    );
    $('modal-body').onclick = e => {
      const b = e.target.closest('[data-open]'); if (!b) return;
      const s = saved()[+b.dataset.open]; if (!s) return;
      remember(); Object.assign(state, { level: fromLevel(s.level), pal: s.pal || 'PAL-01', swap: s.swap || {}, name: s.name, sel: null });
      renderPalettes(); changed(); closeModal();
    };
  }
  function exportDialog() {
    const data = JSON.stringify({ format: 'blinko-level/1', name: state.name, palette: state.pal, swap: state.swap, level: levelOut() }, null, 2);
    openModal(
      'Export or import',
      `<p class="bl-muted bl-small">The level as a file, in the same shape as level 1, plus its theme.</p>
      <div class="bl-row"><button class="bl-btn bl-primary" id="ex-dl">Download file</button><button class="bl-btn" id="ex-copy">Copy</button><label class="bl-btn">Import a file<input type="file" id="ex-file" accept="application/json,.json" hidden></label></div>
      <p class="bl-muted bl-small" id="ex-msg"></p>`
    );
    $('ex-dl').onclick = () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      a.download = (levelOut().id || 'level') + '.json'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    };
    $('ex-copy').onclick = () => {
      (navigator.clipboard ? navigator.clipboard.writeText(data) : Promise.reject()).then(
        () => {
          $('ex-msg').textContent = 'Copied.';
        },
        () => {
          $('ex-msg').textContent = 'Could not copy on this browser; use Download file.';
        }
      );
    };
    $('ex-file').onchange = e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      f.text().then(txt => {
        const d = JSON.parse(txt), lv = d.level || d;
        const problems = GB.validate.level(Object.assign({ id: 'import' }, lv));
        if (problems.length) throw new Error(problems[0]);
        remember(); Object.assign(state, { level: fromLevel(lv), pal: d.palette || state.pal, swap: d.swap || {}, name: d.name || state.name, sel: null });
        renderPalettes(); changed(); closeModal();
      }).catch(err => { $('ex-msg').textContent = 'That file is not a level: ' + (err && err.message || err); });
    };
  }

  // ---------- test play ----------
  let game = null;
  function testPlay(force) {
    const level = levelOut();
    const problems = GB.validate.level(level);
    if (problems.length) { notice('This level cannot run yet', problems[0]); return; }
    if (state.problems.length && !force) {
      openModal(
        'Some rules are not met',
        `<p>${state.problems.length} rule${state.problems.length === 1 ? '' : 's'} not met. You can still try it, to see how it plays.</p><div class="bl-row"><button class="bl-btn bl-primary" id="play-anyway">Test it anyway</button></div>`
      );
      $('play-anyway').onclick = () => { closeModal(); testPlay(true); };
      return;
    }
    const t = theme();
    $('play').hidden = false; lock(true);
    try {
      game = globalThis.GiddysBlinko.mount($('play-slot'), { level, theme: t, themes: [t], unlocked: 'all', assetBase: '../', splash: false, updateCheck: false });
    } catch (err) { closePlay(); notice('Test play could not start', String(err && err.message || err)); }
  }
  function closePlay() {
    if (game) { try { game.destroy(); } catch (e) { /* already gone */ } game = null; }
    $('play-slot').innerHTML = ''; $('play').hidden = true; lock(false);
  }
  $('play').addEventListener('click', e => { if (e.target.dataset && e.target.dataset.act === 'play-close') closePlay(); });

  // ---------- toolbar and top buttons ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.add) { addPiece(b.dataset.add, state.sel && state.sel.kind === 'platforms' ? state.sel.index : undefined); return; }
    const act = b.dataset.act;
    if (act === 'undo') { const prev = state.history.pop(); if (prev) { state.level = JSON.parse(prev); state.sel = null; changed(); } }
    if (act === 'mirror') {
      remember(); const lv = state.level;
      lv.platforms.forEach(p => { p.x = W - p.x; });
      lv.bars.forEach(bb => { bb.x = W - bb.x; bb.spin = -bb.spin || 0; });
      lv.spikes.forEach(s => { s.x = W - s.x; s.speed = -s.speed; });
      lv.chests.forEach(c => { c.offsetX = -c.offsetX || 0; });
      changed();
    }
    if (act === 'level1') { remember(); state.level = fromLevel(GB.levels.level1); state.sel = null; changed(); }
    if (act === 'clear') { remember(); state.level = { platforms: [], chests: [], bars: [], spikes: [] }; state.sel = null; changed(); }
    if (act === 'random') {   // js/random.js: a level that passes every rule, made here (no server)
      const lv = globalThis.BlinkoBuilderRandom && globalThis.BlinkoBuilderRandom.make(CFG, RULES);
      if (lv) { remember(); state.level = lv; state.sel = null; changed(); }
    }
    if (act === 'test') testPlay(false);
    if (act === 'save') saveDialog();
    if (act === 'load') openDialog();
    if (act === 'export') exportDialog();
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('play').hidden) closePlay(); else if (!$('modal').hidden) closeModal(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.sel && e.target === document.body) { remember(); remove(state.sel); state.sel = null; changed(); }
  });

  addEventListener('resize', resize);
  resize(); renderPalettes(); changed(); requestAnimationFrame(frame);
  // For the builder's other parts (js/submit.js, js/review.js), the tests and the console.
  GB.BuilderApp = {
    state, levelOut, testPlay, closePlay, fromLevel, savedCopy, saveDialog, openDialog, openModal, closeModal, notice, esc,
    changed, renderPalettes, onChange: fn => { if (typeof fn === 'function') listeners.push(fn); },
  };
})();
