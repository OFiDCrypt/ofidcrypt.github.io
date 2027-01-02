/**
 * Ask Giddy, the shared part: what every Ask Giddy panel needs and nothing about how it looks. No game parts, no page, no libraries.
 * Each place draws its own panel on top of it, in its own design:
 *   - Giddy's Blinko: the left side drawer (src/view/chatScreen.js, GB.ChatScreen, the game's drawers and theme).
 *   - The website: its own panel that slides up out of the lower nav, Trip Sheet style (the site channel's liquidity/chat/site-panel.js),
 *     which imports this file for its side effect: import "/apps/giddys-blinko/src/chat/chatCore.js"; then new GiddyChatCore.Conversation({ ... }).
 *
 *   const talk = new GiddyChatCore.Conversation({ url, enabled, words, onChange });   // onChange(items) after every change
 *   talk.items;               // [{ who: 'giddy' | 'me', text, links: [{ label, url }], note }] the greeting first; a note is Giddy's own line (thinking, off, failed)
 *   await talk.send(text);    // shows the question, a thinking line, then the answer; resolves the answer (null when nothing was sent)
 *   GiddyChatCore.typed(text, ms);   // how much of Giddy's answer shows ms after it starts typing (typingMs(text) for all of it)
 *   GiddyChatCore.watchKeyboard({ bottom, onLift });   // a phone keyboard over the page: how far to lift the panel so its text box stays in view
 *
 * The server (team 2's assistant, POST url): { message (500 characters at most), sessionId, place, turnstileToken? } -> { success, reply (plain text),
 * links: [{ label, url }] }. When GET <url>/config says turnstile.required, each question first gets a token from the removable human-check plug-in
 * (src/chat/turnstile.js, globalThis.GiddyTurnstile); without that, nothing about it runs. The chat's address is one value (the game's CONFIG.chat.url).
 * sessionId is made once per visit and kept in sessionStorage. Replies are plain text (a panel never shows them as HTML); links only when https.
 * When the chat is switched off (enabled false, no url, or team 2's route is off) or the server does not answer, the conversation says so kindly.
 * Loaded by a script tag (the game) or as an import for its side effect (the site's module): either way it sets globalThis.GiddyChatCore.
 */
