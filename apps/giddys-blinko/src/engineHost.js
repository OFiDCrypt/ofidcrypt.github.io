/**
 * The points engine host for the standalone page and the store apps: the one place that talks to the points engine (team 2's server).
 * The game files stay engine-free ("the game plays; the host decides"): this file only uses the game's public hooks
 * (mount options profile / onEvent / onAction / leaderboard / nextRound / serverUrl, and game.setProfile / setUnlocked / setThemes).
 * Spec: HOOKS.md and BLINKO-ENGINE-PLAN.md in OFiDCrypt/trip-sheet (branch duet-notes). The engine's routes live under /v1.
 *
 *   const engine = GB.EngineHost.create({ client: 'web' | 'ios' | 'android', onAction: previous hook (optional), storage, fetch, ui, accountsUrl });
 *
 * accountsUrl (or GB.CONFIG.engine.accountsUrl): the account service. When set, the Account drawer adds SIGN IN WITH EMAIL: a code emailed to
 * the player signs in to the account service, which gives a 60-second token the points engine accepts (POST /v1/auth/account), so this phone's
 * guest points join the account and the same email reaches them from any app. The account session is ended straight away; only the engine's
 * session is kept, as with the other ways in. Without it nothing changes.
 *   const game = GiddysBlinko.mount(el, { ...options, ...engine.options });
 *   engine.attach(game);
 *
 * What it keeps: the player key (the account itself), the refresh token, the round tickets, and the outbox of finished rounds waiting to be
 * sent. All of it sits in one storage entry (localStorage by default; a store app can pass `storage` with getItem / setItem). The short-lived
 * access token stays in memory only. Nothing secret ever goes into a web address, a log line or the game.
 */
