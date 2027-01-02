/**
 * LINKING APPS (Trip Sheet and any other Giddy's app), on the points engine's link routes. Part of the engine host: only src/engineHost.js
 * creates it, and the game never sees a token.
 *
 *   Incoming: Trip Sheet's "Link Giddy's Blinko" opens this page with #link=<token> (core/linkHash.js reads and clears it at load) or sends
 *   the token over the frame bridge. The engine shows which account the token joins (POST /v1/link/preview); this file shows that account
 *   beside the player's own and joins only on LINK ACCOUNTS (and MOVE N POINTS when both accounts have progress). CANCEL changes nothing.
 *   The account that made the link is kept; this phone's account joins it, and this phone gets a new key for it.
 *
 *   Outgoing (the Account drawer's LINK ANOTHER APP): the Link apps window lists every way into the account (GET /v1/me/apps) with UNLINK
 *   (DELETE /v1/me/apps/:id; not this phone), LINK TRIP SHEET (makes a link token for Trip Sheet and opens it there with #link=, where the
 *   player confirms), and SHOW A SIGN-IN CODE (the 6-character code that only signs a new phone, or an app with no points, in).
 *
 *   SHOW A CODE FOR TRIP SHEET (a join code, POST /v1/link/join-code): for a Trip Sheet on another phone or computer, or already signed in
 *   with Google. The player types the 8-character code in that Trip Sheet (Giddy's points, Enter a code from Giddy's Blinko); Trip Sheet shows this
 *   game's account and confirms; this game's account and points then join the Trip Sheet account, and this phone moves with them, no
 *   second sign-in. The code works once, for 5 minutes; while it shows, the game checks every few seconds whether it was used.
 *
 * What a web page can and can't tell: a page can't see whether an app is installed on the phone. LINK TRIP SHEET opens Trip Sheet's web
 * address; a phone that has a store app which claims that address (an Android App Link or an iOS Universal Link) opens the app instead, and
 * every other phone opens the website. There is no guessing, timer or custom scheme.
 *
 *   Inside Trip Sheet (follow the host, CONFIG.links.followHost): the game in Trip Sheet's drawer keeps its own storage, apart from Blinko's own
 *   site, so without this a player would link twice. When Trip Sheet asks (frame bridge account_query, only from its own addresses), account()
 *   says which account this game is on. If that isn't Trip Sheet's, Trip Sheet sends its sign-in code and signIn(code) signs this game in to
 *   Trip Sheet's account with nothing to type: a guest at once, a game account with nothing in it is swapped (the engine allows that). A game
 *   account that has points is never swapped: the engine refuses (code_signs_in_only), and Trip Sheet sends a link token instead, which shows
 *   the confirm above. Set followHost: false to turn this off; links and codes still work.
 *
 *   const links = GB.LinkFlow.create({ request, takeSession, signedIn, restore, startAccount, refreshMe, afterSignIn, me, showCode, tokens, appsUrl, open, followHost });
 *   links.accept(token)  links.sheet()  links.account()  links.signIn(code)  links.joinCode(app)
 */
