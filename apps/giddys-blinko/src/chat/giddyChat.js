/**
 * Ask Giddy: a small help chat. A plug-in module with no game parts and no libraries, so the website can use the same file for its
 * "Ask Giddy" button: it draws its own panel in plain HTML and takes its colours from CSS variables.
 *
 *   const chat = GiddyChat.create({ url, enabled, title, colours });   // colours: optional { bg, card, ink, mut, line, acc, onAcc } (the game passes its theme)
 *   chat.open(); chat.close(); chat.isOpen;
 *   GiddyChat.mount({ page }).open();   // the website: same panel, team 2's address by default
 *
 * Colours: each part reads --gc-* first, then the page's own Liquidity variables (--card, --ink, --mut, --line, --acc, --accInk, --bg), then
 * Blinko's gold on purple. A site page that already sets the Liquidity variables needs nothing more; the game sets --gc-* from its theme.
 *
 * The server (team 2's assistant, POST {url}): { message (500 characters at most), sessionId } -> { success, reply (plain text), links: [{ label, url }] }.
 * sessionId is made once per visit and kept in sessionStorage. Replies are shown as plain text (never as HTML); links only when they are https.
 * When the chat is switched off (enabled false, no url) or the server does not answer, the panel says so kindly instead of failing.
 *
 * The panel is a modal sheet: the page behind it does not scroll, it fades and rises in and goes back the same way (the drawers' shade time),
 * Escape or the close button shuts it, Enter sends.
 */