(function (GB) {
  'use strict';

  const KEY = 'giddys-blinko.engine.v1';
  const UI_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';   // the phone's own font, for the sign-in and message boxes
  const LINK_CODE_LEN = 6;
  // Dec 24 (Madden: "Can you implement the Have Trip Sheet? idea"): the email dialogs offer Trip Sheet as a third, quieter choice, so a
  // home-screen or store copy of Blinko, which Trip Sheet's "Open in browser" can't reach, signs in to Trip Sheet's account with a code.
  const TRIP_SHEET_ALT = { lead: 'HAVE TRIP SHEET?', link: 'USE IT INSTEAD' };   // plain line, then the link under it (Madden, Dec 24)
  const ALT_PICKED = '\u0000alt';   // what confirm / prompt answer when that choice is picked (never typed)

  class EngineError extends Error {
    constructor(status, code, message, body) {
      super(message || code || 'request failed');
      this.status = status; this.code = code || 'error'; this.body = body || null;
      this.retryAfter = body && body.error && Number(body.error.retryAfter) || (body && Number(body.retryAfter)) || 0;
    }
  }

  const cleanClient = c => (c === 'ios' || c === 'android' ? c : 'web');
  const cleanCode = text => String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const prettyCode = code => (code && code.length === LINK_CODE_LEN ? `${code.slice(0, 3)}-${code.slice(3)}` : String(code || ''));
  const num = n => Number(n || 0).toLocaleString('en-US');

  /** Find the price of an item id anywhere inside a catalog answer (its exact shape is the engine's; this accepts lists and maps). */
  function findPrice(node, id, depth) {
    if (!node || typeof node !== 'object' || (depth || 0) > 6) return null;
    if (!Array.isArray(node) && node.id === id) { const p = node.price !== undefined ? node.price : node.cost; if (typeof p === 'number') return p; }
    const kids = Array.isArray(node) ? node : Object.keys(node).map(k => node[k]);
    for (const k of kids) { const r = findPrice(k, id, (depth || 0) + 1); if (r !== null) return r; }
    if (!Array.isArray(node) && typeof node[id] === 'number') return node[id];
    return null;
  }

  const KNOWN_KINDS = ['character', 'card-back', 'menu'];   // what the game can show; any other kind in the catalog is skipped

  /** Read a GET /v1/catalog answer: { items: [{ id, kind, name, price, owned }], aliases: { oldId: newId }, points }. Unknown kinds and malformed items are skipped. */
  function readCatalog(data) {
    const out = { items: {}, aliases: {}, points: null };
    if (!data || typeof data !== 'object') return out;
    (Array.isArray(data.items) ? data.items : []).forEach(it => {
      if (it && typeof it.id === 'string' && KNOWN_KINDS.includes(it.kind))
        out.items[it.id] = {
          id: it.id,
          kind: it.kind,
          name: it.name,
          price: typeof it.price === 'number' ? it.price : null,
          owned: it.owned === true,
        };
    });
    if (data.aliases && typeof data.aliases === 'object') Object.keys(data.aliases).forEach(k => { if (typeof data.aliases[k] === 'string') out.aliases[k] = data.aliases[k]; });
    if (typeof data.points === 'number') out.points = data.points;
    return out;
  }

  // ---- the small dialogs (confirm, type a code, show a code), drawn over the game in the Liquidity UI colours ---------------------------------------------

  /** The dialog colours from the game's menu colours (tokens(): the look and card back theme the player chose): shared with the game's own boxes, GB.Tokens.dialog. */
  const palette = t => GB.Tokens.dialog(t);

  // The dialogs' fade: the drawers' shade time (GB.Drawer.SPEC.SHADE_MS) and its curve (CSS ease), the card growing in from a touch smaller.
  const FADE_CURVE = 'ease', CARD_FROM = 0.96;
  const FADE_MS = (GB.Drawer && GB.Drawer.SPEC && GB.Drawer.SPEC.SHADE_MS) || 340;
  const BUSY_MIN_MS = 900;
  /** Under the camera picture in the swap code scanner: what the camera is for (Dec 31, the Play app's camera permission is for this alone). */
  const CAMERA_WHY = 'Blinko uses the camera only to read this code. No picture is kept or sent.';   // a progress dialog shows at least this long before its result

  function domUi(getTokens) {
    const doc = globalThis.document;
    if (!doc || !doc.body) return null;
    const style = (el, css) => { Object.assign(el.style, css); return el; };
    function open(spec) {
      return new Promise(resolve => {
        let tokens = null; try { tokens = getTokens ? getTokens() : null; } catch (e) { tokens = null; }
        const P = palette(tokens);
        const shade = style(doc.createElement('div'), { position: 'fixed', inset: '0', zIndex: '40', background: P.shade, display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: 'max(16px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px)) max(16px, env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px))' });
        shade.setAttribute('role', 'dialog'); shade.setAttribute('aria-modal', 'true');
        const card = style(doc.createElement('div'), { width: '100%', maxWidth: '320px', boxSizing: 'border-box', background: P.card, border: `2px solid ${P.accent}`, borderRadius: '14px',
          padding: '18px 16px 16px', color: P.body, font: `14px/1.4 ${UI_FONT}`, textAlign: 'center' });
        const titleEl = card.appendChild(style(doc.createElement('div'), { color: P.head, font: `bold 17px/1.25 ${UI_FONT}`, marginBottom: '8px' }));
        titleEl.textContent = spec.title || '';
        const bodyEl = spec.body || spec.busy ? card.appendChild(style(doc.createElement('div'), { marginBottom: '12px' })) : null;
        if (bodyEl) bodyEl.textContent = spec.body || '';
        // the code itself: selectable (the page turns selection off for the game), and with a COPY button beside OK (spec.copy)
        if (spec.image) {   // a picture (a Blob) under the title: the share card
          const img = style(doc.createElement('img'), { display: 'block', width: '100%', height: 'auto', borderRadius: '10px', margin: '0 0 12px', border: `1px solid ${P.accent}` });
          img.alt = spec.alt || '';
          try { img.src = URL.createObjectURL(spec.image); } catch (e) { /* no picture: the text still shows */ }
          card.insertBefore(img, card.children[1] || null);
        }
        if (spec.gift) {   // Dec 25 card gifts (src/cardGifts.js): "From Giddy's", the card standing in the middle, its name, then the message in a box
          const from = style(doc.createElement('div'), { color: P.body, opacity: '0.8', font: `12px/1.3 ${UI_FONT}`, margin: '-4px 0 10px' });
          from.textContent = spec.lead || '';
          const img = style(doc.createElement('img'), { display: 'block', width: '56%', maxWidth: '170px', height: 'auto', margin: '0 auto', borderRadius: '12px' });
          img.alt = spec.imageAlt || '';
          if (spec.imageUrl) img.src = spec.imageUrl; else img.style.display = 'none';
          img.addEventListener('error', () => { img.style.display = 'none'; });   // a missing picture never blocks the gift
          const nameEl = style(doc.createElement('div'), {
            color: P.ink,
            font: `bold 14px/1.3 ${UI_FONT}`,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            margin: '8px 0 10px',
          });
          nameEl.textContent = spec.name || '';
          [from, img, nameEl].reverse().forEach(el => card.insertBefore(el, card.children[1] || null));
          if (bodyEl && bodyEl.textContent)
            Object.assign(bodyEl.style, {
              textAlign: 'left',
              whiteSpace: 'pre-line',
              overflowWrap: 'anywhere',
              padding: '10px 12px',
              borderRadius: '12px',
              border: `1px solid ${P.accent}`,
              maxHeight: '30vh',
              overflowY: 'auto',
            });
        }
        if (spec.pair) {   // Dec 29 card swaps (src/cardSwaps.js): what you give and what you get, side by side, each with its name and copy number
          const grid = style(doc.createElement('div'), { display: 'flex', gap: '10px', margin: '0 0 12px' });
          [['YOU GIVE', spec.pair.give], ['YOU GET', spec.pair.get]].forEach(([label, c]) => {
            const col = grid.appendChild(style(doc.createElement('div'), { flex: '1 1 0', minWidth: '0', padding: '8px 6px', borderRadius: '12px', border: `1px solid ${P.accent}` }));
            const lab = col.appendChild(
              style(doc.createElement('div'), {
                color: P.body,
                opacity: '0.8',
                font: `bold 11px/1.2 ${UI_FONT}`,
                letterSpacing: '0.08em',
                marginBottom: '6px',
              })
            );
            lab.textContent = label;
            const img = col.appendChild(style(doc.createElement('img'), { display: 'block', width: '100%', maxWidth: '120px', height: 'auto', margin: '0 auto', borderRadius: '8px' }));
            img.alt = `${c.name} card`;
            if (c.imageUrl) img.src = c.imageUrl; else img.style.display = 'none';
            img.addEventListener('error', () => { img.style.display = 'none'; });   // a missing picture never blocks the swap: the name still says it
            const nm = col.appendChild(
              style(doc.createElement('div'), {
                color: P.ink,
                font: `bold 13px/1.25 ${UI_FONT}`,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                margin: '6px 0 2px',
                overflowWrap: 'anywhere',
              })
            );
            nm.textContent = c.name;
            const cp = col.appendChild(style(doc.createElement('div'), { color: P.body, font: `11px/1.3 ${UI_FONT}` }));
            cp.textContent = c.copy || '';
          });
          card.insertBefore(grid, bodyEl || null);
        }
        if (spec.qrSvg) {   // Dec 30 offline card swaps (src/offlineSwaps.js): a QR code to scan, drawn by vendor/cabin-link/qr.js (our own SVG markup, no outside text in it)
          const box = style(doc.createElement('div'), {
            width: '100%',
            maxWidth: '240px',
            margin: '0 auto 12px',
            padding: '10px',
            boxSizing: 'border-box',
            background: '#ffffff',
            borderRadius: '12px',
          });
          box.innerHTML = spec.qrSvg;
          const svg = box.firstElementChild; if (svg) { svg.setAttribute('width', '100%'); svg.removeAttribute('height'); svg.style.display = 'block'; }
          card.insertBefore(box, bodyEl || null);
        }
        let stopCamera = () => {};
        if (spec.scanner) {
          // Card swaps: the camera reads the other phone's QR code (vendor/cabin-link/scan.js, the shared cabin-link scanner: the browser's own
          // reader, else jsQR), and a pasted code always works. Dec 31 (Madden: "Build the camera scan"): the Play app now has the camera
          // permission for this alone, so the line under the picture says what the camera is for (Google Play's Families rules).
          const Scan = globalThis.CabinScan, canScan = !!(Scan && Scan.hasCamera());
          const pasteWords = 'Ask them to tap COPY CODE and send it to you (AirDrop or Nearby Share work with no signal), then paste it here:';
          let note = null;
          if (canScan) {
            const video = style(doc.createElement('video'), { display: 'block', width: '100%', maxHeight: '38vh', objectFit: 'cover', borderRadius: '12px', background: '#000', margin: '0 0 6px' });
            video.setAttribute('playsinline', ''); video.muted = true; video.setAttribute('aria-label', 'Camera');
            card.insertBefore(video, bodyEl ? bodyEl.nextSibling : null);
            const why = style(doc.createElement('div'), { color: P.body, opacity: '0.75', font: `11px/1.35 ${UI_FONT}`, margin: '0 0 12px' });
            why.textContent = CAMERA_WHY;
            card.insertBefore(why, video.nextSibling);
            const scan = Scan.start(video, {
              jsqrUrl: 'vendor/cabin-link/jsqr.js',
              onCode: text => { input.value = text; done(true); },
              onDenied: reason => {   // turned down, or no camera: the paste box is the way, and the words say why
                video.style.display = 'none'; why.style.display = 'none';
                if (note) note.textContent = (reason === 'denied' ? 'The camera is off for Blinko. ' : 'No camera was found. ') + pasteWords;
              },
            });
            stopCamera = () => scan.stop();
          }
          note = card.appendChild(style(doc.createElement('div'), { color: P.body, opacity: '0.85', font: `12px/1.35 ${UI_FONT}`, margin: '0 0 6px' }));
          note.textContent = canScan ? 'Or paste a code they sent you:' : 'This phone can\u2019t scan codes. ' + pasteWords;
        }
        let bigEl = null;
        if (spec.big) {
          bigEl = card.appendChild(style(doc.createElement('div'), { color: P.ink, font: 'bold 34px/1.1 ui-monospace, Menlo, Consolas, monospace', letterSpacing: '0.12em', margin: '4px 0 14px',
            userSelect: 'all', WebkitUserSelect: 'all', cursor: 'text' }));
          bigEl.textContent = spec.big;
        }
        let picked = null;
        if (spec.list) {   // Dec 30 nearby card swaps (src/offlineSwaps.js): the phones found nearby, one full-width row each; tapping one answers its id
          const box = card.appendChild(
            style(doc.createElement('div'), {
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              margin: '0 0 14px',
              maxHeight: spec.maxHeight || '36vh',
              overflowY: 'auto',
            })
          );
          const draw = items => {
            box.textContent = '';
            if (!items.length) {   // nobody yet: the waiting line
              const empty = box.appendChild(
                style(doc.createElement('div'), {
                  color: P.body,
                  opacity: '0.85',
                  font: `13px/1.35 ${UI_FONT}`,
                  padding: '10px 4px',
                })
              );
              empty.textContent = spec.empty || '';
              return;
            }
            items.forEach(it => {
              const b = box.appendChild(
                style(doc.createElement('button'), {
                  width: '100%',
                  padding: '12px 10px',
                  borderRadius: '10px',
                  cursor: 'pointer',
                  touchAction: 'manipulation',
                  WebkitTapHighlightColor: 'transparent',
                  border: `2px solid ${P.accent}`,
                  background: 'transparent',
                  color: P.ink,
                  font: `bold 15px/1.2 ${UI_FONT}`,
                  overflowWrap: 'anywhere',
                })
              );
              b.type = 'button'; b.textContent = it.label;
              b.addEventListener('click', e => { e.stopPropagation(); picked = it.id; done(true); });
            });
            const n = items.length; setTimeout(() => { live.textContent = spec.liveText ? spec.liveText(n) : n === 1 ? '1 phone found' : `${n} phones found`; }, 0);   // screen readers hear it (live is made further down)
          };
          draw(spec.items || []);
          if (spec.handle) spec.handle.update = draw;
        }
        let input = null;
        if (spec.scanner) {
          input = card.appendChild(style(doc.createElement('textarea'), { width: '100%', boxSizing: 'border-box', padding: '8px', margin: '0 0 14px', background: P.field, color: P.ink,
            border: `2px solid ${P.accent}`, borderRadius: '10px', font: '12px/1.3 ui-monospace, Menlo, Consolas, monospace', resize: 'none' }));
          input.rows = 3; input.spellcheck = false; input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off'); input.setAttribute('aria-label', 'Swap code');
        }
        if (spec.input) {
          const email = !!spec.email,
            digits = !!spec.digits; // an email address (any case, full length) or a numeric code from an email
          const plain = !!spec.text || email; // a name or an email, not a code: normal letters and a plainer face
          input = style(doc.createElement('input'), {
            width: '100%',
            boxSizing: 'border-box',
            padding: '10px',
            margin: '0 0 14px',
            textAlign: 'center',
            background: P.field,
            color: P.ink,
            border: `2px solid ${P.accent}`,
            borderRadius: '10px',
            font: plain
              ? `bold 18px/1.2 ${UI_FONT}`
              : 'bold 22px/1.1 ui-monospace, Menlo, Consolas, monospace',
            letterSpacing: plain ? '0' : '0.12em',
            textTransform: plain ? 'none' : 'uppercase',
          });
          input.type = email ? 'email' : spec.secret ? 'password' : 'text';   // secret: a parent PIN (src/parentControls.js), shown as dots
          input.maxLength = spec.max || (email ? 254 : digits ? 6 : plain ? 20 : 12);
          input.placeholder = spec.input;
          input.autocomplete = email ? 'email' : digits ? 'one-time-code' : 'off';
          input.autocapitalize = email || spec.raw ? 'off' : plain ? 'words' : 'characters';
          input.spellcheck = false;
          if (spec.raw) input.setAttribute('autocorrect', 'off'); // raw: typed exactly (a wallet address)
          if (email || digits) input.inputMode = email ? 'email' : 'numeric';
          if (spec.value) input.value = spec.value;
          input.setAttribute('aria-label', spec.title || 'Code');
          card.appendChild(input);
        }
        const row = style(doc.createElement('div'), { display: 'flex', gap: '10px', justifyContent: 'center' });
        const live = style(doc.createElement('div'), { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' });
        let closed = false;
        const done = (ok, alt) => {   // the answer counts at once; the dialog fades out the way it came in, then goes
          if (closed) return;
          closed = true;
          shade.style.pointerEvents = 'none';
          shade.style.opacity = '0'; card.style.transform = `scale(${CARD_FROM})`;
          setTimeout(() => shade.remove(), FADE_MS + 40);
          stopCamera();
          resolve({ ok, alt: !!alt, value: picked != null ? picked : input ? input.value : '' });
        };
        if (spec.handle) spec.handle.close = () => done(false);   // a dialog the caller can take down (ui.waiting)
        const addButtons = list => list.forEach((b, i) => {   // the last OK button is the filled one
          const filled = b.ok && i === list.length - 1;
          const btn = style(doc.createElement('button'), {
            flex: '1',
            padding: '11px 8px',
            borderRadius: P.round ? '999px' : '10px',
            cursor: 'pointer',
            touchAction: 'manipulation',
            WebkitTapHighlightColor: 'transparent',
            font: `bold 14px/1 ${UI_FONT}`,
            letterSpacing: '0.06em',
            border: `2px solid ${P.accent}`,
            background: filled ? P.accent : 'transparent',
            color: filled ? P.onAccent : P.accent,
          });
          btn.type = 'button'; btn.textContent = b.label;
          if (b.copy) {   // copies the code and stays open; where the clipboard is refused, the code is selected for a long press instead
            btn.addEventListener('click', e => {
              e.stopPropagation();
              const text = String(spec.copy || spec.big || ''),
                picked = () => {
                  try {
                    const r = doc.createRange();
                    r.selectNodeContents(bigEl);
                    const s = globalThis.getSelection();
                    s.removeAllRanges();
                    s.addRange(r);
                  } catch (x) {
                    /* nothing to select */
                  }
                };
              const nav = globalThis.navigator;
              const heard = t => { live.textContent = ''; setTimeout(() => { live.textContent = t; }, 30); };   // screen readers hear it
              if (nav && nav.clipboard && nav.clipboard.writeText)
                nav.clipboard.writeText(text).then(
                  () => {
                    btn.textContent = 'COPIED';
                    heard('Code copied');
                  },
                  () => {
                    picked();
                    heard('Code selected. Copy it from the menu.');
                  }
                );
              else picked();
            });
          } else btn.addEventListener('click', e => { e.stopPropagation(); done(!!b.ok); });
          row.appendChild(btn);
        });
        if (spec.busy) {
          // A progress dialog (ui.progress): a turning ring in place of the buttons until finish() puts the result and an OK button in the same card.
          const ring = row.appendChild(style(doc.createElement('div'), { width: '26px', height: '26px', margin: '4px auto', boxSizing: 'border-box', borderRadius: '50%',
            border: `3px solid ${P.accent}`, borderTopColor: 'transparent' }));
          ring.setAttribute('aria-hidden', 'true');
          if (typeof ring.animate === 'function') ring.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 900, iterations: Infinity });
          const openedAt = Date.now();
          spec.handle.finish = next => {   // shown at least BUSY_MIN_MS, so "Syncing" can be read before the summary replaces it
            setTimeout(() => {
              if (closed) return;
              titleEl.textContent = next.title || ''; bodyEl.textContent = next.body || '';
              row.textContent = ''; addButtons([{ label: next.ok || 'OK', ok: true }]);
              live.textContent = `${next.title || ''}. ${next.body || ''}`;   // screen readers hear the result
            }, Math.max(0, BUSY_MIN_MS - (Date.now() - openedAt)));
          };
        } else addButtons(spec.buttons || [{ label: 'OK', ok: true }]);
        card.appendChild(row);
        if (spec.copyText) {   // offline card swaps: COPY CODE under the buttons, smaller and quieter than them; copies and stays open
          const box = style(doc.createElement('div'), { margin: '14px auto 0', textAlign: 'center' });
          const link = style(doc.createElement('button'), { display: 'inline-block', padding: '4px 8px', border: '0', background: 'none', cursor: 'pointer', color: P.accent,
            font: `bold 13px/1.3 ${UI_FONT}`, letterSpacing: '0.04em', textDecoration: 'underline', textUnderlineOffset: '3px',
            touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' });
          link.type = 'button'; link.textContent = 'COPY CODE';
          link.addEventListener('click', e => {
            e.stopPropagation();
            const nav = globalThis.navigator, said = t => { link.textContent = t; live.textContent = ''; setTimeout(() => { live.textContent = t; }, 30); };
            if (nav && nav.share) nav.share({ text: spec.copyText }).then(() => said('SENT'), () => {});   // phones: the share sheet (AirDrop, Nearby Share)
            else if (nav && nav.clipboard && nav.clipboard.writeText) nav.clipboard.writeText(spec.copyText).then(() => said('COPIED'), () => {});
          });
          box.appendChild(link); card.appendChild(box);
        }
        if (spec.alt && !spec.busy) {   // Dec 24: a quieter third choice under the buttons: a plain line ("HAVE TRIP SHEET?") and the link under it
          const alt = typeof spec.alt === 'string' ? { lead: '', link: spec.alt } : spec.alt;
          const box = style(doc.createElement('div'), { margin: '14px auto 0', textAlign: 'center', maxWidth: '100%' });
          if (alt.lead) {
            const lead = style(doc.createElement('div'), { color: P.ink, font: `bold 13px/1.3 ${UI_FONT}`, letterSpacing: '0.04em' });
            lead.textContent = alt.lead;
            box.appendChild(lead);
          }
          const link = style(doc.createElement('button'), { display: 'inline-block', margin: '2px 0 0', padding: '4px 8px', border: '0', background: 'none', cursor: 'pointer',
            color: P.accent, font: `bold 13px/1.3 ${UI_FONT}`, letterSpacing: '0.04em', textDecoration: 'underline',
            textUnderlineOffset: '3px', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', maxWidth: '100%', whiteSpace: 'normal' });
          link.type = 'button'; link.textContent = alt.link;
          if (alt.lead) link.setAttribute('aria-label', `${alt.lead} ${alt.link}`);
          link.addEventListener('click', e => { e.stopPropagation(); done(false, true); });
          box.appendChild(link);
          card.appendChild(box);
        }
        shade.appendChild(card);
        live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite'); shade.appendChild(live);
        ['pointerdown', 'touchstart', 'mousedown'].forEach(t => shade.addEventListener(t, e => e.stopPropagation()));
        // Fades in (and out) with the drawers' shade timing and curve, so it never flashes onto the screen.
        shade.style.opacity = '0'; shade.style.transition = `opacity ${FADE_MS}ms ${FADE_CURVE}`;
        card.style.transform = `scale(${CARD_FROM})`; card.style.transition = `transform ${FADE_MS}ms ${FADE_CURVE}`;
        doc.body.appendChild(shade);
        void shade.offsetWidth;   // the starting look is drawn first, so the change below animates
        shade.style.opacity = '1'; card.style.transform = 'scale(1)';
        if (input) input.focus();
      });
    }
    return {
      /** A dialog that waits (a turning ring, no buttons): -> { finish({ title, body, ok }) } turns it into a plain result with an OK button. */
      progress: ({ title, body }) => {
        const handle = { finish() {} };
        open({ title, body, busy: true, handle });
        return handle;
      },
      /** alt (optional): a third, quieter choice under the buttons; picking it answers ALT_PICKED. big (optional): a code in large letters (a match code). */
      confirm: ({ title, body, ok, cancel, alt, big }) =>
        open({
          title,
          body,
          alt,
          big,
          buttons: [
            { label: cancel || 'CANCEL', ok: false },
            { label: ok || 'OK', ok: true },
          ],
        }).then(r => (r.alt ? ALT_PICKED : r.ok)),
      prompt: ({ title, body, placeholder, ok, cancel, text, value, max, email, digits, secret, alt }) =>
        open({
          title,
          body,
          alt,
          input: placeholder || 'CODE',
          text,
          value,
          max,
          email,
          digits,
          secret,
          buttons: [
            { label: cancel || 'CANCEL', ok: false },
            { label: ok || 'OK', ok: true },
          ],
        }).then(r => (r.alt ? ALT_PICKED : r.ok ? r.value : null)),
      share: ({ title, body, image, ok, cancel }) =>
        open({
          title,
          body,
          image,
          buttons: [
            { label: cancel || 'CLOSE', ok: false },
            { label: ok || 'SHARE', ok: true },
          ],
        }).then(r => r.ok),
      /** A card gift (src/cardGifts.js): the card's picture, its name and the message; true on COLLECT. `alt` is the picture's
       *  description here (it goes in as imageAlt, because open()'s own `alt` is the quieter third choice under the buttons). */
      gift: ({ title, lead, imageUrl, alt, name, body, ok, cancel }) =>
        open({
          title,
          lead,
          imageUrl,
          imageAlt: alt,
          name,
          body,
          gift: true,
          buttons: [
            { label: cancel || 'LATER', ok: false },
            { label: ok || 'COLLECT', ok: true },
          ],
        }).then(r => r.ok),
      /** Card swaps (src/cardSwaps.js): both cards side by side (give and get: { name, imageUrl, copy }); true on SWAP. */
      swap: ({ title, body, give, get, ok, cancel }) =>
        open({
          title,
          body,
          pair: { give, get },
          buttons: [
            { label: cancel || 'NOT NOW', ok: false },
            { label: ok || 'SWAP', ok: true },
          ],
        }).then(r => r.ok),
      /** Offline card swaps: a QR code (svg markup from vendor/cabin-link/qr.js) with OK and CANCEL, and COPY CODE under them; true on OK.
       *  handle (optional): { close() } is set so the caller can take it down (the Wi-Fi link brought the next step), answering false. */
      qr: ({ title, body, svg, copyText, ok, cancel, handle }) =>
        open({
          title,
          body,
          qrSvg: svg,
          copyText,
          handle,
          buttons: [
            { label: cancel || 'CANCEL', ok: false },
            { label: ok || 'OK', ok: true },
          ],
        }).then(r => r.ok),
      /** Card swaps: the camera reads a QR code (vendor/cabin-link/scan.js), or a code is pasted: -> the code's text, or null on CANCEL. */
      scan: ({ title, body, ok, cancel }) =>
        open({
          title,
          body,
          scanner: true,
          buttons: [
            { label: cancel || 'CANCEL', ok: false },
            { label: ok || 'USE CODE', ok: true },
          ],
        }).then(r => (r.ok && r.value.trim() ? r.value.trim() : null)),
      /** A window that waits on someone else (a swap code, the other player's yes): -> { closed: Promise<true if the player pressed cancel>, close() }. */
      waiting: ({ title, body, big, cancel }) => {
        const handle = { close() {} },
          byCaller = { v: false };
        const closed = open({ title, body, big, handle, buttons: [{ label: cancel || 'CANCEL', ok: false }] }).then(() => !byCaller.v);
        return {
          closed,
          close: () => {
            byCaller.v = true;
            handle.close();
          },
        };
      },
      /** Nearby card swaps: a list of phones found, kept up to date: -> { chosen: Promise<id | null on CANCEL>, update(items), close() }.
       *  items: [{ id, label }]; `empty` is the line shown while the list is empty. */
      pick: ({ title, body, empty, items, cancel, maxHeight, liveText }) => {
        // maxHeight, liveText: a list of choices (src/dataChoices.js) rather than phones
        const handle = { close() {}, update() {} };
        const chosen = open({
          title,
          body,
          empty,
          items: items || [],
          list: true,
          handle,
          maxHeight,
          liveText,
          buttons: [{ label: cancel || 'CANCEL', ok: false }],
        }).then(r => (r.ok ? r.value : null));
        return { chosen, update: list => handle.update(list), close: () => handle.close() };
      },
      show: ({ title, body, big, ok, copy }) =>
        open({
          title,
          body,
          big,
          copy,
          buttons: copy
            ? [
                { label: 'COPY', copy: true },
                { label: ok || 'OK', ok: true },
              ]
            : [{ label: ok || 'OK', ok: true }],
        }).then(() => true),
    };
  }

  // ---- the host -----------------------------------------------------------------------------------------------------------------------------------

  function create(opts) {
    opts = opts || {};
    const cfg = GB.CONFIG.engine || {};
    const base = String(opts.url || cfg.url || '').replace(/\/+$/, '');
    const accountsUrl = String(opts.accountsUrl || cfg.accountsUrl || '').replace(/\/+$/, '');
    const client = cleanClient(opts.client);
    const doFetch = opts.fetch || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    const now = opts.now || (() => Date.now());
    const chained = typeof opts.onAction === 'function' ? opts.onAction : null;
    let tokensFn = () => null;   // set by attach(): the game's current menu colours
    const ui = opts.ui || domUi(() => tokensFn()) || { confirm: async () => false, prompt: async () => null, show: async () => true };
    const setTimer = opts.setTimeout || (typeof setTimeout === 'function' ? setTimeout.bind(globalThis) : () => 0);
    const backing = opts.storage || (() => { try { return globalThis.localStorage || null; } catch (e) { return null; } })();

    // lastProfile, lastOpen, lastCatalog, boards: the account as last synced (its numbers, what is open, the prices, the leaderboards seen), shown while offline;
    // choice: a card back or look picked but not saved on the account yet
    // saveOffered: the one-time "Save your progress" offer was shown on this phone
    const fresh = () => ({
      playerKey: null,
      refreshToken: null,
      tickets: [],
      issued: {},
      outbox: [],
      lastProfile: null,
      lastOpen: null,
      lastCatalog: null,
      boards: {},
      choice: null,
      saveOffered: false,
      overCapDay: null,
    });
    let state = fresh();
    try { const raw = backing && backing.getItem(KEY); if (raw) state = Object.assign(state, JSON.parse(raw)); } catch (e) { /* unreadable: start clean */ }
    const save = () => { try { if (backing) backing.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked: the account still works this visit */ } };

    let access = null;           // the short-lived access token: memory only
    let game = null;
    let me = null;               // the engine's last "me"
    let refreshing = null;
    let flushing = false;
    let stopped = false;
    let catalogCache = state.lastCatalog ? { at: 0, data: null, read: state.lastCatalog } : null;   // { at, data, read }: the engine's catalog, read once a minute at most (the last read until then)
    let heldTold = false;        // the "points arrive after the next update" note is shown once a visit
    let practiceTold = false;    // the "rounds are practice until you're online" note is shown once a visit
    let capNote = '';            // set when the engine has no counted rounds to give today, or today's rounds add cards but no points
    // Past the day's points cap (60 rounds) the engine still gives tickets: those rounds are checked and add their cards, with no points.
    const CAP_NOTES = {
      cardsOnly: 'Today\u2019s points limit is reached. Rounds today still add the cards you catch to your account.',
      none: 'No more rounds count today. You can still play: cards and points count again tomorrow. Cards caught until then stay on this phone.',
    };
    const utcDay = () => new Date(now()).toISOString().slice(0, 10);   // the engine's day is the UTC day
    let shown = null;            // the profile the game shows (fresh from the engine, or the last synced one)
    let offline = false;         // true while the shown profile is the last synced one (no answer from the engine)
    const signedIn = () => !!(me && me.profile && me.profile.id);

    /** Give the game the profile with what this phone knows now: offline (last synced) and how many counted rounds wait to be confirmed. */
    /**
     * The account's numbers are on their way (a sign-in, the start of a visit): the game's CARDS button spins instead of showing a count that may
     * still be 0/8 (game.setSyncing). Ends when they arrive (apply) or the try ends; never longer than SYNC_MAX_MS.
     */
    const SYNC_MAX_MS = 15000;
    let syncTimer = null;
    function setSyncing(on) {
      if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
      if (on) syncTimer = setTimeout(() => setSyncing(false), SYNC_MAX_MS);
      if (game && typeof game.setSyncing === 'function') game.setSyncing(!!on);
    }

    /** True when the phone itself says it has no signal (the engine may also just be out of reach: `offline` then says so). */
    const noSignal = () => typeof navigator !== 'undefined' && navigator.onLine === false;
    const hasKey = () => !!(state.playerKey || state.refreshToken);

    /** The points the rounds in the outbox earned on the phone (the engine replays each one and confirms the real number; the daily cap may lower it). */
    const pendingPoints = () => state.outbox.reduce((n, o) => { const p = o.event && o.event.data ? +o.event.data.points : 0; return n + (p > 0 ? p : 0); }, 0);

    function pushProfile() {
      if (game && shown) game.setProfile(Object.assign({}, shown, { offline, pending: state.outbox.length, pendingPoints: pendingPoints() }));
    }

    /** Run fn once the player is on the home screen (now, or after the round and its results): no dialog ever covers a round. */
    const whenHome = fn => (game && typeof game.whenHome === 'function' ? game.whenHome(fn) : fn());

    // ---- talking to the engine ----

    async function request(method, path, body, o) {
      o = o || {};
      if (!doFetch || !base) throw new EngineError(0, 'network', 'No connection');
      const headers = { 'Content-Type': 'application/json', 'X-App': 'blinko', 'X-Client': client };
      // The family version (src/familyMode.js) says so, and the points engine then leaves wallets, NFT cards and crypto items out
      // on its side too (points-engine src/editions.js); GB.Family.strip() in apply() stays as a second layer. Engine calls only.
      if (familyOn()) headers['X-Edition'] = 'family';
      if (o.auth !== false && access) headers.Authorization = 'Bearer ' + access;
      let res;
      try { res = await doFetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
      catch (e) { throw new EngineError(0, 'network', 'No connection'); }
      let json = null;
      try { json = await res.json(); } catch (e) { /* no body */ }
      if (res.ok) return json || {};
      const err = (json && json.error) || {};
      const fail = new EngineError(res.status, err.code, err.message, json);
      if (res.status === 410 && fail.code === 'account_deleted') { accountGone(); throw fail; }   // deleted (on another phone, or by request): this phone lets go too
      if (res.status === 401 && fail.code === 'not_signed_in' && o.auth !== false && !o.retried && state.refreshToken) {
        try { await refresh(); } catch (e) { throw fail; }
        return request(method, path, body, Object.assign({}, o, { retried: true }));
      }
      throw fail;
    }

    function takeSession(ans) {
      if (!ans.me) setSyncing(true);   // signed in: the account's numbers follow (apply ends the spinning)
      if (ans.accessToken) access = ans.accessToken;
      if (ans.refreshToken) state.refreshToken = ans.refreshToken;
      if (ans.playerKey) state.playerKey = ans.playerKey;
      save();
      if (ans.me) apply(ans.me);
      return ans;
    }

    /**
     * One refresh at a time (sign-in fixes, Dec 28: a family's phones on one Wi-Fi ran out of the engine's sign-ins for that address). Every
     * caller waits for the one on its way. The refresh token rotates with each use, so a 401 here first checks whether another tab of the game
     * has just used it and saved the new one, and tries once more with that one before giving up.
     */
    function refresh() {
      if (!state.refreshToken) return Promise.reject(new EngineError(401, 'bad_refresh_token', 'No refresh token'));
      if (!refreshing) {
        const send = token => request('POST', '/v1/auth/refresh', { refreshToken: token }, { auth: false });
        const sent = state.refreshToken;
        refreshing = send(sent).catch(e => {
          const kept = storedRefreshToken();
          if (e.status === 401 && kept && kept !== sent) { state.refreshToken = kept; return send(kept); }
          throw e;
        }).then(takeSession).finally(() => { refreshing = null; });
      }
      return refreshing;
    }
    /** The refresh token this phone's storage holds now (another tab of the game may have saved a newer one). */
    function storedRefreshToken() {
      try { const raw = backing && backing.getItem(KEY); const v = raw ? JSON.parse(raw) : null; return (v && v.refreshToken) || null; } catch (e) { return null; }
    }

    const keyLogin = () => request('POST', '/v1/auth/player-key', { playerKey: state.playerKey }, { auth: false }).then(takeSession);

    /**
     * This phone's game data goes too (Tokin, Dec 24): points, cards, unlocks, records, the rounds waiting to be sent (the engine can't tell those
     * from new ones after a delete) and the keys; settings stay. Then the game starts again clean (opts.reload, else the page reloads).
     */
    const reload =
      opts.reload ||
      (() => {
        try {
          if (globalThis.location && globalThis.location.reload) globalThis.location.reload();
        } catch (e) {
          /* the clean start comes with the next visit */
        }
      });
    function wipePhone() {
      forget();
      if (GB.Storage && GB.Storage.clearDevice) GB.Storage.clearDevice(opts.deviceStorage);
    }

    /** The engine says this account was deleted (410 account_deleted): wipe this phone and start clean, once. */
    let gone = false;
    function accountGone() { if (gone) return; gone = true; wipePhone(); reload(); }

    /** Forget this phone's account (a deleted account, or a key the engine no longer knows): back to a guest. */
    function forget() {
      state = fresh();
      access = null; me = null; shown = null; offline = false; save();
      if (game) { game.setProfile(null); game.setUnlocked([]); game.setThemes({ unlocked: [], selected: 'classic/original', prices: {} }); }
    }

    // ---- what the engine says goes into the game ----

    // me.apps is a list of objects, one per app the player signed in with: { app: 'blinko' }, { app: 'trip-sheet' } (team 2's engine note).
    // Any other app counts (Trip Sheet today, more later): the link note stops once the player has joined one.
    const linkedToAnotherApp = m => Array.isArray(m.apps) && m.apps.some(a => a && a.app && a.app !== 'blinko');

    // ---- linked apps: each app on the account once (a phone and a computer are two ways into one app), by the engine's own names ----

    let appNames = null, appNamesAsked = false;   // GET /v1/apps once: { blinko: "Giddy's Blinko", 'trip-sheet': 'Trip Sheet' }
    function linkedNames(m) {
      const ids = [];
      (Array.isArray(m.apps) ? m.apps : []).forEach(a => { const id = a && typeof a.app === 'string' ? a.app : null; if (id && !ids.includes(id)) ids.push(id); });
      if (ids.length && !appNames) loadAppNames();
      return ids.map(id => (appNames && appNames[id]) || id);   // the id until the names arrive
    }
    function loadAppNames() {
      if (appNamesAsked) return;
      appNamesAsked = true;
      request('GET', '/v1/apps', undefined, { auth: false }).then(r => {
        const out = {};
        (r && Array.isArray(r.apps) ? r.apps : []).forEach(a => { if (a && typeof a.id === 'string' && typeof a.name === 'string') out[a.id] = a.name; });
        appNames = out;
        if (me) apply(me);   // repaint the line with the names
      }).catch(() => { appNamesAsked = false; });   // try again next time
    }
    const uniq = list => list.filter((x, i) => list.indexOf(x) === i);
    const ownedKind = (m, kind) => (m.owned && Array.isArray(m.owned[kind]) ? m.owned[kind] : []).map(String);

    /** The catalog's own names for things, in the game's: an old id becomes its new one ('trip-sheet/gold' is 'trip-sheet/original'). */
    const resolveId = id => { const a = catalogCache && catalogCache.read ? catalogCache.read.aliases : {}; return Object.prototype.hasOwnProperty.call(a, id) ? a[id] : id; };

    /** What is open: the engine's lists (me.unlockedThemes, me.unlocked, me.owned) plus anything the catalog marks owned or free. */
    function openLists(m) {
      const cat = catalogCache && catalogCache.read ? catalogCache.read.items : {};
      const fromCat = kind => Object.keys(cat).filter(id => cat[id].kind === kind && (cat[id].owned || cat[id].price === 0));
      return {
        themes: uniq([].concat(Array.isArray(m.unlockedThemes) ? m.unlockedThemes : [], ownedKind(m, 'card-back'), fromCat('card-back'),
          Array.isArray(m.menuThemes) ? m.menuThemes : [], ownedKind(m, 'menu'), fromCat('menu')).map(resolveId)),   // card backs and app looks (Trip Sheet's look comes with a linked Trip Sheet)
        characters: uniq([].concat(Array.isArray(m.unlocked) ? m.unlocked : [], ownedKind(m, 'character'), fromCat('character'))),
      };
    }
    /** Points to spend on each locked character, from the catalog: the home screen prints it above LOCKED. */
    function characterPrices() {
      const cat = catalogCache && catalogCache.read ? catalogCache.read.items : {}, out = {};
      Object.keys(cat).forEach(id => { if (cat[id].kind === 'character' && !cat[id].owned && cat[id].price > 0) out[id] = cat[id].price; });
      return out;
    }
    /** Points to spend on each locked card back, from the catalog: the game shows them under the padlock. */
    function priceList() {
      const cat = catalogCache && catalogCache.read ? catalogCache.read.items : {}, out = {};
      Object.keys(cat).forEach(id => { if ((cat[id].kind === 'card-back' || cat[id].kind === 'menu') && !cat[id].owned && cat[id].price > 0) out[id] = cat[id].price; });
      return out;
    }

    const familyOn = () => !!(GB.Family && GB.Family.on());   // the family version (src/familyMode.js)
    // A parent's switches in the family version (src/parentControls.js): true everywhere else, and when the file isn't loaded
    const parentAllows = feature => !GB.Parent || GB.Parent.allows(feature);
    if (GB.Parent && familyOn()) {
      GB.Parent.use({
        storage: backing,
        ui,
        alt: ALT_PICKED,
        // a parent turned a switch: leaderboards off also takes this player off them on the engine; then every screen draws again
        onChange: (feature, on) => {
          if (feature === 'leaderboards' && !on && me && me.profile && me.profile.onLeaderboards === true) saveBoardChoice({ onLeaderboards: false }, 'Not changed');
          else if (me) apply(me);
        },
      });
    }
    function apply(m) {
      if (!m || !m.profile) return;
      if (GB.Family) m = GB.Family.strip(m);   // the family version (src/familyMode.js): no wallet or NFT parts, ever
      if (state.choice) Object.assign(m, state.choice);   // a pick the engine has not saved yet still wins
      me = m;
      const p = m.profile, g = m.games && m.games.blinko;
      // guest (the engine's Guest change, Dec 24): nobody has named this player or signed it in yet, so it shows as Guest, never its made-up name
      const guest = p.guest === true;
      // unnamed: nobody picked this account's name, even if it is signed in or linked (the engine's nameChosen, Dec 24): its made-up
      // "Player1234" is never shown, and the drawer offers PICK A PLAYER NAME
      const unnamed = isUnnamed(p);
      const profile = {
        id: p.id,
        name: guest ? 'Guest' : unnamed ? 'No name yet' : p.name,
        guest,
        unnamed,
        avatarUrl: p.avatarUrl,
        level: p.level,
        points: p.points,
        canLink: true,
        canDelete: true,
        canShare: true,
        onLeaderboards: p.onLeaderboards === true,
      };
      profile.canDeleteSome = !!GB.DataChoices;   // DELETE SOME DATA in the Account drawer (src/dataChoices.js)
      profile.canSave = !!accountsUrl && !hasAccountSignIn(m);   // SAVE YOUR PROGRESS in the Account drawer: no email on this account yet
      profile.emailSignedIn = !!accountsUrl && hasAccountSignIn(m);   // the email is already on this account: the drawer shows SIGNED IN, greyed out
      if (capNote) profile.note = capNote;
      if (g) {
        profile.stats = { rounds: g.rounds, wins: g.wins, losses: g.losses, bestTime: g.bestTime, bestScore: g.bestScore };
        profile.cards = g.cards && typeof g.cards === 'object' ? g.cards : {};
      }
      // Cards a linked wallet holds (web only, Dec 25): owned while the wallet holds them, so they show in the collection as one copy.
      if (Array.isArray(m.walletCards) && m.walletCards.length) {
        profile.cards = Object.assign({}, profile.cards || {});
        m.walletCards.forEach(id => { profile.cards[id] = Math.max(+profile.cards[id] || 0, 1); });
      }
      profile.canWallet = Array.isArray(m.wallets) && !!GB.WalletLink;   // LINK A WALLET in the Account drawer: shown where the engine's NFT card switch is on for this platform (it sends wallets only there)
      profile.wallets = Array.isArray(m.wallets) ? m.wallets.map(w => w.address) : [];
      profile.canAwardWallet = 'awardWallet' in m;   // only accounts on the engine's award list get this (Madden and Tiffany for now)
      profile.awardWallet = m.awardWallet || null;
      profile.awardCards = Array.isArray(m.awardCards) ? m.awardCards : [];   // test copies a tester holds: their number shows on the peel panel; hold the tile to send one back
      // A wallet card's count is what is held now, in two kinds (Madden, Dec 25: "categorize them now as 1.0 and Testnet ... So if I have 2,
      // 2 show"): 1.0 is the real one a linked wallet holds on the main network (the engine's realCards), Testnet the test copies it lists.
      // A copy sent back drops out at once, whatever the engine's catch record or this phone remembers. An engine without realCards: the
      // card counts as the real one only when no test copy explains it.
      profile.walletSplit = {};
      ((GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.walletKinds) || []).forEach(k => {
        const test = profile.awardCards.filter(a => a && a.card === k.id).length;
        const real = Array.isArray(m.realCards) ? (m.realCards.includes(k.id) ? 1 : 0) : (!test && Array.isArray(m.walletCards) && m.walletCards.includes(k.id) ? 1 : 0);
        profile.walletSplit[k.id] = { real, test };
        if (real + test) profile.cards = Object.assign({}, profile.cards || {}, { [k.id]: real + test });
        else if (profile.cards && k.id in profile.cards) { profile.cards = Object.assign({}, profile.cards); delete profile.cards[k.id]; }
      });
      profile.playerId = p.id;
      profile.nudge = typeof p.points === 'number' && p.points >= (cfg.nudgePoints || 1000) && !linkedToAnotherApp(m);
      profile.linkedApps = linkedNames(m);   // "Linked: Giddy's Blinko · Trip Sheet" under LINK AN APP
      profile.canShareRank = parentAllows('leaderboards');   // SHARE MY RANK (shareRank below); a parent may turn leaderboards off
      profile.parentOff = GB.Parent && familyOn() ? GB.Parent.FEATURES.filter(f => !parentAllows(f.id)).map(f => f.id) : [];   // what a parent turned off
      profile.canSignOut = true;             // Sign out on this phone (signOut below; Madden, Jan 2)
      profile.syncedAt = now();
      shown = profile; offline = false;
      setSyncing(false);   // the account's numbers are here
      const open = openLists(m);
      state.lastProfile = profile;   // kept on the phone with what is open, so the account's numbers still show offline ("Last synced")
      state.lastOpen = { characters: open.characters, characterPrices: characterPrices(), themes: open.themes, prices: priceList(),
        selected: typeof m.cardBackTheme === 'string' ? resolveId(m.cardBackTheme) : undefined, menuTheme: GB.ThemeIds.lookOf(m.menuTheme) || undefined };   // the app look: blinko/legacy = Blinko's, trip-sheet/liquidity = Trip Sheet's
      save();
      if (game) { pushProfile(); paintOpen(state.lastOpen); }
      maybeOfferSave(m, profile);
      if (gifts && game) gifts.take(m);   // only in the game itself (the tests' host with no game shows none)
    }

    // ---- card gifts (src/cardGifts.js): a gift the engine says is waiting opens over the home screen, once per start ----
    // hold: the game sleeps while the full-screen reveal covers it, so the phone draws one thing at a time (Dec 29, Android breakup)
    const holdGame = { pause: () => { if (game && game.pause) game.pause(); }, resume: () => { if (game && game.resume) game.resume(); } };
    const gifts = GB.CardGifts ? GB.CardGifts.create({ request, ui, whenHome, apply: m => apply(m), hold: holdGame }) : null;
    // DELETE SOME DATA in the Account drawer (src/dataChoices.js, Dec 30): one part at a time, the account stays
    const dataChoices = GB.DataChoices
      ? GB.DataChoices.create({
          request,
          ui,
          apply: m => apply(m),
          profile: () => shown,
          emailProof,
          chatReset: () => {
            if (GB.ChatScreen && GB.ChatScreen.clearAll) GB.ChatScreen.clearAll();
          },
        })
      : null;
    // Card swaps (src/cardSwaps.js, Dec 29): SWAP under a card in the viewer; only with the card-swaps feature on (GB.GameFeatures).
    // Step 2 (offline, src/offlineSwaps.js): this phone's key (src/swapKeys.js), registered while online; QR codes between the phones with no
    // signal; the agreements wait on the phone and go to the engine when signal comes back (swapsWarm below runs on sign-in and on coming online).
    const swapKeys = GB.SwapKeys && GB.OfflineSwaps && ui.qr ? GB.SwapKeys.create({ request }) : null;
    const whoIsThis = () => { const p = (me && me.profile) || state.lastProfile; return p && p.id ? { id: p.id, name: p.name } : null; };
    let swaps = null;
    const offlineSwaps = swapKeys
      ? GB.OfflineSwaps.create({
          request,
          ui,
          keys: swapKeys,
          me: whoIsThis,
          copies: () => (swaps ? swaps.cachedCopies() : []),
          refreshMe: () => refreshMe(),
          whenHome,
          altPicked: ALT_PICKED,
        })
      : null;
    swaps = GB.CardSwaps && ui.swap ? GB.CardSwaps.create({ request, ui, refreshMe: () => refreshMe(), features: GB.GameFeatures, altPicked: ALT_PICKED, offline: offlineSwaps }) : null;
    /** With card swaps on and signed in: register this phone's key, keep the copies for offline swaps, send saved offline swaps. Quiet on any failure. */
    function swapsWarm() {
      if (!swaps || !offlineSwaps || !signedIn() || !swaps.available()) return;
      const who = whoIsThis();
      Promise.resolve().then(() => swapKeys.ready(who && who.id)).then(() => swaps.readCopies()).then(() => offlineSwaps.sync()).catch(() => {});
    }
    if (GB.GameFeatures && GB.GameFeatures.onChange) GB.GameFeatures.onChange(swapsWarm);   // the switch can arrive after the sign-in

    // ---- save your progress (email sign-in, optional): offered once, when there is something to keep ----

    /** The account already has an email (or another account sign-in) on it: the engine lists it as an `account` identity. */
    const hasAccountSignIn = m => Array.isArray(m.apps) && m.apps.some(a => a && a.provider === 'account');
    const hasProgress = (m, profile) => (profile.points || 0) > 0 || (m.lifetimePoints || 0) > 0 || Object.keys(profile.cards || {}).length > 0;
    const SAVE_WORDS = {
      title: 'Save your progress',
      body: 'Add your email so your points and cards stay safe if this phone is lost or changed. It is optional, and you can keep playing without it. Kids: ask a parent to use their email.',
      ok: 'SAVE', cancel: 'NOT NOW',
    };
    function maybeOfferSave(m, profile) {
      if (!profile.canSave || cfg.saveOffer === false || state.saveOffered || !hasProgress(m, profile) || !game) return;
      state.saveOffered = true; save();   // once on this phone: "Not now" leaves it in the Account drawer
      whenHome(async () => { const r = await ui.confirm(Object.assign({ alt: TRIP_SHEET_ALT }, SAVE_WORDS)); if (r === ALT_PICKED) useTripSheet(); else if (r) emailSignIn(); });
    }

    /** What is open and what the locked things cost: from the engine now, or as last synced while offline (so owned characters never show a padlock offline). */
    function paintOpen(o) {
      if (!game || !o) return;
      game.setUnlocked(o.characters || []);
      if (typeof game.setCharacterPrices === 'function') game.setCharacterPrices(o.characterPrices || {});
      game.setThemes({ unlocked: o.themes || [], selected: o.selected, menuTheme: o.menuTheme, prices: o.prices || {} });
    }

    async function refreshMe() { const m = await request('GET', '/v1/me'); apply(m.me || m); return me; }

    // ---- signing in ----

    /** Start of every visit (and when the phone is back online): sign in with what this phone kept. Never throws. */
    let limitedUntil = 0;   // the engine said too many sign-ins from this address: the automatic tries rest until then
    async function restore() {
      if (signedIn() && access) return true;
      if (now() < limitedUntil) return false;
      if (state.refreshToken || state.playerKey) setSyncing(true);   // an account to fetch: the CARDS button spins until its numbers arrive
      const ok = await restoreNow();
      if (!ok) setSyncing(false);
      return ok;
    }

    async function restoreNow() {
      try {
        if (state.refreshToken) {
          try { await refresh(); }
          catch (e) { if (e.status === 401 && state.playerKey) await keyLogin(); else throw e; }
        } else if (state.playerKey) await keyLogin();
        else return false;
      } catch (e) {
        if (e.status === 429) limitedUntil = now() + Math.max(60, e.retryAfter || 300) * 1000;   // too many sign-ins here: no more tries for a while
        if (e.code === 'bad_player_key') forget();   // the engine does not know this key any more: play as a guest
        // (a deleted account, 410 account_deleted, has already wiped this phone in request())
        return false;                                 // no connection or the engine is down: try again later; the saved key stays
      }
      if (!me) { try { await refreshMe(); } catch (e) { /* the sign-in answer had no "me": the next call fills it */ } }
      afterSignIn();
      return true;
    }

    function afterSignIn() { loadCatalog().then(() => { if (me) apply(me); askNameOnce(); swapsWarm(); }); fetchTickets(); flush(); }

    /** An engine profile nobody has named: a guest, or a signed-in or linked account still on its made-up name (engine nameChosen false). */
    function isUnnamed(p) { return !!p && (p.guest === true || p.nameChosen === false); }

    /** NICKNAME FIRST (Madden, Dec 24): the first time this phone has an account with no picked name, it asks for a nickname once
     *  (PICK A PLAYER NAME in the drawer stays for later). The leaderboards are a separate question after it, off until the player says yes. */
    function askNameOnce() {
      if (opts.nicknameFirst === false || !me || !isUnnamed(me.profile) || state.nameAsked) return;   // nicknameFirst false: tests of other flows
      state.nameAsked = true; save();
      whenHome(() => pickName());   // the family version: Giddy picks it (pickName)
    }

    /** The catalog (prices and what is owned), read at most once a minute; a failed read keeps the last good one. */
    async function loadCatalog(force) {
      if (!force && catalogCache && now() - catalogCache.at < 60000) return catalogCache;
      try { const data = await request('GET', '/v1/catalog'); catalogCache = { at: now(), data, read: readCatalog(data) }; state.lastCatalog = catalogCache.read; save(); }
      catch (e) { /* no connection: the game keeps what it has */ }
      return catalogCache;
    }

    async function startAccount() {
      try { takeSession(await request('POST', '/v1/players', {}, { auth: false })); afterSignIn(); }
      catch (e) { await ui.show({ title: 'Could not start', body: signInTrouble(e, 'The points server did not answer. Try again in a moment.') }); }
    }

    async function enterCode() {
      const typed = await ui.prompt({
        title: 'Sign in with Trip Sheet',
        body: 'In Trip Sheet, open Giddy\u2019s points and tap Show a sign-in code under Linked apps. Type that 6-character code here.',
        placeholder: 'ABC-123',
        ok: 'SIGN IN',
      });
      if (typed === null || typed === ALT_PICKED) return;
      const code = cleanCode(typed);
      if (code.length !== LINK_CODE_LEN) { await ui.show({ title: 'Check the code', body: 'The code has 6 letters and numbers.' }); return; }
      try { takeSession(await request('POST', '/v1/link/redeem', { code })); afterSignIn(); await ui.show({ title: 'Signed in', body: 'Your Trip Sheet points are here now.' }); }
      catch (e) {
        await ui.show(e.code === 'code_signs_in_only'
          ? { title: 'Blinko has its own points', body: 'A sign-in code only works on a Blinko with no points yet. To join the two, tap LINK AN APP here, then SHOW A CODE FOR TRIP SHEET.' }
          : { title: 'Code not accepted', body: signInTrouble(e, 'Codes last 10 minutes and work once. Make a new one in Trip Sheet.') });
      }
    }

    /** "Have Trip Sheet? Use it instead": a Blinko with no points yet signs in with Trip Sheet's sign-in code; one with points shows a
     *  code for Trip Sheet (Giddy's points, Enter a code from Giddy's Blinko), so its points join Trip Sheet's account after a confirm there. */
    async function useTripSheet() {
      let a = {};
      try { a = links ? await links.account() : {}; } catch (e) { /* offline: the code box below says so if it fails */ }
      if (a.progress && links) return links.joinCode('trip-sheet');
      return enterCode();
    }

    // ---- sign in with an email account (the account service), joined to the points engine ----

    async function accountCall(method, path, body, token) {
      if (!doFetch || !accountsUrl) throw new EngineError(0, 'network', 'No connection');
      const headers = { 'Content-Type': 'application/json', 'X-App': 'blinko', 'X-Client': client };
      if (token) headers.Authorization = 'Bearer ' + token;
      let res;
      try { res = await doFetch(accountsUrl + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
      catch (e) { throw new EngineError(0, 'network', 'No connection'); }
      let json = null;
      try { json = await res.json(); } catch (e) { /* no body */ }
      if (res.ok) return json || {};
      const err = (json && json.error) || {};
      throw new EngineError(res.status, err.code, err.message, json);
    }

    const NO_CONNECTION = 'No connection. Try again when you are online.';
    // The engine refuses sign-ins after too many from one address (a home Wi-Fi shared by a family): that says so, not "no connection".
    const TOO_MANY_SIGN_INS = 'Too many sign-ins from this network. Try again in a few minutes.';
    const signInTrouble = (e, other) => (e.status === 0 ? NO_CONNECTION : e.status === 429 || e.code === 'rate_limited' ? TOO_MANY_SIGN_INS : other);

    /**
     * Sends a 6-digit code to email and reads it back (three tries): the account service's session for that email, or null after
     * saying why. Used by emailSignIn() and by emailProof() (DELETE SOME DATA > MY EMAIL SIGN-IN). The caller signs it out.
     */
    async function emailCode(email, ok, failTitle) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { await ui.show({ title: 'Check the email', body: 'That does not look like an email address.' }); return null; }
      try { await accountCall('POST', '/v1/auth/email/start', { email }); }
      catch (e) { await ui.show({ title: 'Could not send the code', body: signInTrouble(e, e.message || 'Try again in a moment.') }); return null; }
      for (let tries = 0; tries < 3; tries++) {
        const c = await ui.prompt({ title: 'Check your email', body: `Type the 6-digit code we sent to ${email}.`, placeholder: '123456', ok, digits: true });
        if (c === null) return null;
        try { return await accountCall('POST', '/v1/auth/email/verify', { email, code: String(c).replace(/\D/g, '') }); }
        catch (e) {
          if (e.code === 'wrong_code' || e.code === 'bad_code') { await ui.show({ title: 'Code not accepted', body: e.message || 'Check the email and try again.' }); continue; }
          await ui.show({ title: failTitle, body: signInTrouble(e, e.message || 'Try again in a moment.') }); return null;
        }
      }
      return null;
    }

    /**
     * Proves the email on this account before its sign-in is removed (Jan 1 2027, Madden: "Sure apply the 3 fixes"). Asks for the
     * address and a fresh code, then answers { token, forget, done } or null:
     *   token     a 60-second token for the points engine, which checks it is this player's own email (src/dataChoices.js sends it)
     *   forget()  the account service removes this app's email sign-in: the whole account there unless another app, such as Trip
     *             Sheet, keeps data for it -> { deleted } or { deleted: false, keptFor: ['trip-sheet'] }
     *   done()    signs the account service's session out when it is still there
     */
    async function emailProof() {
      if (!accountsUrl) return null;
      const typed = await ui.prompt({
        title: 'Confirm your email',
        body: 'Type the email on this account. We send you a code to make sure it\u2019s yours.',
        placeholder: 'you@example.com',
        ok: 'SEND CODE',
        email: true,
      });
      if (typed === null || typed === undefined) return null;
      const acct = await emailCode(String(typed).trim(), 'CONFIRM', 'Not confirmed');
      if (!acct) return null;
      let token;
      try {
        token = (await accountCall('POST', '/v1/engine/token', {}, acct.accessToken)).token;
      } catch (e) {
        accountCall('POST', '/v1/auth/signout', {}, acct.accessToken).catch(() => {});
        await ui.show({ title: 'Not confirmed', body: signInTrouble(e, 'Try again in a moment.') });
        return null;
      }
      let left = false;
      return {
        token,
        forget: async () => { const r = await accountCall('DELETE', '/v1/me/app', undefined, acct.accessToken); left = true; return r || {}; },
        done: () => { if (!left) accountCall('POST', '/v1/auth/signout', {}, acct.accessToken).catch(() => {}); },
      };
    }

    async function emailSignIn() {
      // the family version: an adult step first, and the parent signs in with their own email (Google Play Families; src/parentControls.js)
      if (GB.Parent && GB.Parent.on() && !(await GB.Parent.check(GB.Parent.WORDS.emailLine))) return;
      const typed = await ui.prompt({
        title: 'Sign in with email',
        body: 'Type your email address. We send you a 6-digit code. Kids: ask a parent to use their email.',
        placeholder: 'you@example.com',
        ok: 'SEND CODE',
        email: true,
        alt: TRIP_SHEET_ALT,
      });
      if (typed === ALT_PICKED) { await useTripSheet(); return; }
      if (typed === null) return;
      const email = String(typed).trim();
      const acct = await emailCode(email, 'SIGN IN', 'Not signed in');
      if (!acct) return;
      try {
        if (!access && (state.refreshToken || state.playerKey)) await restore();   // a guest with points on this phone: they join the account
        const t = await accountCall('POST', '/v1/engine/token', {}, acct.accessToken);
        const ans = await request('POST', '/v1/auth/account', { token: t.token });
        state.playerKey = ans.playerKey || null;   // the email is the way back in now, not this phone's key
        takeSession(ans);
      } catch (e) {
        await ui.show(e.code === 'account_has_player'
          ? { title: 'This email already has points', body: 'Your email account has its own points. Sign in with it on a new phone, or use Link an app to join the two.' }
          : { title: 'Not signed in', body: signInTrouble(e, 'The points server did not answer. Try again in a moment.') });
        return;
      } finally {
        accountCall('POST', '/v1/auth/signout', {}, acct.accessToken).catch(() => {});   // only the engine's session stays on this phone
      }
      if (!me) { try { await refreshMe(); } catch (e) { /* filled by the next call */ } }
      afterSignIn();
      await ui.show({ title: 'Signed in', body: 'Your points now follow your email. Sign in with it in any of our apps.' });
    }

    async function showLinkCode() {
      try {
        const r = await request('POST', '/v1/link/code', {});
        await ui.show({
          title: 'Link an app',
          body: 'Type this code in the other app within 10 minutes.',
          big: prettyCode(r.code),
          copy: r.code,
        });
      } catch (e) {
        await ui.show({
          title: 'Could not make a code',
          body: e.status === 0 ? 'No connection. Try again when you are online.' : 'Try again in a moment.',
        });
      }
    }

    async function deleteAccount() {
      if (!(await readyForAccount('Deleting your account'))) return;
      const yes = await ui.confirm({
        title: 'Delete your account?',
        body: 'This removes your points, unlocks and place on the leaderboard from our server. It cannot be undone. This phone\u2019s points, cards and unlocks are cleared too; your settings stay.',
        ok: 'DELETE',
        cancel: 'KEEP IT',
      });
      if (!yes) return;
      try { await request('DELETE', '/v1/me'); }
      catch (e) { await ui.show({ title: 'Not deleted', body: e.status === 0 ? 'No connection. Try again when you are online.' : 'Try again in a moment.' }); return; }
      wipePhone(); gone = true;
      await ui.show({ title: 'Account deleted', body: 'This phone is cleared and you are playing as a guest again.' });
      reload();
    }

    /**
     * Sign out on this phone (Madden, Jan 2: so another account can be used here): the engine ends this phone's session, this phone's copy of the
     * account goes (as a delete does, the account itself stays), and the game starts again as a guest. The question says plainly when the points
     * have no way back (no email and no other app on the account). Then a #signin= from another app, or SIGN IN WITH EMAIL, brings any account in.
     */
    async function signOut() {
      const kept = !!(me && (hasAccountSignIn(me) || linkedToAnotherApp(me)));
      const yes = await ui.confirm({
        title: 'Sign out on this phone?',
        body: kept
          ? 'Your points stay on your account. Sign in again with your email or another app.'
          : 'This account has no email or other app yet, so signing out loses its points. Save your progress first.',
        ok: 'SIGN OUT',
        cancel: 'STAY',
      });
      if (!yes) return;
      if (access) { try { await request('POST', '/v1/auth/sign-out'); } catch (e) { /* the session runs out by itself */ } }
      wipePhone(); gone = true;
      await ui.show({ title: 'Signed out', body: 'You are playing as a guest on this phone.' });
      reload();
    }

    /** A guest's CLEAR THIS PHONE (as Trip Sheet's "Clear this device"): this phone's scores, cards and waiting rounds go; settings stay. */
    async function clearPhone() {
      if (signedIn()) return;   // an account deletes itself (DELETE ACCOUNT): its points live on the server
      if (hasKey()) { await ui.show({ title: 'Not cleared', body: 'This phone has an account the points server could not check just now. Try again when you are online.' }); return; }
      const yes = await ui.confirm({
        title: 'Clear this phone?',
        body: 'This removes this phone\u2019s scores, cards and best times. It cannot be undone. Your settings stay.',
        ok: 'CLEAR',
        cancel: 'KEEP IT',
      });
      if (!yes) return;
      wipePhone();
      await ui.show({ title: 'Phone cleared', body: 'Giddy\u2019s Blinko starts fresh on this phone.' });
      reload();
    }

    // ---- unlocks and the chosen look ----

    /** Can the account reach the engine now? An account this phone has that is still being fetched (signal on) is waited for first. */
    async function reachable() {
      if (!signedIn() && hasKey() && !noSignal()) await restore();
      return signedIn() && !noSignal();
    }

    /**
     * An account button (leaderboard switch, name, share my rank, delete) tapped while the account can't be reached: say so plainly instead of
     * doing nothing or asking first and failing after. `what` names the action ("Sharing your rank"). true = the action can go ahead.
     */
    async function readyForAccount(what) {
      if (await reachable()) return true;
      if (hasKey()) await ui.show(noSignal()
        ? { title: 'You\u2019re offline', body: `${what} needs a connection. Try again once you\u2019re back online.` }
        : { title: 'Can\u2019t reach your account', body: `The points server isn\u2019t answering. ${what} can wait until it does. Try again in a moment.` });
      return false;
    }

    async function unlock(data) {
      const asked = data && data.id;
      if (!asked) return;
      if (!(await reachable())) {
        if (hasKey() || noSignal()) { await ui.show(offlineUnlockNote(data)); return; }   // offline, or the account is out of reach: say so (never "start an account")
        if (
          await ui.confirm({
            title: 'Play for points first',
            body: 'Points unlock characters and card backs. Start an account on this phone?',
            ok: 'PLAY FOR POINTS',
            cancel: 'LATER',
          })
        )
          await startAccount();
        return;
      }
      await loadCatalog(true);
      const id = resolveId(asked), read = catalogCache && catalogCache.read, item = read && read.items[id];
      let price = item ? item.price : null;
      if (price === null && catalogCache) price = findPrice(catalogCache.data, id);   // a catalog shape this build does not know: look for the price anywhere in it
      const name = (data && data.name) || (item && item.name) || id;
      if (item && item.owned) { await refreshMe().catch(() => {}); return; }   // already open (another app or phone got there first): the game just catches up
      const have = read && typeof read.points === 'number' ? read.points : me && me.profile ? me.profile.points : null;
      if (price !== null && typeof have === 'number' && have < price) {
        await ui.show({
          title: 'Not enough points yet',
          body: `${name} costs ${num(price)} points. You have ${num(have)}: ${num(price - have)} more to go.`,
        });
        return;
      }
      if (
        !(await ui.confirm({
          title: `Unlock ${name}?`,
          body: price ? `This spends ${num(price)} points.` : price === 0 ? 'This one is free.' : 'This spends points.',
          ok: 'UNLOCK',
          cancel: 'NOT NOW',
        }))
      )
        return;
      try {
        const r = await request('POST', '/v1/unlocks', { id });   // 201 = unlocked now; 200 with alreadyOwned = it was open already: both are a success
        catalogCache = null;
        if (r && r.me) apply(r.me); else await refreshMe();
        loadCatalog(true).then(() => { if (me) apply(me); });
      } catch (e) {
        if (e.status === 402) {
          const b = (e.body && e.body.error) || e.body || {};
          await ui.show({
            title: 'Not enough points yet',
            body:
              b.price && b.points !== undefined
                ? `${name} costs ${num(b.price)} points. You have ${num(b.points)}.`
                : 'Keep playing to earn more points.',
          });
        } else
          await ui.show({
            title: 'Not unlocked',
            body: e.status === 0 ? 'No connection. Try again when you are online.' : 'Try again in a moment.',
          });
      }
    }

    /**
     * The note for a locked character or card back tapped while the account cannot be reached: offline (no signal) or the points server not answering.
     * It names the item and, from the last sync, its price and the points the account had, so the player knows where they stand.
     */
    function offlineUnlockNote(data) {
      const id = resolveId(data.id), read = catalogCache && catalogCache.read, item = read && read.items[id];
      const name = data.name || (item && item.name) || (String(id).split('/').pop().replace(/^./, c => c.toUpperCase()));
      const price = item && typeof item.price === 'number' ? item.price : null;
      const have = shown && typeof shown.points === 'number' ? shown.points : null;
      if (!hasKey()) return { title: 'You\u2019re offline', body: 'Points unlock characters and card backs. Starting an account needs a connection, so try again once you\u2019re back online.' };
      const where =
        price !== null && have !== null
          ? have >= price
            ? ` It costs ${num(price)} points, and your account had ${num(have)} at the last sync.`
            : ` It costs ${num(price)} points. Your account had ${num(have)} at the last sync, ${num(price - have)} short.`
          : '';
      return noSignal()
        ? { title: 'You\u2019re offline', body: `Unlocking ${name} spends points from your account, so it needs a connection.${where} Your points are safe. Try again once you\u2019re back online.` }
        : { title: 'Can\u2019t reach your account', body: `The points server isn\u2019t answering, so ${name} can\u2019t be unlocked just now.${where} Try again in a moment.` };
    }

    // ---- share my rank: a picture with the leaderboard name, rank (or level) and points only, sent to the phone's share sheet ----

    const SHARE_SITE = 'blinko.giddys.ca';
    function shareText(it) {
      return (it.rank ? `${it.name} is #${it.rank} on the ${it.board} board ${it.period === 'week' ? 'this week' : 'of all time'} with ${num(it.points)} points.`
        : `${it.name} is level ${it.level} in Giddy\u2019s apps.`) + ` Giddy's Blinko: https://${SHARE_SITE}`;
    }
    async function shareRank(data) {
      data = data || {};
      if (!(await readyForAccount('Sharing your rank'))) return;
      const board = data.board === 'giddys' ? 'giddys' : 'blinko', period = data.period === 'all' ? 'all' : 'week';
      let c;
      try { c = await request('GET', `/v1/me/share-card?board=${board}&period=${period}`); }
      catch (e) { await ui.show({ title: 'Share my rank', body: e.status === 0 ? 'No connection. Try again when you are online.' : 'Could not get your rank. Try again in a moment.' }); return; }
      const it = { name: c.name || 'Player', rank: typeof c.rank === 'number' && c.rank > 0 ? c.rank : null, level: typeof c.level === 'number' ? c.level : 1,
        points: typeof c.points === 'number' ? c.points : 0, board: c.board || "Giddy's Blinko", period: c.period === 'all' ? 'all' : 'week', site: SHARE_SITE };
      const text = shareText(it);
      let png = null;
      try { png = GB.ShareArt ? await GB.ShareArt.png(it, tokensFn()) : null; } catch (e) { png = null; }   // no canvas here: the line goes on its own
      const ask = ui.share || ui.confirm;
      const go = await ask({
        title: 'Share my rank',
        image: png,
        body: it.rank
          ? 'Your leaderboard name, rank and points.'
          : 'You are not ranked on this board yet, so the picture shows your level.',
        ok: 'SHARE',
        cancel: 'CLOSE',
      });
      if (!go) return;
      const nav = globalThis.navigator || {};
      const file = png && typeof File === 'function' ? new File([png], 'giddys-blinko-rank.png', { type: 'image/png' }) : null;
      try { if (file && nav.canShare && nav.canShare({ files: [file] })) { await nav.share({ files: [file], text }); return; } }
      catch (e) { if (e && e.name === 'AbortError') return; }
      try { if (nav.share) { await nav.share({ title: 'Giddy\u2019s points', text }); return; } }
      catch (e) { if (e && e.name === 'AbortError') return; }
      let copied = false;   // no share sheet here: the line goes to the clipboard
      try { if (nav.clipboard && nav.clipboard.writeText) { await nav.clipboard.writeText(text); copied = true; } } catch (e) { copied = false; }
      await ui.show({ title: copied ? 'Copied' : 'Share my rank', body: copied ? 'The line is copied, ready to paste.' : text });
    }

    // ---- the leaderboard switch and the name shown on boards ----

    async function saveBoardChoice(patch, failTitle) {
      try { const r = await request('PATCH', '/v1/me', patch); if (r && (r.me || r.profile)) apply(r.me || r); else await refreshMe(); return true; }
      catch (e) {
        const bad = e.status === 400 || e.status === 422;
        await ui.show({ title: failTitle, body: e.status === 0 ? 'No connection. Try again when you are online.' : bad ? 'That name cannot be used. Try a different one.' : 'Try again in a moment.' });
        return false;
      }
    }

    async function askName(current) {
      const typed = await ui.prompt({
        title: 'Your name on leaderboards',
        body: 'Other players see this name. Do not use your real name or contact details.',
        placeholder: 'Name',
        text: true,
        value: current || '',
        ok: 'SAVE',
      });
      if (typed === null) return null;
      const name = String(typed).trim().replace(/\s+/g, ' ');
      return name || null;
    }

    /** The name to start the box with: a guest's made-up name is never offered (the box starts empty). */
    const ownName = () => (me && me.profile && isUnnamed(me.profile) ? '' : (me && me.profile && me.profile.name) || '');

    /** A guest picks a player name first (the engine's Guest change): saved with the leaderboards on, which they can turn off any time. */
    async function pickName() {
      if (!(await readyForAccount('Picking a nickname'))) return;
      if (familyOn()) { await giddyPicks(); return; }
      const typed = await ui.prompt({
        title: 'Pick a nickname',
        body: 'The name Giddy\u2019s Blinko and your other Giddy\u2019s apps show for you. Do not use your real name or contact details.',
        placeholder: 'Nickname',
        text: true,
        value: '',
        ok: 'SAVE NAME',
        cancel: 'LATER',
      });
      if (typed === null) return;
      const name = String(typed).trim().replace(/\s+/g, ' ');
      if (!name) return;
      if (!(await saveBoardChoice({ name }, 'Name not saved'))) return;
      if (me && me.profile && me.profile.onLeaderboards === true) return;
      const boards = await ui.confirm({
        title: 'Show you on the leaderboards?',
        body: `Other players would see ${name} and your points. You can change this any time in the Account drawer.`,
        ok: 'YES, SHOW ME',
        cancel: 'NOT NOW',
      });
      if (boards) await saveBoardChoice({ onLeaderboards: true }, 'Not changed');
    }

    /** The family version (src/familyMode.js): nobody types a name. Giddy picks one, ANOTHER NAME picks again, KEEP IT saves it. */
    async function giddyPicks() {
      const F = GB.Family;
      for (let tries = 0; tries < 50; tries++) {
        const name = F.giddyName(), r = await ui.confirm(F.WORDS.giddyPicked(name));
        if (r === ALT_PICKED) continue;
        if (r) await saveBoardChoice({ name }, 'Name not saved');
        return;
      }
    }

    async function toggleBoards() {
      if (!(await readyForAccount('The leaderboard switch'))) return;
      const on = me.profile.onLeaderboards === true;
      if (on) { await saveBoardChoice({ onLeaderboards: false }, 'Not changed'); return; }
      if (familyOn()) { await saveBoardChoice({ onLeaderboards: true }, 'Not changed'); return; }   // the name Giddy picked, never typed
      const name = await askName(ownName());
      if (name === null) return;
      await saveBoardChoice({ onLeaderboards: true, name }, 'Not changed');
    }

    /** A named player's name is changed in one place, the OFiD account page's Player name (Madden, Jan 2); the family version keeps Giddy's pick. */
    async function changeName() {
      if (familyOn()) return;
      const page = (GB.CONFIG.links || {}).accountPage;
      if (!page || !(await readyForAccount('Changing your name'))) return;
      const go = await ui.confirm({
        title: 'Change your player name',
        body: 'Your player name lives on your OFiD account, so every Giddy’s game and leaderboard shows the same one.',
        ok: 'OPEN MY ACCOUNT',
        cancel: 'CLOSE',
      });
      if (go === true) openOut(page);
    }

    function chosen(data) {
      if (!data || !data.id || !(signedIn() || hasKey())) return;   // a guest's pick stays on this phone; an account's is kept here until the engine has it, offline too
      const body = data.kind === 'menu' ? { menuTheme: data.selected ? data.id : null } : { cardBackTheme: data.id };
      if (me) Object.assign(me, body);   // the copy every later apply(me) paints from (after a round, a catalog reload, an unlock) holds the new pick at once
      if (state.lastOpen) Object.assign(state.lastOpen, data.kind === 'menu' ? { menuTheme: body.menuTheme === 'blinko/legacy' ? 'legacy' : undefined } : { selected: body.cardBackTheme });   // the next offline visit opens on it too
      state.choice = Object.assign({}, state.choice, body); save();   // kept until the engine has it, so a fresh copy from the engine cannot put the old pick back
      saveChoice(body);   // offline: sent with the first sign-in (flush) once you\u2019re back online
    }

    /** Send a pick the engine has not got yet (after a choice; any still unsaved again after sign-in and with every round sent). */
    function saveChoice(body) {
      body = body || state.choice;
      if (!body || !signedIn()) return;
      request('PATCH', '/v1/me', body).then(r => {
        if (state.choice) {   // saved: forget each part the player has not changed again since
          Object.keys(body).forEach(k => { if (state.choice[k] === body[k]) delete state.choice[k]; });
          if (!Object.keys(state.choice).length) state.choice = null;
          save();
        }
        const m = r && (r.me || (r.profile ? r : null));
        if (m && m.profile) apply(m);
      }).catch(() => {});   // the game already shows the choice; on no connection it is sent again later
    }

    // ---- counted rounds ----

    const parseTime = t => { const n = typeof t === 'number' ? t : Date.parse(t); return Number.isFinite(n) ? n : 0; };

    async function fetchTickets() {
      if (!signedIn() || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
      try {
        const r = await request('POST', '/v1/rounds', { game: 'blinko', count: cfg.ticketCount || 5 });
        const list = Array.isArray(r) ? r : r.tickets || [];
        const t = now();
        Object.keys(state.issued).forEach(id => { if (parseTime(state.issued[id]) < t - 86400000) delete state.issued[id]; });
        state.tickets = list.filter(x => x && x.roundId && Number.isInteger(x.seed >>> 0) && parseTime(x.expiresAt) > t && !state.issued[x.roundId])
          .sort((a, b) => parseTime(a.expiresAt) - parseTime(b.expiresAt));
        const note = !state.tickets.length && !state.outbox.length ? CAP_NOTES.none : (state.overCapDay === utcDay() ? CAP_NOTES.cardsOnly : '');
        if (note !== capNote) { capNote = note; if (me) apply(me); }
        save();
      } catch (e) { /* offline or busy: the tickets already on the phone keep working */ }
    }

    /** Asked by the game at START: the oldest ticket that has not expired, used once. None = a practice round (never counts). */
    function nextRound() {
      const t = now();
      state.tickets = state.tickets.filter(x => parseTime(x.expiresAt) > t);
      const ticket = state.tickets.shift();
      if (!ticket) { save(); return null; }
      state.issued[ticket.roundId] = ticket.expiresAt;
      save();
      return { roundId: ticket.roundId, seed: ticket.seed, ...(ticket.original && ticket.original.card ? { original: { card: ticket.original.card } } : {}) };
    }

    function onEvent(evt) {
      if (!evt || evt.type !== 'round_ended' || !evt.roundId || !state.issued[evt.roundId]) return;   // practice rounds and other events: nothing to send
      if (state.outbox.some(o => o.roundId === evt.roundId)) return;
      state.outbox.push({ roundId: evt.roundId, event: evt, addedAt: now(), waited: offline || noSignal() });   // waited: played offline, so its sending is reported
      save();
      pushProfile();   // "Points pending" until the engine confirms it
      tellIfPracticeOnly();
      flush().then(fetchTickets);
    }

    /**
     * Offline, a phone with an account can play only the counted rounds it was given while online (CONFIG.engine.ticketCount, 24 hours each).
     * Once they are used, later rounds are practice and earn nothing until the phone is back online: said once a visit, on the home screen,
     * before the next START, so nobody plays rounds they think count.
     */
    function tellIfPracticeOnly() {
      if (practiceTold || !hasKey() || !(offline || noSignal())) return;
      const t = now();
      if (state.tickets.some(x => parseTime(x.expiresAt) > t)) return;
      practiceTold = true;
      const kept = state.outbox.length ? ' The rounds you already played still count.' : '';
      whenHome(() =>
        ui.show({
          title: 'Practice rounds for now',
          body: `The counted rounds the game keeps for offline play are used up. Rounds from now on are practice and earn no points until you\u2019re back online.${kept}`,
        })
      );
    }

    async function flush() {
      if (state.choice && !flushing) saveChoice();   // a pick that could not be saved earlier goes with the rounds
      if (flushing || !signedIn() || !state.outbox.length) return;
      flushing = true;
      let paid = false;
      const waited = state.outbox.filter(o => o.waited).length;
      const report = waited ? syncReport(waited) : null;   // rounds played offline: a syncing dialog, then a short summary (on the home screen)
      try {
        while (state.outbox.length && !stopped) {
          const item = state.outbox[0];
          try {
            const r = await request('POST', `/v1/rounds/${encodeURIComponent(item.roundId)}/result`, { event: item.event });
            state.outbox.shift(); save(); pushProfile();
            if (r && r.held === true) {   // 202: this game version is new to the engine. It keeps the round and pays when it adds the version, so it leaves the outbox now
              if (report && item.waited) report.held++;
              else if (!heldTold) { heldTold = true; whenHome(() => ui.show({ title: 'Points on the way', body: 'This round is saved. Its points arrive after the next update.' })); }
              continue;
            }
            paid = true;
            if (r && r.nftFound) refreshMe().catch(() => {});   // an Original caught in the round (view/originalDrop.js): the collection shows it once the engine has it
            if (report && item.waited) report.sent++;
            if (r && r.overDailyCap === true && state.overCapDay !== utcDay()) { state.overCapDay = utcDay(); save(); if (!capNote) capNote = CAP_NOTES.cardsOnly; }   // counted for cards only from here on today
            if (me && me.profile && typeof r.points === 'number') { me.profile.points = r.points; apply(me); }
          } catch (e) {
            if ([400, 404, 409, 410, 422].includes(e.status)) { if (report && item.waited) report.dropped++; state.outbox.shift(); save(); pushProfile(); continue; }   // this round will never count: stop retrying it
            state.outbox.forEach(o => { o.waited = true; }); save();   // not sent this time: when they do go, the player hears about it
            if (e.status === 429) setTimer(() => flush(), Math.max(5, e.retryAfter || 30) * 1000);
            break;   // no connection, the server is busy, or the session ended: the round stays in the outbox
          }
        }
      } finally { flushing = false; }
      if (paid) { try { await refreshMe(); } catch (e) { /* the points above are already shown */ } }
      if (report) report.end(state.outbox.length);
    }

    // ---- the sync report: what a send of offline rounds did, said once the player is on the home screen ----

    const accountPoints = () => (me && me.profile && typeof me.profile.points === 'number' ? me.profile.points : shown && typeof shown.points === 'number' ? shown.points : null);
    const roundsWord = n => `${num(n)} round${n === 1 ? '' : 's'}`;

    /**
     * Begun when a send starts with rounds played offline. On the home screen a "Syncing" dialog shows at once (in a round, it waits for the
     * home screen), and turns into the summary when the send ends. A dialog layer without progress() shows the summary alone.
     */
    function syncReport(count) {
      const rep = { count, sent: 0, held: 0, dropped: 0, left: 0, before: accountPoints(), done: false, home: false, box: null };
      whenHome(() => {
        rep.home = true;
        if (rep.done) { ui.show(syncSummary(rep)); return; }
        if (typeof ui.progress === 'function') rep.box = ui.progress({ title: 'Syncing', body: `Sending ${roundsWord(count)} played offline\u2026` });
      });
      rep.end = left => {
        rep.done = true; rep.left = left;
        if (rep.box) rep.box.finish(syncSummary(rep));
        else if (rep.home) ui.show(syncSummary(rep));
      };
      return rep;
    }

    /** The summary: what was sent, what the points did, and anything still waiting or not counted. */
    function syncSummary(rep) {
      const after = accountPoints(), gained = rep.before !== null && after !== null ? after - rep.before : null, lines = [];
      if (rep.sent) lines.push(`${roundsWord(rep.sent)} sent${gained > 0 ? `, +${num(gained)} points` : ''}.`);
      if (rep.held) lines.push(`${roundsWord(rep.held)} saved for the next update. ${rep.held === 1 ? 'Its' : 'Their'} points arrive then.`);
      if (rep.dropped) lines.push(`${roundsWord(rep.dropped)} could not count (too old or not accepted).`);
      if (rep.left) lines.push(`${roundsWord(rep.left)} still waiting. ${rep.left === 1 ? 'It goes' : 'They go'} the next time you\u2019re online.`);
      if (after !== null) lines.push(`You have ${num(after)} points.`);
      return { title: rep.left ? 'Partly synced' : 'All synced', body: lines.join(' ') };
    }

    // ---- the hooks the game calls ----

    function onAction(name, data) {
      data = data || {};
      if (name === 'sign-in') {
        if (data.provider === 'new') { startAccount(); return true; }
        if (data.provider === 'trip-sheet') { useTripSheet(); return true; }
        if (data.provider === 'email' && accountsUrl) { emailSignIn(); return true; }
      } else if (name === 'link-code') { if (links) links.sheet(); else showLinkCode(); return true; }
      else if (name === 'delete-account') { deleteAccount(); return true; }
      else if (name === 'sign-out') { signOut(); return true; }
      else if (name === 'data-choices' && dataChoices) { if (signedIn()) dataChoices.open(); return true; }
      else if (name === 'clear-phone') { clearPhone(); return true; }
      else if (name === 'save-progress' && accountsUrl) { emailSignIn(); return true; }
      else if (name === 'pick-name') { pickName(); return true; }
      else if (/^(link-wallet|unlink-wallet|award-wallet|award-return|original-help)$/.test(name) && familyOn()) return true;   // never in the family version
      else if (name === 'link-wallet') { linkWallet(); return true; }
      else if (name === 'unlink-wallet') { unlinkWallet(); return true; }
      else if (name === 'award-wallet') { setAwardWallet(); return true; }
      else if (name === 'award-return') { returnToVault(data || {}); return true; }
      else if (name === 'card-swap') { if (swaps && parentAllows('card-swaps')) whenHome(() => swaps.start(data || {})); return true; }
      else if (name === 'parent-settings') { if (GB.Parent) GB.Parent.settings(); return true; }
      else if (name === 'original-help') { originalHelp(data || {}); return true; }
      else if (name === 'player-id') { showPlayerId(); return true; }
      else if (name === 'none') return true;   // a line that only shows something (the player id on test pages)
      else if (name === 'leaderboards-toggle') { if (parentAllows('leaderboards')) toggleBoards(); return true; }
      else if (name === 'change-name') { changeName(); return true; }
      else if (name === 'share-rank') { if (parentAllows('leaderboards')) shareRank(data); return true; }
      else if (name === 'unlock-theme' || name === 'unlock-character') { unlock(data); return true; }
      else if (name === 'theme-selected') chosen(data);
      return chained ? chained(name, data) === true : false;
    }

    // ---- link a wallet (src/walletLink.js): the player's own wallet app signs a one-time message; no key ever leaves it ----

    /**
     * Where a wallet app sends the player back (walletDeeplink.js). On the web, this page. In the store apps (Madden, Dec 25: "Yes build into play
     * version"), the game's own app link, https://blinko.giddys.ca/, which Android opens in this app (AndroidManifest.xml); native/app-links.js
     * hands the wallet's answer over. Leaving for the wallet app is the same in both: the page goes to Phantom's or Solflare's own link, and the
     * app's web view gives any address that isn't its own to the phone, which opens the wallet app.
     */
    const inApp = () => client === 'android' && !!(globalThis.Capacitor && typeof globalThis.Capacitor.isNativePlatform === 'function' && globalThis.Capacitor.isNativePlatform());   // Android only: the iOS app has no app link yet
    const APP_LINK = 'https://blinko.giddys.ca';
    const walletLoc = (url = null) => {
      if (!inApp()) return globalThis.location;
      const u = url ? new URL(url) : null;
      return { origin: APP_LINK, pathname: '/', search: u ? u.search : '', hash: '', assign: href => { globalThis.location.assign(href); } };
    };
    const walletsHere = () => client === 'web' || inApp();

    async function linkWallet() {
      const W = GB.WalletLink;
      if (!W || !walletsHere()) return;
      const list = inApp() ? [] : W.wallets();   // the app's web view has no wallet in it: always the wallet app
      if (!list.length) {
        // No wallet in this browser (a phone's own browser): the wallet app opens only to sign, then brings the player back here (walletDeeplink.js).
        const D = GB.WalletDeeplink, loc = walletLoc();
        if (D && D.supported() && backing && loc) {
          const pick = await ui.confirm({
            title: 'Link your wallet',
            body: 'Your wallet app opens to sign a short message, then brings you back here. Signing only proves the wallet is yours: it costs nothing and moves nothing.',
            ok: 'OPEN PHANTOM',
            cancel: 'NOT NOW',
            alt: { lead: 'USE SOLFLARE?', link: 'OPEN SOLFLARE' },
          });
          const id = pick === ALT_PICKED ? 'solflare' : pick ? 'phantom' : null;
          if (!id) return;
          try { await D.start(id, { storage: backing, location: loc, go: url => loc.assign(url) }); }
          catch (e) { await ui.show({ title: 'Not linked', body: 'This browser can\u2019t link a wallet. Open Giddy\u2019s Blinko in your wallet app\u2019s browser instead.' }); }
          return;
        }
        await ui.show({ title: 'No wallet found', body: 'Open Giddy\u2019s Blinko in your Solana wallet app\u2019s browser, or add a Solana wallet to this browser, then try again.' });
        return;
      }
      const wallet = list[0];
      const name = String(wallet.name || 'Your wallet');
      if (
        !(await ui.confirm({
          title: 'Link your wallet?',
          body: `${name} will ask you to sign a short message. Signing only proves the wallet is yours: it costs nothing and moves nothing. Cards it holds then show in your collection.`,
          ok: 'SIGN IN ' + name.toUpperCase(),
          cancel: 'NOT NOW',
        }))
      )
        return;
      try {
        const ans = await W.link(wallet, (method, path, body) => request(method, path, body));
        if (ans && ans.me) apply(ans.me);
        const got = ans && ans.me && Array.isArray(ans.me.walletCards) ? ans.me.walletCards.length : 0;
        await ui.show({ title: 'Wallet linked', body: got ? 'Cards from your wallet are in your collection now.' : 'Your wallet is linked. Cards it holds will show in your collection.' });
      } catch (e) {
        const declined = e && (e.code === 4001 || /reject|declin|cancel/i.test(String(e.message || '')));
        if (declined) return;
        await ui.show({ title: 'Not linked', body: e && e.status === 0 ? 'No connection. Try again when you are online.' : 'The wallet could not be linked. Try again in a moment.' });
      }
    }

    /** The wallet app came back to this page (walletDeeplink.js): after connecting, one tap opens it again to sign; after signing, the link is done. */
    async function resumeDeeplink(url = null) {
      const D = GB.WalletDeeplink, loc = walletLoc(url);
      const returning = D.purpose(backing) === 'return';
      let r;
      try { r = await D.resume({ storage: backing, location: loc, history: inApp() ? null : globalThis.history, api: (method, path, body) => request(method, path, body) }); }
      catch (e) {
        const why = e && e.status === 0 ? 'No connection. Try again when you are online.'
          : e && e.code === 'expired' ? 'That took a little too long. Tap RETURN TO VAULT to try again.'
          : returning ? 'The card is still yours. Try again in a moment.' : 'The wallet could not be linked. Try again in a moment.';
        await ui.show({ title: returning ? 'Not returned' : 'Not linked', body: why });
        return;
      }
      const name = r.wallet && D.wallets[r.wallet] ? D.wallets[r.wallet].name : 'Your wallet';
      if (r.declined) {   // the wallet app sent back an error code (Phantom: 4001 = the player said no)
        const what = r.purpose === 'return' ? `${r.label || 'The card'} is still yours.` : 'Your wallet is not linked.';
        await ui.show({
          title: r.code === '4001' ? 'Cancelled' : `${name} said no`,
          body:
            r.code === '4001'
              ? `You cancelled in ${name}. ${what}`
              : `${name} could not do it (error ${r.code}). ${what} Try again, or open Giddy\u2019s Blinko in ${name}\u2019s own browser.`,
        });
        return;
      }
      if (r.next === 'sign') {
        if (
          await ui.confirm({
            title: 'One more step',
            body: `${name} is connected. Tap SIGN to sign the short message in ${name}. It costs nothing and moves nothing.`,
            ok: 'SIGN',
            cancel: 'NOT NOW',
          })
        )
          loc.assign(r.url);
        else D._clear(backing);
        return;
      }
      if (r.next === 'send') {
        if (
          await ui.confirm({
            title: 'One more step',
            body: `${name} is connected. Tap APPROVE to approve sending ${r.label || 'the card'} back to the vault in ${name}.`,
            ok: 'APPROVE',
            cancel: 'KEEP IT',
          })
        )
          loc.assign(r.url);
        else D._clear(backing);
        return;
      }
      if (r.wrongWallet) {
        await ui.show({
          title: 'Different wallet',
          body: `${r.label || 'The card'} is in ${GB.WalletLink ? GB.WalletLink.short(r.holder) : r.holder}. Switch ${name} to that wallet and try again.`,
        });
        return;
      }
      if (r.sent) { await finishReturn(r.award, r.label || 'The card'); return; }
      if (r.done) {
        if (r.done.me) apply(r.done.me);
        const got = r.done.me && Array.isArray(r.done.me.walletCards) ? r.done.me.walletCards.length : 0;
        await ui.show({ title: 'Wallet linked', body: got ? 'Cards from your wallet are in your collection now.' : 'Your wallet is linked. Cards it holds will show in your collection.' });
      }
    }

    /**
     * The wallet app came back to a browser that didn't start the link (Dec 29). Phantom opens its https return address in the phone's
     * default browser, so a link started in Chrome can land in Samsung Internet or Safari, where the one-time key isn't. Says so, once.
     */
    async function strayDeeplink() {
      GB.WalletDeeplink.dropAnswer(globalThis.location, globalThis.history);
      await ui.show({
        title: 'Different browser',
        body: 'Your wallet app sent you back to a different browser than the one you started in, so this step can\u2019t finish here. Start again from this browser, or make it your phone\u2019s default browser first.',
      });
    }

    /**
     * Return to vault (testers, test network only; Madden Dec 25): the engine builds the transfer of a test copy back to the award wallet and
     * the player's own wallet app approves it. Nothing is signed here. A wallet in the browser signs and sends it in place (Wallet Standard);
     * a phone's browser opens Phantom or Solflare by deeplink (connect, then sign), and the engine sends what the wallet signed.
     */
    async function returnToVault(card) {
      if (!card.award) return;
      if (!walletsHere()) { await ui.show({ title: 'Return to vault', body: 'Returning a card to the vault is done on the web for now, at blinko.giddys.ca.' }); return; }
      const label = `${card.name || 'This card'} #${card.edition || 1} of ${card.of || 1}`;
      const W = GB.WalletLink, D = GB.WalletDeeplink, loc = walletLoc();
      const list = W && !inApp() ? W.wallets().filter(w => w.features && w.features['solana:signAndSendTransaction']) : [];
      const body = `Your wallet app opens to approve sending ${label} back to the vault, so someone else can find it. The fee is a little test SOL. Your wallet must be on Solana's test network (Devnet).`;
      if (!list.length) {
        if (!D || !D.supported() || !backing || !loc) {
          await ui.show({
            title: 'No wallet found',
            body: 'Open Giddy\u2019s Blinko in your Solana wallet app\u2019s browser, then try again.',
          });
          return;
        }
        const pick = await ui.confirm({ title: 'Return to vault?', body, ok: 'OPEN PHANTOM', cancel: 'KEEP IT', alt: { lead: 'USE SOLFLARE?', link: 'OPEN SOLFLARE' } });
        const id = pick === ALT_PICKED ? 'solflare' : pick ? 'phantom' : null;
        if (!id) return;
        try { await D.start(id, { storage: backing, location: loc, go: url => loc.assign(url), purpose: 'return', award: card.award, label, cluster: 'devnet' }); }
        catch (e) { await ui.show({ title: 'Not returned', body: 'This browser can\u2019t open your wallet app. Open Giddy\u2019s Blinko in your wallet app\u2019s browser instead.' }); }
        return;
      }
      const wallet = list[0], name = String(wallet.name || 'Your wallet');
      if (!(await ui.confirm({ title: 'Return to vault?', body: body.replace('Your wallet app', name), ok: 'RETURN IT', cancel: 'KEEP IT' }))) return;
      try {
        const conn = await wallet.features['standard:connect'].connect();
        const account = ((conn && conn.accounts) || wallet.accounts || []).find(a => a && a.address);
        const tx = await request('POST', `/v1/me/awards/${encodeURIComponent(card.award)}/return`, {});
        if (!account || account.address !== tx.holder) {
          await ui.show({
            title: 'Different wallet',
            body: `${label} is in ${W.short(tx.holder)}. Switch ${name} to that wallet and try again.`,
          });
          return;
        }
        const bytes = GB.NaclBox.b58decode(tx.transaction);
        await wallet.features['solana:signAndSendTransaction'].signAndSendTransaction({ account, transaction: bytes, chain: 'solana:devnet' });
        await finishReturn(card.award, label);
      } catch (e) {
        if (e && (e.code === 4001 || /reject|declin|cancel/i.test(String(e.message || '')))) return;
        await ui.show({ title: 'Not returned', body: e && e.status === 0 ? 'No connection. Try again when you are online.' : `${label} is still yours. Try again in a moment.` });
      }
    }
    /** Test pages: the whole player id, copied, so it can go on the engine's tester list. */
    async function showPlayerId() {
      const id = me && me.profile && me.profile.id;
      if (!id) return;
      let copied = false;
      try { if (globalThis.navigator && navigator.clipboard) { await navigator.clipboard.writeText(id); copied = true; } } catch (e) { /* shown below to copy by hand */ }
      await ui.show({ title: 'Player ID', body: `${id}${copied ? '\n\nCopied.' : ''}` });
    }
    /** After the wallet sent it: the engine checks the vault holds it again (a few tries, the test network can take a moment). */
    /**
     * The ? on a test Original (Madden, Dec 25): what it is and how to see it in a wallet; LEARN MORE opens the Golden Giddy test pilot panel on
     * giddys.ca/collectibles (Madden: "To the card page where golden giddy section already is? As test pilot"), which shows where this copy is now. Only the copy's public address and number go in the link.
     */
    const HELP_PAGE = 'https://giddys.ca/collectibles';   // the Originals section's Golden Giddy test pilot panel (#test-pilot)
    async function originalHelp(card) {
      const name = card.name || 'This card';
      const go = await ui.confirm({
        title: `${name} is a test NFT`,
        body: 'It lives on Solana\u2019s test network (Devnet) and has no money value. To see it in your wallet app, turn on the test network there.',
        ok: 'LEARN MORE',
        cancel: 'CLOSE',
      });
      if (!go) return;
      const q = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(card.mint || '') ? `?copy=${encodeURIComponent(card.mint)}${card.edition ? `&n=${card.edition | 0}&of=${card.of | 0}` : ''}` : '';
      openOut(HELP_PAGE + q + '#test-pilot');
    }
    /** A page outside the game: a new tab on the web (this one keeps playing); in the store apps the phone's browser. */
    function openOut(url) {
      if (typeof opts.openUrl === 'function') { opts.openUrl(url); return; }
      const w = globalThis.open ? globalThis.open(url, '_blank') : null;
      if (w) { try { w.opener = null; } catch (e) { /* another page */ } } else if (globalThis.location) globalThis.location.assign(url);
    }

    async function finishReturn(award, label) {
      let st = 'returning';
      for (let i = 0; i < 6 && st === 'returning'; i++) {
        if (i) await new Promise(r => setTimeout(r, 2500));
        try { const r = await request('POST', `/v1/me/awards/${encodeURIComponent(award)}/returned`, {}); st = r && r.award ? r.award.status : st; } catch (e) { /* tried again below */ }
      }
      await refreshMe();
      if (st !== 'returned') laterReturn(award);
      await ui.show(st === 'returned'
        ? { title: 'Back in the vault', body: `${label} is back in the vault and can be found again.` }
        : { title: 'On its way', body: `${label} is on its way back. It leaves your collection once the vault has it.` });
    }
    /** A return still on its way after the first checks: asked again a few times over the next minutes, and the collection is refreshed once it lands. */
    function laterReturn(award, waits = [10000, 30000, 60000, 120000]) {
      if (!waits.length) return;
      setTimeout(async () => {
        let st = 'returning';
        try { const r = await request('POST', `/v1/me/awards/${encodeURIComponent(award)}/returned`, {}); st = r && r.award ? r.award.status : st; } catch (e) { /* asked again below */ }
        if (st === 'returning') laterReturn(award, waits.slice(1)); else await refreshMe();
      }, waits[0]);
    }

    /** The award wallet (listed accounts only): typed in; Originals found in a round are sent there by themselves. */
    async function setAwardWallet() {
      const now = me && me.awardWallet;
      const typed = await ui.prompt({
        title: 'Award wallet',
        body: 'Paste your Solana wallet address. Originals you find in a round are sent here by themselves. Check it carefully: a wrong address can\u2019t be undone.',
        placeholder: 'Wallet address',
        ok: 'SAVE',
        text: true,
        raw: true,
        max: 44,
        value: now || '',
      });
      if (typed === null || typed === undefined) return;
      const address = String(typed).trim();
      try {
        if (!address) { await request('DELETE', '/v1/me/award-wallet'); }
        else await request('PATCH', '/v1/me/award-wallet', { address });
        await refreshMe();
        await ui.show({
          title: address ? 'Award wallet saved' : 'Award wallet removed',
          body: address
            ? `Originals you find go to ${GB.WalletLink ? GB.WalletLink.short(address) : address}.`
            : 'Nothing will be sent until you add one again.',
        });
      } catch (e) {
        await ui.show({ title: 'Not saved', body: e && e.status === 400 ? 'That isn\u2019t a Solana wallet address. Check it and try again.' : 'Try again in a moment.' });
      }
    }

    async function unlinkWallet() {
      const W = GB.WalletLink, addr = me && Array.isArray(me.wallets) && me.wallets[0] ? me.wallets[0].address : null;
      if (!W || !addr) return;
      if (
        !(await ui.confirm({
          title: 'Unlink this wallet?',
          body: `Wallet ${W.short(addr)} stays yours. Cards it holds leave your collection here until you link it again.`,
          ok: 'UNLINK',
          cancel: 'KEEP IT',
        }))
      )
        return;
      try { const ans = await request('DELETE', `/v1/me/wallets/${encodeURIComponent(addr)}`); if (ans && ans.me) apply(ans.me); }
      catch (e) { await ui.show({ title: 'Not unlinked', body: 'Try again in a moment.' }); }
    }

    const BOARD_ROWS_KEPT = 8;   // the rows the leaderboard screen shows: kept per board, metric and period for offline

    /**
     * The rows for the leaderboard screen. Each answer is kept on the phone; with no answer (no signal, the engine out of reach) the last one kept
     * comes back as { rows, offline: true, syncedAt }, and the screen marks it as the standings from the last sync. Never seen on this phone: it throws.
     */
    async function leaderboard(query) {
      query = query || {};
      const board = query.board === 'giddys' ? 'giddys' : 'blinko';   // 'giddys': every app's points together (points only)
      const metric = query.metric === 'time' && board === 'blinko' ? 'time' : 'points', period = query.period === 'week' ? 'week' : 'all';
      const key = `${board}/${metric}/${period}`, kept = state.boards && state.boards[key];
      let r;
      try { r = await request('GET', `/v1/leaderboards/${board}?metric=${metric}&period=${period}`); }
      catch (e) { if (e.status === 0 && kept) return { rows: kept.rows.slice(), offline: true, syncedAt: kept.at }; throw e; }
      const rows = Array.isArray(r) ? r.slice() : (r.rows || []).slice();
      if (r && r.you && !rows.some(x => x.isYou)) rows.push(Object.assign({}, r.you, { isYou: true }));
      state.boards = Object.assign({}, state.boards, { [key]: { at: now(), rows: rows.slice(0, BOARD_ROWS_KEPT).map(x => ({ rank: x.rank, name: x.name, value: x.value, isYou: !!x.isYou })) } });
      save();
      return rows;
    }

    // ---- linking apps (src/linkFlow.js): an incoming link token (#link= or the frame bridge), and the Link apps window ----

    const linkCfg = GB.CONFIG.links || {};
    const links = GB.LinkFlow
      ? GB.LinkFlow.create({
          request,
          takeSession,
          signedIn,
          hasKey: () => !!(state.playerKey || state.refreshToken),
          restore,
          refreshMe,
          startAccount,
          afterSignIn,
          me: () => me,
          followHost: linkCfg.followHost !== false,
          showCode: showLinkCode,
          show: s => ui.show(s),
          confirm: s => ui.confirm(s),
          tokens: () => tokensFn(),
          appsUrl: { 'trip-sheet': linkCfg.tripSheet },
          open: opts.openUrl,
        })
      : null;

    // ---- wiring ----

    /**
     * CARD SERIES (Madden, Dec 29): the admin panel's one switch per card series (Testing > Cards and series: preview, live or hidden) is read
     * here from the engine's public GET /v1/series and handed to the game (game.setSeries), which shows the Bouncy emote pages by it
     * (view/emotePage.js). Kept with the account state, so the last answer holds offline. Read at the start of a visit and when the phone
     * is back online or the game comes back to the front. A failed read changes nothing.
     */
    function paintSeries(series) { if (game && typeof game.setSeries === 'function' && series) game.setSeries(series); }
    async function loadSeries() {
      try {
        const ans = await request('GET', '/v1/series', undefined, { auth: false });
        if (ans && ans.series && typeof ans.series === 'object') { state.lastSeries = ans.series; save(); paintSeries(ans.series); }
      } catch (e) { /* no answer: the last one (or the game's own default) stays */ }
    }

    const onOnline = () => { practiceTold = false; loadSeries(); if (!signedIn()) restore(); else { flush(); fetchTickets(); refreshMe().catch(() => {}); swapsWarm(); } };   // refreshMe takes off "Last synced"; new rounds come, so the practice note may be said again later
    const onOffline = () => { if (shown) { offline = true; pushProfile(); tellIfPracticeOnly(); } };
    // BACK TO THE FRONT (Dec 24): coming back from another app or tab (Trip Sheet after a link, say) reads the account again, so points
    // and names changed elsewhere show at once. At most once every 10 seconds.
    let lastVisible = 0;
    const onVisible = () => {
      if (stopped || typeof document === 'undefined' || document.visibilityState !== 'visible') return;
      const t = now(); if (t - lastVisible < 10000) return; lastVisible = t;
      onOnline();
    };
    function attach(g) {
      game = g; stopped = false;
      tokensFn = () => (game && typeof game.tokens === 'function' ? game.tokens() : null);
      if (typeof addEventListener === 'function') { addEventListener('online', onOnline); addEventListener('offline', onOffline); }
      if (typeof document !== 'undefined' && document && typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', onVisible);
      if (!signedIn() && state.lastProfile && hasKey()) { shown = state.lastProfile; pushProfile(); paintOpen(state.lastOpen); }   // the account as last synced (numbers, unlocks, prices), until the engine answers
      paintSeries(state.lastSeries); loadSeries();   // the card series' states: the last answer at once, then the engine's
      restore().then(ok => {
        if (!ok && shown) { offline = true; pushProfile(); tellIfPracticeOnly(); }
        if (ok && client === 'web' && GB.WalletDeeplink && backing && globalThis.location && GB.WalletDeeplink.returning(backing, globalThis.location)) whenHome(() => resumeDeeplink());   // back from the wallet app
        else if (client === 'web' && GB.WalletDeeplink && backing && globalThis.location && GB.WalletDeeplink.stray(backing, globalThis.location)) whenHome(() => strayDeeplink());   // back, but in another browser
        if (inApp() && GB.WalletDeeplink && backing && !familyOn()) {   // the store apps (never the family version: it has no wallets): the wallet app came back through the game's app link (native/app-links.js)
          const take = url => { if (url && GB.WalletDeeplink.returning(backing, walletLoc(url))) whenHome(() => resumeDeeplink(url)); };
          const links = globalThis.BlinkoAppLinks;
          if (links && typeof links.takeWalletAnswer === 'function') take(links.takeWalletAnswer());
          if (typeof globalThis.addEventListener === 'function')
            globalThis.addEventListener('blinko-wallet-answer', e =>
              take(links && links.takeWalletAnswer ? links.takeWalletAnswer() : e && e.detail)
            );
        }
      });   // no answer: the last synced numbers stay, marked "Last synced"
      if (links && GB.LinkHash) GB.LinkHash.onToken((t, done) => links.accept(t).then(ok => { if (done) done(ok); }));   // a link from Trip Sheet waiting since load (or one that arrives later)
      if (links && GB.LinkHash && GB.LinkHash.onSignIn) GB.LinkHash.onSignIn((code, sent) => signInFromAddress(code, sent));   // #signin= from Trip Sheet's "Open in browser" or Giddy's Shop's Play Blinko
      return { stop };
    }
    /**
     * #signin=<code> (core/linkHash.js, Trip Sheet's "Open in browser", Giddy's Shop's Play Blinko): only a sign-in, through the frame bridge's
     * path (links.signIn). A guest or an empty Blinko joins the code's account; one with its own points keeps it. CONFIG.links.signInHash
     * false: ignored (already off the address).
     * sent = { from, acct } (Dec 29, optional hints from the app that sent it): from picks the app's name for the words (Trip Sheet when
     * missing, as before); acct is the code's account, so a Blinko already on it says nothing, and the "already has its own points" note
     * shows once per account on this phone, not at every Play Blinko.
     */
    const SENDER_NAMES = { 'trip-sheet': 'Trip Sheet', 'giddys-shop': 'Giddy\u2019s Shop' };
    const signInWords = name => ({
      done: { title: 'Signed in', body: 'Signed in to your Giddy\u2019s points account.' },
      kept: {
        title: 'Already has its own points',
        body: `This Blinko already has its own points, so it stays on its account. To use your ${name} account here, sign out under ACCOUNT AND LINKS first.`,
      },
      expired: { title: 'Sign-in link expired', body: `That sign-in link has expired. Open Blinko from ${name} again.` },
      offline: { title: 'Not signed in', body: `No connection just now. Open Blinko from ${name} again when you are online.` },
    });
    const KEPT_SEEN = 'gb:signin-kept:';   // + the code's account: the note was shown once on this phone
    const keptSeen = (acct, mark) => {
      try { const s = globalThis.localStorage; if (!s || !acct) return false; if (mark) s.setItem(KEPT_SEEN + acct, '1'); return s.getItem(KEPT_SEEN + acct) === '1'; } catch (e) { return false; }
    };
    async function signInFromAddress(code, sent) {
      if (linkCfg.signInHash === false || !links) return null;
      const from = (sent && sent.from) || null, acct = (sent && sent.acct) || null;
      if (acct && code !== 'bad') {   // already on the code's account: nothing to do or say (the code expires unused)
        const here = await links.account().catch(() => null);
        if (here && here.id && here.id === acct) return { ok: true, reason: 'already' };
      }
      const r = code === 'bad' ? { ok: false, reason: 'bad_code' } : await links.signIn(code);
      const W = signInWords(SENDER_NAMES[from] || SENDER_NAMES['trip-sheet']);
      if (!r.ok && r.reason === 'has_progress' && acct) { if (keptSeen(acct)) return r; keptSeen(acct, true); }
      const words = r.ok ? W.done : r.reason === 'has_progress' ? W.kept : r.reason === 'offline' ? W.offline : W.expired;
      whenHome(() => ui.show(words));
      return r;
    }

    function stop() {
      stopped = true;
      if (typeof removeEventListener === 'function') { removeEventListener('online', onOnline); removeEventListener('offline', onOffline); }
      if (typeof document !== 'undefined' && document && typeof document.removeEventListener === 'function') document.removeEventListener('visibilitychange', onVisible);
    }

    return {
      options: Object.assign(
        {
          profile: null,
          accounts: true,
          clearPhone: true,
          onAction,
          onEvent,
          leaderboard,
          nextRound,
          serverUrl: base ? base + '/health' : undefined,
        },
        accountsUrl ? { signInWith: ['new', 'email', 'trip-sheet'] } : {}
      ),
      attach,
      stop,
      // exposed for the tests and for a store app's own wrapper
      api: {
        request,
        restore,
        loadCatalog,
        toggleBoards,
        changeName,
        pickName,
        startAccount,
        enterCode,
        emailSignIn,
        showLinkCode,
        deleteAccount,
        clearPhone,
        signInFromAddress,
        unlock,
        fetchTickets,
        nextRound,
        flush,
        refreshMe,
        leaderboard,
        onAction,
        onEvent,
        state: () => state,
        me: () => me,
        client,
        links,
      },
    };
  }

  GB.EngineHost = { create, domUi, EngineError, findPrice, readCatalog, cleanCode, prettyCode, ALT_PICKED, TRIP_SHEET_ALT };
})(globalThis.GBlinko = globalThis.GBlinko || {});