(function (root) {
  'use strict';

  const MAX_CHARS = 500;
  const MIN_THINK_MS = 900;   // Giddy's typing dots show at least this long before any reply comes in (opts.minThinkMs to change it)
  const SESSION_KEY = 'giddy-chat.session';
  const WAIT_MS = 20000;   // give the assistant this long, then say it did not answer
  /** The address of team 2's assistant (giddy-key-swaps). The game passes its own from CONFIG.chat.url; the site can leave it out. */
  const DEFAULT_URL = 'https://api.giddys.ca/api/chat';

  /** The words every panel shows (a panel may change any of them with `words`). */
  const WORDS = {
    title: 'Ask Giddy',
    hello: "Hi, I'm Giddy. Ask me about the game, points or your account.",
    placeholder: 'Ask a question',
    send: 'ENTER',
    ask: 'ASK A QUESTION',
    asking: 'ASKING',   // the ask button while the cursor is in the text box, with three jumping dots after it
    close: 'Close',
    thinking: 'Giddy is thinking\u2026',
    off: "Chat isn't switched on yet. Check back soon. The Help pages have the basics in the meantime.",
    resting: "Giddy is resting for today. Check back tomorrow. The Help pages have the basics in the meantime.",   // only when the server's own daily-limit answer has no words of its own
    busy: "Giddy is still on your last question. One at a time, please.",   // the server is answering another question from this visitor (code busy)
    slowDown: "That's a lot of questions at once. Slow down a little and try again in a minute.",   // the server's per-minute limit (429 with no code)
    tryShortly: "Giddy can't check questions just now. Try again shortly.",   // the human check could not run (503 check_unavailable, or no token came)
    failed: "Giddy couldn't answer just now. Check your connection and try again in a moment.",
    tooLong: `Please keep it to ${MAX_CHARS} characters.`,
    online: 'Online',     // the heading tab over the text box: Giddy's chat service is on and answering (green dot)
    offline: 'Offline',   // it is off, cannot be reached, or the phone has no signal (grey dot)
  };

  /** A random id for this visit: 24 letters and digits. */
  function newSessionId(rand) {
    const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let bytes;
    if (rand) bytes = rand(24);
    else if (root.crypto && root.crypto.getRandomValues) bytes = root.crypto.getRandomValues(new Uint8Array(24));
    else bytes = Array.from({ length: 24 }, () => Math.floor(Math.random() * 256));
    return Array.from(bytes, b => abc[b % abc.length]).join('');
  }

  /** The id kept for this visit (sessionStorage), made the first time. */
  function sessionId(store, rand) {
    try { const had = store && store.getItem(SESSION_KEY); if (had && /^[A-Za-z0-9_-]{8,64}$/.test(had)) return had; } catch (e) { /* no storage: a new id each time */ }
    const id = newSessionId(rand);
    try { if (store) store.setItem(SESSION_KEY, id); } catch (e) { /* kept for this page only */ }
    return id;
  }

  /** Only https links with a label, at most 5. */
  function cleanLinks(links) {
    return (Array.isArray(links) ? links : []).filter(l => l && typeof l.url === 'string' && /^https:\/\//i.test(l.url))
      .slice(0, 5).map(l => ({ label: String(l.label || l.url).slice(0, 80), url: l.url }));
  }

  /**
   * Is Giddy's chat service on? A GET of the chat route's /config (team 2's server, giddy-key-swaps: { success, open, ... }), never a question,
   * so it spends no message and counts against no daily limit. 'online' only when it answers open: true; anything else is 'offline' (switched
   * off, not deployed yet, unreachable, too slow, or the phone has no signal). Tokin, Dec 23: the heading's dot becomes this service light.
   */
  async function serviceStatus({ url, enabled, fetch: doFetch, timeoutMs = 6000, onConfig }) {
    if (!enabled || !url || !doFetch || (root.navigator && root.navigator.onLine === false)) return 'offline';
    let clock = null;
    try {
      const timer = new Promise((_, reject) => { clock = (root.setTimeout || setTimeout)(() => reject(new Error('timeout')), timeoutMs); });
      const res = await Promise.race([doFetch(`${String(url).replace(/\/+$/, '')}/config`, { method: 'GET', cache: 'no-store' }), timer]);
      if (!res || !res.ok) return 'offline';
      const body = await res.json();
      if (onConfig && body) onConfig(body);   // the rest of the answer (turnstile: { required, siteKey, action }) for the conversation
      return body && body.open === true ? 'online' : 'offline';
    } catch (e) { return 'offline'; } finally { if (clock !== null) (root.clearTimeout || clearTimeout)(clock); }
  }

  /** A short plain line from the server (its own "resting for today" words), or null. */
  function serverWords(body) {
    const pick = [body && body.reply, body && body.message, body && body.error && body.error.message, body && typeof body.error === 'string' ? body.error : null]
      .find(v => typeof v === 'string' && v.trim() && !/^[a-z0-9_]+$/.test(v.trim()));
    return pick ? pick.trim().slice(0, 300) : null;
  }

  /**
   * One question to the server. Resolves { reply, links }, { off: true } (switched off), { limit: true, kind, text } or rejects (no answer).
   * Team 2's server (giddy-key-swaps, Dec 23) answers a limit with 429 and { success: false, error, message, code }: code 'daily_limit' (50 a day
   * per visitor across Blinko and the site, 300 a day in all, the shared spend cap; its message says which, so text = that message) is kind
   * 'daily'; code 'busy' (one question at a time) is kind 'busy'; no code is the 6-a-minute limit, kind 'pace'. Each panel shows its own words
   * for busy and pace. Human check (when the config asks for it): 403 code 'check_failed' resolves { check: 'failed' } (the conversation gets a new
   * token and sends once more), 503 'check_unavailable' { check: 'unavailable' }, 403 'wrong_address' { check: 'wrong_address' } (the chat has
   * moved: CONFIG.chat.url must change). None of these reads as "switched off".
   * The text is trimmed and checked here too, so the server never gets an empty or over-long message. place says which app asked (the game's, the
   * site's own value), so the server answers about that app; each app's panel supplies it, the core never assumes one.
   */
  async function ask({ url, enabled, fetch: doFetch, message, sessionId: sid, place, turnstileToken }) {
    const text = String(message || '').trim();
    if (!text) throw Object.assign(new Error('empty'), { code: 'empty' });
    if (text.length > MAX_CHARS) throw Object.assign(new Error('too long'), { code: 'too_long' });
    if (!enabled || !url || !doFetch) return { off: true };
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), WAIT_MS) : null;
    let res;
    try {
      res = await doFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          Object.assign(
            { message: text, sessionId: sid },
            place ? { place: String(place) } : {},
            turnstileToken ? { turnstileToken: String(turnstileToken) } : {}
          )
        ),
        signal: ctrl ? ctrl.signal : undefined,
      });
    } finally {
      if (timer) clearTimeout(timer);
    }
    let body = null;
    try { body = await res.json(); } catch (e) { body = null; }
    const code = String((body && (body.code || (body.error && typeof body.error === 'object' ? body.error.code : ''))) || '');
    const check = { check_failed: 'failed', check_unavailable: 'unavailable', wrong_address: 'wrong_address' }[code.toLowerCase()];
    if (check) return { check };
    if (res.status === 404 || res.status === 403 || res.status === 503) return { off: true };   // the route is there only once team 2 switches it on
    if (/^busy$/i.test(code)) return { limit: true, kind: 'busy', text: null };
    if (/daily|limit|resting|quota|cap/i.test(code) || (body && body.limited === true)) return { limit: true, kind: 'daily', text: serverWords(body) };
    if (res.status === 429) return { limit: true, kind: 'pace', text: null };
    if (!res.ok || !body || body.success === false || typeof body.reply !== 'string') {
      if (body && body.error && /disabled|not enabled|off/i.test(String(body.error.code || body.error.message || body.error))) return { off: true };
      throw Object.assign(new Error('no answer'), { status: res.status });
    }
    return { reply: body.reply, links: cleanLinks(body.links) };
  }

  /**
   * One conversation: the greeting, what was asked and answered this visit, and while waiting, Giddy's thinking line. A panel shows `items` and
   * calls send(); it is told of every change through onChange. One question at a time.
   */
  class Conversation {
    constructor(opts = {}) {
      this.opts = opts;
      this.words = Object.assign({}, WORDS, opts.words || {});
      this.fetch = opts.fetch || (typeof root.fetch === 'function' ? root.fetch.bind(root) : null);
      try { this.store = opts.storage || root.sessionStorage || null; } catch (e) { this.store = null; }
      this.said = [];
      this.busy = false;
      this.service = 'offline';   // Giddy's chat service, as last checked (serviceStatus): grey until it says otherwise
      this.onChange = typeof opts.onChange === 'function' ? opts.onChange : null;
      this.onService = typeof opts.onService === 'function' ? opts.onService : null;
    }

    /** Ask the service whether it is on (no question sent); onService(state) when the answer changes it. Resolves 'online' | 'offline'. */
    async checkService() {
      const run = this.serviceRun = (this.serviceRun || 0) + 1;
      const state = await serviceStatus({ url: this.opts.url, enabled: this.opts.enabled !== false, fetch: this.fetch, timeoutMs: this.opts.serviceTimeoutMs,
        onConfig: body => { this.config = body; } });
      if (run === this.serviceRun) this.setService(state);
      return state;
    }

    setService(state) {
      if (state !== 'online' && state !== 'offline') return;
      const was = this.service;
      this.service = state;
      if (was !== state && this.onService) this.onService(state);
    }

    /** What a panel shows, top to bottom. */
    get items() {
      const list = [{ who: 'giddy', text: this.words.hello }, ...this.said];
      if (this.busy) list.push({ who: 'giddy', text: this.words.thinking, note: true, thinking: true });
      return list;
    }

    changed() { if (this.onChange) this.onChange(this.items); }

    /**
     * REPORT under one of Giddy's answers (Dec 30, the game's family version: Google Play's AI-Generated Content policy asks for in-app
     * reporting). Sends that answer and the question just before it to the server (POST <url>/report, giddy-key-swaps chatReports.js),
     * nothing else. Marks the item reported: true, or reportFailed: true to show TRY AGAIN. Resolves true once the server kept it.
     */
    async report(item) {
      if (!item || item.who !== 'giddy' || item.note || item.reported || !this.fetch || !this.opts.url) return false;
      const i = this.said.indexOf(item);
      const asked = this.said.slice(0, Math.max(0, i)).reverse().find(x => x.who === 'me');
      const body = { sessionId: sessionId(this.store, this.opts.rand), place: this.opts.place || 'site', question: asked ? asked.text : '', answer: String(item.text || '') };
      let ok = false;
      try {
        const res = await this.fetch(`${String(this.opts.url).replace(/\/+$/, '')}/report`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        ok = !!(res && res.ok);
      } catch (e) { ok = false; }
      item.reported = ok; item.reportFailed = !ok;
      this.changed();
      return ok;
    }

    /** The human check the server asks for (its config's turnstile, required true), or null: then no token is sent and the plug-in never loads. */
    async humanCheck() {
      // a panel checks the service when it opens; if no answer came yet, read the config once more, quietly (the dot is left as it is)
      if (this.config === undefined && this.opts.enabled !== false) {
        await serviceStatus({ url: this.opts.url, enabled: true, fetch: this.fetch, timeoutMs: this.opts.serviceTimeoutMs, onConfig: body => { this.config = body; } });
      }
      const t = this.config && this.config.turnstile;
      return t && t.required === true && t.siteKey ? { siteKey: String(t.siteKey), action: String(t.action || 'ask-giddy') } : null;
    }

    /** One question, with a fresh token when the server asks for one; a failed check gets one new token and one more try. */
    async askChecked(text) {
      const plain = { url: this.opts.url, enabled: this.opts.enabled !== false, fetch: this.fetch, message: text, sessionId: sessionId(this.store, this.opts.rand), place: this.opts.place };
      const need = await this.humanCheck();
      if (!need) return ask(plain);
      const guard = this.opts.turnstile || root.GiddyTurnstile;
      // no plug-in here: a panel may add the token in its own fetch (the site's guardedFetch does), so the question goes as it is; a refused
      // check then reads as "try again shortly", never "off"
      if (!guard || typeof guard.token !== 'function') { const r = await ask(plain); return r.check === 'failed' ? { check: 'unavailable' } : r; }
      let r = { check: 'failed' };
      for (let tries = 0; tries < 2 && r.check === 'failed'; tries++) {
        let token;
        try { token = await guard.token(need); } catch (e) { return { check: 'unavailable' }; }
        try { r = await ask(Object.assign({ turnstileToken: token }, plain)); } finally { if (guard.reset) guard.reset(); }   // one token per question
      }
      return r.check === 'failed' ? { check: 'unavailable' } : r;
    }

    /** Ask one question. Resolves Giddy's answer (or the kind line that replaces it), or null when there was nothing to send or a question is still out. */
    async send(text) {
      text = String(text || '').trim();
      if (this.busy || !text) return null;
      if (text.length > MAX_CHARS) { const note = { who: 'giddy', text: this.words.tooLong, note: true }; this.said.push(note); this.changed(); return note; }
      this.busy = true;
      this.said.push({ who: 'me', text });
      this.changed();
      const started = Date.now();
      let item;
      try {
        const r = await this.askChecked(text);
        // the service is on, just pausing: the dot stays as it is
        if (r.check) item = { who: 'giddy', text: r.check === 'wrong_address' ? this.words.failed : this.words.tryShortly, note: true };
        else if (r.limit) item = { who: 'giddy', text: r.kind === 'busy' ? this.words.busy : r.kind === 'pace' ? this.words.slowDown : (r.text || this.words.resting), note: true };
        else {
          item = r.off ? { who: 'giddy', text: this.words.off, note: true } : { who: 'giddy', text: r.reply, links: r.links };
          this.setService(r.off ? 'offline' : 'online');   // a question's own answer says it too, at no extra cost
        }
      } catch (e) {
        // No answer at all while the device is online: most likely the route is not switched on yet (it answers nothing until then), so say that kindly.
        const online = !(root.navigator && root.navigator.onLine === false);
        item = { who: 'giddy', text: e && e.status === undefined && online ? this.words.off : this.words.failed, note: true };
      }
      // Giddy's dots show for at least minThinkMs (a quick "not switched on yet" would otherwise flash past), then every reply, a note too, comes in
      // the same way: `at` says when, so a panel types it out once
      const wait = (this.opts.minThinkMs === undefined ? MIN_THINK_MS : this.opts.minThinkMs) - (Date.now() - started);
      if (wait > 0) await new Promise(r => (root.setTimeout || setTimeout)(r, wait));
      item.at = Date.now();
      this.busy = false;
      this.said.push(item);
      this.changed();
      return item;
    }
  }

  /**
   * The phone's keyboard, for any Ask Giddy panel with a text box near the bottom of the screen. An iPhone, and Chrome on Android, keep the page
   * as it is and lay the keyboard over it, so the box would be hidden; some installed apps shrink the page instead. This watches the part of the page
   * that can be seen (visualViewport: its height and how far the browser has scrolled it, so the browser's own bars count the same in a browser and
   * an installed app) and says how far the panel has to move up so `bottom()` (page pixels, measured without any lift, read again each time) sits
   * `margin` above the keyboard: onLift(px, view), 0 when nothing is covered, so a panel can always use it. view = { top, keyboard, open }: how far
   * the browser has scrolled what can be seen down the page, how much shorter it is than the page, and whether a keyboard is up. It looks again a
   * moment later too, since the page can move after the keyboard does. stop() ends it and brings the lift back to 0.
   */
  const QUIET_MS = 90, SETTLE_MS = 400;   // a keyboard has finished moving once the page has not reported a change for QUIET_MS (or SETTLE_MS has gone by)
  const KEYBOARD_PX = 120;   // what can be seen is this much shorter than the page: a keyboard is up

  function watchKeyboard({ bottom, onLift, margin = 8, win = root } = {}) {
    const vv = win && win.visualViewport;
    let lift = 0, live = true, last = '';
    const check = () => {
      if (!live || !vv) return lift;
      const seen = vv.offsetTop + vv.height, next = Math.max(0, Math.round(bottom() + margin - seen));
      // a keyboard is up when what can be seen is much shorter than the page (iPhone, most Android browsers), or, where the page itself shrinks with
      // the keyboard (some installed apps), much shorter than the screen
      const keyboard = Math.max(0, Math.round((win.innerHeight || vv.height) - vv.height)), sh = (win.screen && win.screen.height) || 0;
      const view = { top: Math.round(vv.offsetTop), keyboard, open: keyboard > KEYBOARD_PX || (sh > 0 && sh - vv.height > sh * 0.3) }, key = next + ',' + view.top + ',' + view.open;
      if (key !== last) { last = key; lift = next; if (onLift) onLift(lift, view); }
      return lift;
    };
    // A keyboard opens over a few hundred milliseconds and the page reports each step. Acting on every step moved the panel in jumps (Tokin, Dec 23:
    // "one motion"), so wait until the reports stop (QUIET_MS, at most SETTLE_MS) and move once; look once more a little later, since the page can
    // still move after the keyboard has (the browser's bars, the game fitting itself again).
    let quiet = null, first = 0;
    const settle = () => {
      if (!win.setTimeout) { check(); return; }
      const now = Date.now();
      if (!quiet) first = now;
      if (quiet && win.clearTimeout) win.clearTimeout(quiet);
      const wait = Math.max(0, Math.min(QUIET_MS, SETTLE_MS - (now - first)));
      quiet = win.setTimeout(() => { quiet = null; check(); win.setTimeout(check, 650); }, wait);
    };
    if (vv) { vv.addEventListener('resize', settle); vv.addEventListener('scroll', settle); }
    check();
    return {
      check,
      get lift() { return lift; },
      stop() {
        if (!live) return;
        live = false;
        if (vv) { vv.removeEventListener('resize', settle); vv.removeEventListener('scroll', settle); }
        if (lift) { lift = 0; if (onLift) onLift(0, { top: 0, keyboard: 0, open: false }); }
      },
    };
  }

  /**
   * Giddy's answer typing itself out, the same pace on every panel (Tokin, Dec 23: "moderate speed like a typewriter"): TYPE_CPS characters a second,
   * a long answer sped up so it never takes more than TYPE_MAX_MS. typed(text, ms) = how many characters show `ms` after it starts; typingMs(text)
   * = how long the whole of it takes.
   */
  const TYPE_CPS = 45, TYPE_MAX_MS = 3500;
  // How lines move when the chat changes, the same on every panel: a new line eases in (fading up from risePx below over enterMs) and the lines
  // already there glide to their new places over moveMs.
  const MOTION = { enterMs: 260, risePx: 8, moveMs: 260 };
  function typingMs(text) { return Math.min(TYPE_MAX_MS, Math.round(String(text || '').length / TYPE_CPS * 1000)); }
  function typed(text, ms) {
    const n = String(text || '').length, all = typingMs(text);
    return all <= 0 || ms >= all ? n : Math.max(0, Math.min(n, Math.floor(n * ms / all)));
  }

  const GiddyChatCore = {
    Conversation,
    ask,
    serviceStatus,
    serverWords,
    cleanLinks,
    sessionId,
    newSessionId,
    watchKeyboard,
    typed,
    typingMs,
    TYPE_CPS,
    TYPE_MAX_MS,
    MOTION,
    WORDS,
    MAX_CHARS,
    DEFAULT_URL,
  };
  root.GiddyChatCore = GiddyChatCore;
  if (root.GBlinko) root.GBlinko.ChatCore = GiddyChatCore;
})(globalThis);