(function (GB) {
  'use strict';

  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const NAMES = { blinko: 'Giddy\u2019s Blinko', 'trip-sheet': 'Trip Sheet', 'giddys-shop': 'Giddy\u2019s Shop' };   // the website and Shop app sign in as giddys-shop
  const num = n => Number(n || 0).toLocaleString('en-US');
  const device = row => (row.client === 'ios' ? 'iPhone or iPad' : row.client === 'android' ? 'Android' : 'web');
  /** When a linked app was last used, in plain words: "used today", "used Dec 21", or "added Dec 21, not used since" (the engine's lastUsedAt / linkedAt). */
  const DAY = 86400000;
  const shortDate = ms => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  function usedWhen(row, now) {
    const used = Date.parse(row.lastUsedAt || ''), added = Date.parse(row.linkedAt || '');
    const day = ms => Math.floor(ms / DAY);
    if (!isNaN(used)) return day(used) === day(now) ? 'used today' : `used ${shortDate(used)}`;
    if (!isNaN(added)) return `added ${shortDate(added)}, not used since`;
    return '';
  }
  /**
   * A sign-in row (the email account, Google, ...) is how the account signs in, not one app's key. It is shown by its kind, with
   * the app it was first used in, and has no UNLINK: the engine refuses to unlink it (409 sign_in_method, Jan 1), because unlinking
   * it once moved Tokin's email to a new, empty account. Rows from an older engine have no signIn field: the provider tells.
   */
  const isSignIn = row => row.signIn === true || (!!row.provider && row.provider !== 'player-key');
  const SIGN_IN_NAMES = { account: 'Email sign-in', email: 'Email sign-in', google: 'Google sign-in', apple: 'Apple sign-in' };
  const signInName = row => SIGN_IN_NAMES[row.provider] || 'Sign-in';
  /** This game first, then the most recently used: an old browser's link sinks to the bottom, where it is easy to spot and unlink. */
  const lastSeen = row => { const t = Date.parse(row.lastUsedAt || row.linkedAt || ''); return isNaN(t) ? 0 : t; };
  const byUse = (a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || lastSeen(b) - lastSeen(a);

  /** A plain message for each way a link can be refused (the engine's error codes). */
  function linkError(e) {
    const code = e && e.code;
    if (e && e.status === 0) return 'No connection. Try again when you are online.';
    if (code === 'bad_link_token') return 'This link has expired or was already used. Make a new one in the other app.';
    if (code === 'link_token_claimed') return 'This link was already opened on another account, so it can\u2019t be used here. Make a new one.';
    if (code === 'wrong_app') return 'This link was made for another app.';
    if (code === 'rate_limited') return 'Too many tries. Wait a few minutes, then make a new link.';
    return 'The link didn\u2019t work. Try again in a moment.';
  }

  /** The window the link screens draw in: the same colours, card and fade as the engine's dialogs (GB.Tokens.dialog). */
  function domSheet(getTokens) {
    const doc = globalThis.document;
    if (!doc || !doc.body) return null;
    const style = (el, css) => { Object.assign(el.style, css); return el; };
    const make = (tag, css, text) => { const n = style(doc.createElement(tag), css || {}); if (text != null) n.textContent = text; return n; };
    const FADE_MS = (GB.Drawer && GB.Drawer.SPEC && GB.Drawer.SPEC.SHADE_MS) || 340;
    let current = null;

    /** Opens a window; build(card, P, ui) fills it. Returns { close, card, P }. Page scrolling stays locked while it is open. */
    function open(title, build, onClose) {
      if (current) current.close(true);
      let tokens = null; try { tokens = getTokens ? getTokens() : null; } catch (e) { tokens = null; }
      const P = GB.Tokens.dialog(tokens);
      const shade = make('div', { position: 'fixed', inset: '0', zIndex: '41', background: P.shade, display: 'flex', alignItems: 'center', justifyContent: 'center', overscrollBehavior: 'contain',
        padding: 'max(16px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px)) max(16px, env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px))',
        opacity: '0', transition: `opacity ${FADE_MS}ms ease` });
      shade.setAttribute('role', 'dialog'); shade.setAttribute('aria-modal', 'true'); shade.setAttribute('aria-label', title);
      const card = make('div', {
        width: '100%',
        maxWidth: '340px',
        maxHeight: '100%',
        overflowY: 'auto',
        boxSizing: 'border-box',
        background: P.card,
        border: `2px solid ${P.accent}`,
        borderRadius: '14px',
        padding: '18px 16px 14px',
        color: P.body,
        font: `14px/1.4 ${FONT}`,
        textAlign: 'center',
        transform: 'scale(0.96)',
        transition: `transform ${FADE_MS}ms ease`,
        userSelect: 'text',
        WebkitUserSelect: 'text',
      });
      card.appendChild(make('div', { color: P.head, font: `bold 17px/1.25 ${FONT}`, marginBottom: '10px' }, title));
      const live = make('div', { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' });
      live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite');
      shade.appendChild(card); shade.appendChild(live);
      ['pointerdown', 'touchstart', 'mousedown', 'wheel', 'touchmove'].forEach(t => shade.addEventListener(t, e => e.stopPropagation(), { passive: true }));
      const ui = {
        p: (text, css) => card.appendChild(make('p', Object.assign({ margin: '0 0 10px' }, css || {}), text)),
        /** primary: filled; else outlined. Returns the button. */
        button: (label, onClick, primary) => {
          const b = make('button', { display: 'block', width: '100%', margin: '0 0 8px', padding: '11px 8px', borderRadius: P.round ? '999px' : '10px', cursor: 'pointer', touchAction: 'manipulation',
            font: `bold 14px/1.1 ${FONT}`, letterSpacing: '0.06em', border: `2px solid ${P.accent}`, background: primary ? P.accent : 'transparent', color: primary ? P.onAccent : P.accent }, label);
          b.type = 'button'; b.addEventListener('click', e => { e.stopPropagation(); if (!b.disabled) onClick(b); });
          return card.appendChild(b);
        },
        /** The small underlined link (Cancel, Close). */
        link: (label, onClick) => {
          const b = make(
            'button',
            {
              display: 'block',
              margin: '4px auto 0',
              padding: '6px 10px',
              border: '0',
              background: 'none',
              color: P.body,
              font: `13px/1.2 ${FONT}`,
              textDecoration: 'underline',
              textUnderlineOffset: '3px',
              cursor: 'pointer',
            },
            label
          );
          b.type = 'button'; b.addEventListener('click', e => { e.stopPropagation(); onClick(); });
          return card.appendChild(b);
        },
        make, P,
        say: text => { live.textContent = ''; setTimeout(() => { live.textContent = text; }, 30); },
      };
      let closed = false;
      const close = quick => {
        if (closed) return; closed = true; current = null;
        shade.style.pointerEvents = 'none'; shade.style.opacity = '0'; card.style.transform = 'scale(0.96)';
        setTimeout(() => shade.remove(), quick ? 0 : FADE_MS + 40);
        if (onClose) onClose();
      };
      doc.addEventListener('keydown', function esc(e) { if (closed) { doc.removeEventListener('keydown', esc); return; } if (e.key === 'Escape') close(); });
      build(card, ui, close);
      doc.body.appendChild(shade);
      void shade.offsetWidth;
      shade.style.opacity = '1'; card.style.transform = 'scale(1)';
      const first = card.querySelector('button'); if (first) try { first.focus({ preventScroll: true }); } catch (e) { /* old browser */ }
      current = { close };
      return { close, card };
    }
    return { open };
  }

  function create(o) {
    const sheet = o.sheet || domSheet(o.tokens);
    const openUrl = o.open || (url => { const w = globalThis.open && globalThis.open(url, '_blank', 'noopener,noreferrer'); if (!w && globalThis.location) globalThis.location.href = url; });
    let names = Object.assign({}, NAMES), namesAsked = false;
    const nameOf = id => names[id] || id;
    function loadNames() {
      if (namesAsked) return Promise.resolve(); namesAsked = true;
      return o
        .request('GET', '/v1/apps', undefined, { auth: false })
        .then(r => {
          ((r && r.apps) || []).forEach(a => {
            if (a && typeof a.id === 'string' && typeof a.name === 'string') names[a.id] = a.name;
          });
        })
        .catch(() => {
          namesAsked = false;
        });
    }

    /** One account on the confirm: name, "Account ending XXXX", apps and points. */
    function accountBox(ui, label, a) {
      const box = ui.make('div', { flex: '1 1 0', minWidth: '0', padding: '8px', borderRadius: '10px', background: 'rgba(255,255,255,0.06)', textAlign: 'left' });
      box.appendChild(ui.make('div', { font: `bold 10px/1.2 ${FONT}`, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '4px' }, label));
      box.appendChild(ui.make('div', { color: ui.P.ink, font: `bold 15px/1.2 ${FONT}`, overflowWrap: 'anywhere' }, a.name));
      box.appendChild(ui.make('div', { fontSize: '12px', margin: '2px 0' }, `Account ending ${a.ending}`));
      box.appendChild(ui.make('div', { fontSize: '12px', overflowWrap: 'anywhere' }, (a.apps || []).map(nameOf).join(', ') || 'No apps yet'));
      box.appendChild(ui.make('div', { color: ui.P.ink, font: `bold 14px/1.3 ${FONT}`, marginTop: '4px' }, `${num(a.points)} points`));
      return box;
    }

    // ---- incoming: preview, confirm, join ----

    let busy = false;
    /** A link token arrived (#link= or the frame bridge). Resolves true once linked, false otherwise. */
    async function accept(token) {
      if (!sheet || busy) return false;
      if (!(GB.LinkHash && GB.LinkHash.isToken(token))) { await o.show({ title: 'Link not complete', body: 'That link isn\u2019t complete. Make a new one in the other app.' }); return false; }
      busy = true;
      try {
        await o.restore();
        if (!o.signedIn()) {   // a guest: an empty account is started first, so there is something to join (nothing moves from it)
          await o.startAccount();
          if (!o.signedIn()) return false;
        }
        await loadNames();
        let preview;
        try { preview = (await o.request('POST', '/v1/link/preview', { token })).preview; }
        catch (e) { await o.show({ title: 'Not linked', body: linkError(e) }); return false; }
        if (!preview) return false;
        if (preview.alreadyLinked) {
          await o.show({
            title: 'Already linked',
            body: `This game is already on ${preview.account.name}\u2019s account (ending ${preview.account.ending}).`,
          });
          return true;
        }
        const yes = await confirmScreen(preview);
        if (!yes) { await o.show({ title: 'Not linked', body: 'Nothing changed.' }); return false; }
        if (preview.needsMergeConfirm && !(await moveScreen(preview))) { await o.show({ title: 'Not linked', body: 'Nothing changed.' }); return false; }
        let r;
        try { r = await o.request('POST', '/v1/link/redeem', { token, confirm: true, mergeConfirm: !!preview.needsMergeConfirm }); }
        catch (e) {
          if (e.code === 'merge_confirm_needed' && !preview.needsMergeConfirm) {   // the other account gained points since the preview: ask the stronger question now
            const p2 = (e.body && e.body.error && e.body.error.preview) || preview;
            if (!(await moveScreen(p2))) { await o.show({ title: 'Not linked', body: 'Nothing changed.' }); return false; }
            try { r = await o.request('POST', '/v1/link/redeem', { token, confirm: true, mergeConfirm: true }); }
            catch (e2) { await o.show({ title: 'Not linked', body: linkError(e2) }); return false; }
          } else { await o.show({ title: 'Not linked', body: linkError(e) }); return false; }
        }
        o.takeSession(r);   // this phone's new key and session for the joined account
        await o.refreshMe().catch(() => {});
        await o.show({ title: 'Linked', body: `Points from ${nameOf(preview.fromApp)} and Giddy\u2019s Blinko now add up in one account.` });
        return true;
      } finally { busy = false; }
    }

    function confirmScreen(pv) {
      return new Promise(resolve => {
        let answered = false;
        const answer = v => { if (!answered) { answered = true; resolve(v); } };
        sheet.open('Link to this account?', (card, ui, close) => {
          const pair = ui.make('div', { display: 'flex', gap: '8px', margin: '0 0 10px' });
          pair.appendChild(accountBox(ui, 'Joining', pv.account)); pair.appendChild(accountBox(ui, 'This game now', pv.you));
          card.appendChild(pair);
          ui.p(
            pv.pointsMoving
              ? `Your ${num(pv.pointsMoving)} points here move into the account you join. Points from both apps then add up there.`
              : 'This game joins that account and uses its points.'
          );
          ui.p(`Only link if you made this link yourself in your own ${nameOf(pv.fromApp)}. Someone else\u2019s link would give them your points.`,
            { color: ui.P.ink, fontSize: '13px', textAlign: 'left', borderLeft: `3px solid ${ui.P.accent}`, paddingLeft: '8px' });
          if (pv.otherDevicesSignInAgain && pv.you && pv.you.hasProgress) ui.p('Other phones signed in to this game\u2019s account will need to sign in again.', { fontSize: '12px' });
          ui.button('LINK ACCOUNTS', () => { answer(true); close(); }, true);
          ui.link('Cancel', () => { answer(false); close(); });
        }, () => answer(false));
      });
    }

    function moveScreen(pv) {
      return new Promise(resolve => {
        let answered = false;
        const answer = v => { if (!answered) { answered = true; resolve(v); } };
        sheet.open(`Move ${num(pv.pointsMoving)} points?`, (card, ui, close) => {
          ui.p(`Both accounts have progress. This game\u2019s ${num(pv.pointsMoving)} points, unlocks and cards join ${pv.account.name}\u2019s account (ending ${pv.account.ending}).`);
          ui.p('Only go on if that account is yours. A wrong link can be undone by Giddy\u2019s within 7 days.', { fontSize: '13px' });
          ui.button(`MOVE ${num(pv.pointsMoving)} POINTS`, () => { answer(true); close(); }, true);
          ui.link('Cancel', () => { answer(false); close(); });
        }, () => answer(false));
      });
    }

    // ---- outgoing: the Link apps window ----

    async function sheetNow() {
      if (!sheet) { o.showCode(); return; }
      await loadNames();
      let rows = null;
      try { rows = (await o.request('GET', '/v1/me/apps')).apps || []; } catch (e) { rows = null; }
      sheet.open('Link apps', (card, ui, close) => {
        if (rows && rows.length) {
          ui.p('Linked to this account', { font: `bold 11px/1.2 ${FONT}`, letterSpacing: '0.08em', textTransform: 'uppercase', textAlign: 'left', margin: '0 0 6px' });
          const list = ui.make('ul', { listStyle: 'none', margin: '0 0 12px', padding: '0', textAlign: 'left' });
          const now = o.now ? o.now() : Date.now();
          rows.slice().sort(byUse).forEach(a => {
            const li = ui.make('li', {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '6px 8px',
              margin: '0 0 6px',
              borderRadius: '10px',
              background: 'rgba(255,255,255,0.06)',
            });
            const label = ui.make('span', { minWidth: '0', overflowWrap: 'anywhere' });
            if (isSignIn(a)) {   // also when it is this game's row (a session from before Jan 2 stood on the email row): still named by its kind
              label.appendChild(ui.make('b', { color: ui.P.ink }, signInName(a)));
              if (a.app) label.appendChild(ui.make('span', { fontSize: '12px' }, ` first used in ${a.appName || nameOf(a.app)}`));
            } else { label.appendChild(ui.make('b', { color: ui.P.ink }, nameOf(a.app))); label.appendChild(ui.make('span', { fontSize: '12px' }, ` ${device(a)}`)); }
            const seen = usedWhen(a, now);
            if (seen) label.appendChild(ui.make('span', { display: 'block', fontSize: '11px', opacity: '0.75' }, seen));
            li.appendChild(label);
            if (a.current) li.appendChild(ui.make('span', { fontSize: '12px', whiteSpace: 'nowrap' }, 'This game'));
            else if (isSignIn(a)) li.appendChild(ui.make('span', { fontSize: '12px', whiteSpace: 'nowrap' }, 'Stays'));   // same plain tag as "This game": no button
            else {
              const b = ui.make(
                'button',
                {
                  flex: 'none',
                  padding: '6px 10px',
                  borderRadius: ui.P.round ? '999px' : '8px',
                  border: `2px solid ${ui.P.accent}`,
                  background: 'transparent',
                  color: ui.P.accent,
                  font: `bold 12px/1 ${FONT}`,
                  letterSpacing: '0.06em',
                  cursor: 'pointer',
                },
                'UNLINK'
              );
              b.type = 'button'; b.setAttribute('aria-label', `Unlink ${nameOf(a.app)} (${device(a)})`);
              b.addEventListener('click', e => { e.stopPropagation(); close(true); unlink(a); });
              li.appendChild(b);
            }
            list.appendChild(li);
          });
          card.appendChild(list);
          if (rows.some(isSignIn)) ui.p('Your email sign-in stays on this account, so it always opens these points.', { fontSize: '12px' });
        } else if (rows === null) ui.p('Couldn\u2019t load the linked apps. Check your connection.', { fontSize: '13px' });
        if (rows && rows.some(a => a.app === 'trip-sheet')) ui.p('Trip Sheet is linked: its points and this game\u2019s add up in one account.', { fontSize: '12px' });   // linked already: no second LINK TRIP SHEET
        else {
          ui.button('LINK TRIP SHEET', b => { b.disabled = true; linkOut('trip-sheet').then(() => close()); }, true);
          ui.p('Opens Trip Sheet, where you confirm. Its points and this game\u2019s then add up in one account.', { fontSize: '12px' });
          if (o.joinCodes !== false) {
            ui.button('SHOW A CODE FOR TRIP SHEET', () => { close(true); joinCode('trip-sheet'); });
            ui.p('Trip Sheet on another phone or computer, or signed in with Google? Type this code there. This game and its points join that Trip Sheet account.', { fontSize: '12px' });
          }
        }
        ui.button('SHOW A SIGN-IN CODE', () => { close(true); o.showCode(); });
        ui.p('The code only signs a new phone, or an app with no points yet, in to this account.', { fontSize: '12px' });
        ui.link('Close', () => close());
      });
    }

    // ---- a join code: shown here, typed in Trip Sheet; this game's account joins the account that types it ----

    let joinWatch = null;
    /** Shows an 8-character code for `app`. While it shows, the game checks every few seconds whether it was used, then says where it went. */
    async function joinCode(app) {
      if (!sheet) return;
      if (!o.signedIn()) { await o.restore(); if (!o.signedIn() && o.startAccount) await o.startAccount(); }
      let r = null;
      try {
        r = await o.request('POST', '/v1/link/join-code', { for: app });
      } catch (e) {
        await o.show({
          title: 'Could not make a code',
          body:
            e.status === 0
              ? 'No connection. Try again when you are online.'
              : e.code === 'rate_limited'
                ? 'Too many codes in the last hour. Try again later.'
                : 'Try again in a moment.',
        });
        return;
      }
      const before = ((o.me && o.me()) || {}).profile || {};
      const until = Date.parse(r.expiresAt) || (Date.now() + 5 * 60000);
      const stop = () => { if (joinWatch) { clearInterval(joinWatch); joinWatch = null; } };
      stop();
      sheet.open(`Code for ${nameOf(app)}`, (card, ui, close) => {
        ui.p(`In ${nameOf(app)}, open Giddy\u2019s points and tap Enter a code from Giddy\u2019s Blinko, then type:`);
        const big = ui.make(
          'div',
          {
            color: ui.P.ink,
            font: 'bold 30px/1.2 ui-monospace, Menlo, Consolas, monospace',
            letterSpacing: '0.12em',
            margin: '4px 0 6px',
            userSelect: 'all',
            WebkitUserSelect: 'all',
          },
          r.code
        );
        big.setAttribute('aria-label', `Code ${r.code.split('').join(' ')}`);
        card.appendChild(big);
        const left = ui.p('', { fontSize: '12px' });
        const tick = () => {
          const s2 = Math.max(0, Math.round((until - Date.now()) / 1000));
          if (left)
            left.textContent = s2
              ? `Works once, for ${Math.floor(s2 / 60)}:${String(s2 % 60).padStart(2, '0')} more.`
              : 'This code has run out. Close and make a new one.';
          return s2;
        };
        tick();
        ui.button('COPY', b => {
          const nav = globalThis.navigator;
          if (nav && nav.clipboard && nav.clipboard.writeText)
            nav.clipboard.writeText(r.code).then(
              () => {
                b.textContent = 'COPIED';
                ui.say('Code copied');
              },
              () => ui.say('Copy it from the menu: the code is selectable.')
            );
        });
        ui.p(`Only type it in your own ${nameOf(app)}. This game and its points then join that account.`, { fontSize: '12px' });
        ui.link('Close', () => close());
        let busy = false;
        joinWatch = setInterval(async () => {
          if (!tick()) { stop(); return; }
          if (busy) return; busy = true;
          try {
            await o.refreshMe();
            const now = ((o.me && o.me()) || {}).profile || {};
            if (now.id && before.id && now.id !== before.id) {
              stop(); close(true);
              if (o.afterSignIn) o.afterSignIn();
              await o.show({
                title: `Linked to ${nameOf(app)}`,
                body: `This game is on ${now.name ? `${now.name}\u2019s` : 'that'} account now (ending ${String(now.id).slice(-4).toUpperCase()}). Points from both add up there.`,
              });
            }
          } catch (e) { /* offline for a moment: try again on the next tick */ }
          busy = false;
        }, o.joinPollMs || 4000);
      }, stop);
    }

    async function unlink(row) {
      if (isSignIn(row)) return sheetNow();   // never offered; an old list's tap changes nothing
      const what = `${nameOf(row.app)} (${device(row)})`;
      if (
        !(await o.confirm({
          title: `Unlink ${what}?`,
          body: 'It starts again as a new, empty account. Your points, unlocks and cards stay on this account.',
          ok: 'UNLINK',
          cancel: 'KEEP IT',
        }))
      )
        return sheetNow();
      try {
        await o.request('DELETE', `/v1/me/apps/${encodeURIComponent(row.id)}`);
        await o.refreshMe().catch(() => {});
        await o.show({ title: 'Unlinked', body: `${what} is no longer on this account.` });
      } catch (e) {
        await o.show({
          title: 'Not unlinked',
          body:
            e.status === 0
              ? 'No connection. Try again when you are online.'
              : e.code === 'sign_in_method'
                ? 'That is how this account signs in, so it stays on the account.'
                : 'Try again in a moment.',
        });
      }
      return sheetNow();
    }

    /** "Link Trip Sheet": a link token made for that app, opened at its web address with #link= (the token never shows, is never typed). */
    async function linkOut(app) {
      const base = (o.appsUrl || {})[app];
      if (!base) return;
      try {
        const r = await o.request('POST', '/v1/link/token', { for: app });
        if (!GB.LinkHash.isToken(r && r.token)) throw new Error('bad token');
        openUrl(base.split('#')[0] + '#link=' + encodeURIComponent(r.token));
      } catch (e) {
        await o.show({
          title: 'Could not link',
          body:
            e.status === 0
              ? 'No connection. Try again when you are online.'
              : e.code === 'rate_limited'
                ? 'Too many links in the last hour. Try again later.'
                : 'Try again in a moment.',
        });
      }
    }

    // ---- follow the host: Blinko inside Trip Sheet uses Trip Sheet's account ----

    /** Which account this game is on: { id, progress } (id null for a guest), for Trip Sheet's account_query. */
    async function account() {
      await o.restore();
      // Not signed in although this phone keeps a key: the engine didn't answer just now (offline or slow). Not a guest, so Trip Sheet
      // must not hand over a sign-in code: that would add this game to the account a second time (one more row in Link apps).
      if (!o.signedIn()) return o.hasKey && o.hasKey() ? { id: null, progress: false, unknown: true } : { id: null, progress: false };
      const m = (o.me && o.me()) || {}, p = m.profile || {}, g = m.games && m.games.blinko;
      const progress = (p.points || 0) > 0 || (m.lifetimePoints || 0) > 0 || !!(g && g.rounds) || (Array.isArray(m.unlockedIds) && m.unlockedIds.length > 0);
      return { id: p.id || null, progress };
    }

    /** Trip Sheet's sign-in code: this game joins Trip Sheet's account with nothing to type. Never replaces a game account that has points. */
    async function signIn(code) {
      code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length !== 6) return { ok: false, reason: 'bad_code' };
      await o.restore();
      const before = await account();
      if (before.unknown) return { ok: false, reason: 'offline' };          // a saved key the engine couldn't check: never redeem on top of it
      if (before.progress) return { ok: false, reason: 'has_progress' };   // Trip Sheet then sends a link token: the player confirms
      try { o.takeSession(await o.request('POST', '/v1/link/redeem', { code })); }
      catch (e) { return { ok: false, reason: e.code === 'code_signs_in_only' ? 'has_progress' : e.status === 0 ? 'offline' : 'refused' }; }
      if (o.afterSignIn) o.afterSignIn();
      await o.refreshMe().catch(() => {});
      return { ok: true, reason: null };
    }

    if (o.followHost !== false && GB.LinkHash) GB.LinkHash.host = { account, signIn };

    return { accept, sheet: sheetNow, linkOut, unlink, account, signIn, joinCode, _linkError: linkError };
  }

  GB.LinkFlow = { create, domSheet, linkError };
})(globalThis.GBlinko = globalThis.GBlinko || {});