(function (root) {
  'use strict';

  const MAX_CHARS = 500;
  const SESSION_KEY = 'giddy-chat.session';
  const WAIT_MS = 20000;   // give the assistant this long, then say it did not answer
  const FADE_MS = 340, CURVE = 'ease';   // the drawers' shade time and curve (GB.Drawer.SPEC.SHADE_MS), so it opens like the rest
  const WORDS = {
    title: 'Ask Giddy',
    hello: "Hi, I'm Giddy. Ask me about the game, points or your account.",
    placeholder: 'Ask a question',
    send: 'ENTER',
    close: 'Close',
    thinking: 'Giddy is thinking\u2026',
    off: "Chat isn't switched on yet. Check back soon. The Help pages have the basics in the meantime.",
    failed: "Giddy couldn't answer just now. Check your connection and try again in a moment.",
    tooLong: `Please keep it to ${MAX_CHARS} characters.`,
  };

  // ---- the parts that need no page (and are tested in Node) ----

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
   * One question to the server. Resolves { reply, links } or { off: true } (switched off) or rejects (no answer).
   * The text is trimmed and checked here too, so the server never gets an empty or over-long message.
   */
  async function ask({ url, enabled, fetch: doFetch, message, sessionId: sid }) {
    const text = String(message || '').trim();
    if (!text) throw Object.assign(new Error('empty'), { code: 'empty' });
    if (text.length > MAX_CHARS) throw Object.assign(new Error('too long'), { code: 'too_long' });
    if (!enabled || !url || !doFetch) return { off: true };
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), WAIT_MS) : null;
    let res;
    try { res = await doFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text, sessionId: sid }), signal: ctrl ? ctrl.signal : undefined }); }
    finally { if (timer) clearTimeout(timer); }
    if (res.status === 404 || res.status === 403 || res.status === 503) return { off: true };   // the route is there only once team 2 switches it on
    let body = null;
    try { body = await res.json(); } catch (e) { body = null; }
    if (!res.ok || !body || body.success === false || typeof body.reply !== 'string') {
      if (body && body.error && /disabled|not enabled|off/i.test(String(body.error.code || body.error.message || body.error))) return { off: true };
      throw Object.assign(new Error('no answer'), { status: res.status });
    }
    return { reply: body.reply, links: cleanLinks(body.links) };
  }

  // ---- the panel ----

  const CSS = `
.gc-shade{position:fixed;inset:0;z-index:45;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity ${FADE_MS}ms ${CURVE};
  padding:max(12px,env(safe-area-inset-top,0px)) max(12px,env(safe-area-inset-right,0px)) max(12px,env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px));box-sizing:border-box}
.gc-shade.gc-on{opacity:1}
.gc-sheet{width:100%;max-width:420px;height:min(560px,78vh);display:flex;flex-direction:column;box-sizing:border-box;border-radius:16px;overflow:hidden;
  background:var(--gc-card,var(--card,#1a0f33));color:var(--gc-ink,var(--ink,#fff));border:2px solid var(--gc-acc,var(--acc,#f5c542));
  font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;transform:translateY(24px);transition:transform ${FADE_MS}ms ${CURVE}}
.gc-on .gc-sheet{transform:none}
.gc-head{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid var(--gc-line,var(--line,#f5c542))}
.gc-title{font-weight:800;font-size:17px;color:var(--gc-acc,var(--acc,#f5c542))}
.gc-x{background:none;border:0;color:var(--gc-mut,var(--mut,#d8d0ee));font-size:22px;line-height:1;padding:4px 8px;cursor:pointer}
.gc-list{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}
.gc-b{max-width:84%;padding:8px 12px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word}
.gc-giddy{align-self:flex-start;background:var(--gc-bg,var(--bg,#120a24));color:var(--gc-ink,var(--ink,#fff));border-bottom-left-radius:4px}
.gc-me{align-self:flex-end;background:var(--gc-acc,var(--acc,#f5c542));color:var(--gc-on-acc,var(--accInk,#1a0f33));border-bottom-right-radius:4px}
.gc-note{color:var(--gc-mut,var(--mut,#d8d0ee));font-style:italic}
.gc-links{display:flex;flex-direction:column;gap:4px;margin-top:6px}
.gc-links a{color:var(--gc-acc,var(--acc,#f5c542));font-weight:700}
.gc-foot{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--gc-line,var(--line,#f5c542))}
.gc-in{flex:1;min-width:0;padding:10px 12px;border-radius:999px;border:2px solid var(--gc-acc,var(--acc,#f5c542));background:var(--gc-bg,var(--bg,#120a24));
  color:var(--gc-ink,var(--ink,#fff));font:16px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.gc-go{padding:10px 16px;border-radius:999px;border:2px solid var(--gc-acc,var(--acc,#f5c542));background:var(--gc-acc,var(--acc,#f5c542));
  color:var(--gc-on-acc,var(--accInk,#1a0f33));font:bold 14px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.06em;cursor:pointer}
.gc-go:disabled{opacity:.5;cursor:default}
@media (prefers-reduced-motion:reduce){.gc-shade,.gc-sheet{transition:none}}`;

  function create(opts) {
    opts = opts || {};
    const doc = opts.document || root.document;
    const words = Object.assign({}, WORDS, opts.words || {});
    const doFetch = opts.fetch || (typeof root.fetch === 'function' ? root.fetch.bind(root) : null);
    let store = null;
    try { store = opts.storage || root.sessionStorage || null; } catch (e) { store = null; }
    let shade = null, list = null, input = null, go = null, busy = false, lastFocus = null, oldOverflow = '';
    const state = { open: false, said: [] };   // said: what the panel showed this visit ({ who, text, links }), so it opens again where it was

    function el(tag, cls, text) { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

    function styleOnce() {
      if (doc.getElementById('giddy-chat-css')) return;
      const s = el('style'); s.id = 'giddy-chat-css'; s.textContent = CSS; doc.head.appendChild(s);
    }

    /** The colours the host passed (the game's theme), as --gc-* on the panel; nothing set = the page's own variables. */
    function paint() {
      const c = typeof opts.colours === 'function' ? opts.colours() : opts.colours;
      if (!c || !shade) return;
      const map = { bg: '--gc-bg', card: '--gc-card', ink: '--gc-ink', mut: '--gc-mut', line: '--gc-line', acc: '--gc-acc', onAcc: '--gc-on-acc' };
      Object.keys(map).forEach(k => { if (typeof c[k] === 'string') shade.style.setProperty(map[k], c[k]); });
    }

    function bubble(item) {
      const b = el('div', 'gc-b ' + (item.who === 'me' ? 'gc-me' : 'gc-giddy') + (item.note ? ' gc-note' : ''), item.text);
      if (item.links && item.links.length) {
        const box = el('div', 'gc-links');
        item.links.forEach(l => { const a = el('a', null, l.label); a.href = l.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; box.appendChild(a); });
        b.appendChild(box);
      }
      list.appendChild(b);
      list.scrollTop = list.scrollHeight;
      return b;
    }

    function say(item) { state.said.push(item); if (list) bubble(item); }

    function build() {
      styleOnce();
      shade = el('div', 'gc-shade');
      shade.setAttribute('role', 'dialog'); shade.setAttribute('aria-modal', 'true'); shade.setAttribute('aria-label', words.title);
      const sheet = el('div', 'gc-sheet'), head = el('div', 'gc-head'), x = el('button', 'gc-x', '\u00d7');
      x.type = 'button'; x.setAttribute('aria-label', words.close); x.addEventListener('click', close);
      head.appendChild(el('div', 'gc-title', words.title)); head.appendChild(x);
      list = el('div', 'gc-list'); list.setAttribute('aria-live', 'polite');
      const foot = el('form', 'gc-foot');
      input = el('input', 'gc-in'); input.type = 'text'; input.maxLength = MAX_CHARS; input.placeholder = words.placeholder; input.autocomplete = 'off'; input.setAttribute('aria-label', words.placeholder);
      go = el('button', 'gc-go', words.send); go.type = 'submit';
      foot.appendChild(input); foot.appendChild(go);
      foot.addEventListener('submit', e => { e.preventDefault(); send(input.value); });
      sheet.appendChild(head); sheet.appendChild(list); sheet.appendChild(foot); shade.appendChild(sheet);
      shade.addEventListener('click', e => { if (e.target === shade) close(); });   // a tap on the shade closes, as with the drawers
      ['pointerdown', 'touchstart', 'mousedown', 'wheel'].forEach(t => shade.addEventListener(t, e => e.stopPropagation()));   // the page under it gets no touches
      shade.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') close(); });   // typing never reaches the page's own keys
      if (!state.said.length) state.said.push({ who: 'giddy', text: words.hello });
      state.said.forEach(bubble);
    }

    function open() {
      if (state.open || !doc || !doc.body) return;
      state.open = true;
      lastFocus = doc.activeElement;
      build(); paint();
      oldOverflow = doc.body.style.overflow; doc.body.style.overflow = 'hidden';   // the page behind does not scroll while the chat is up
      doc.body.appendChild(shade);
      void shade.offsetWidth;   // the starting look is drawn first, so the change animates
      shade.classList.add('gc-on');
      if (input) input.focus();
      if (typeof opts.onOpen === 'function') opts.onOpen();
    }

    function close() {
      if (!state.open) return;
      state.open = false;
      const gone = shade;
      gone.classList.remove('gc-on');   // fades and sinks back the way it came
      setTimeout(() => { if (gone.parentNode) gone.parentNode.removeChild(gone); }, FADE_MS + 40);
      doc.body.style.overflow = oldOverflow;
      shade = null; list = null; input = null; go = null;
      if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) { /* gone */ } }
      if (typeof opts.onClose === 'function') opts.onClose();
    }

    async function send(text) {
      text = String(text || '').trim();
      if (busy || !text) return;
      if (text.length > MAX_CHARS) { say({ who: 'giddy', text: words.tooLong, note: true }); return; }
      busy = true;
      if (input) input.value = '';
      if (go) go.disabled = true;
      say({ who: 'me', text });
      const wait = list ? bubble({ who: 'giddy', text: words.thinking, note: true }) : null;
      let item;
      try {
        const r = await ask({ url: opts.url, enabled: opts.enabled !== false, fetch: doFetch, message: text, sessionId: sessionId(store, opts.rand) });
        item = r.off ? { who: 'giddy', text: words.off, note: true } : { who: 'giddy', text: r.reply, links: r.links };
      } catch (e) {
        // No answer at all while the phone is online: most likely the route is not switched on yet (it answers nothing until then), so say that kindly.
        const online = !(root.navigator && root.navigator.onLine === false);
        item = { who: 'giddy', text: e && e.status === undefined && online ? words.off : words.failed, note: true };
      }
      if (wait && wait.parentNode) wait.parentNode.removeChild(wait);
      say(item);
      busy = false;
      if (go) go.disabled = false;
      if (input) input.focus();
      return item;
    }

    return { open, close, send, get isOpen() { return state.open; }, get said() { return state.said.slice(); } };
  }

  /** The address of team 2's assistant (giddy-key-swaps). The game passes its own from CONFIG.chat.url; a site page can leave it out. */
  const DEFAULT_URL = 'https://giddy-key-swaps-production.up.railway.app/api/chat';

  /**
   * For the website's "Ask Giddy" button (the shape the site channel asked for): mount(options) -> { open() }, with the default address.
   * A page loads this file with a script tag or `await import('/apps/giddys-blinko/src/chat/giddyChat.js')`, then GiddyChat.mount({ page }).open().
   */
  function mount(opts) { return create(Object.assign({ url: DEFAULT_URL }, opts || {})); }

  const GiddyChat = { create, mount, ask, cleanLinks, sessionId, newSessionId, WORDS, MAX_CHARS, DEFAULT_URL };
  root.GiddyChat = GiddyChat;
  if (root.GBlinko) root.GBlinko.GiddyChat = GiddyChat;
})(globalThis);
