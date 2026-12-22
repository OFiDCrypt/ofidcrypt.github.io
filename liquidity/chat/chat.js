/* Ask Giddy on the website: the sheet that slides up out of the lower nav (Trip Sheet's section panels), for the nav's Ask Giddy button
   (liquidity/ask-giddy.js). The website's look; the site channel may restyle it here.
   What it says and asks comes from the shared core, the same one Giddy's Blinko draws in its side drawer:
   apps/giddys-blinko/src/chat/chatCore.js (GiddyChatCore: the server call, the visit id, the conversation, the off and failed lines).

     import { mount } from "/liquidity/chat/chat.js";
     const chat = mount({ anchor: document.querySelector(".tabs"), page: location.pathname });
     chat.open(); chat.close(); chat.isOpen();

   The sheet (Trip Sheet's #kcLook / .sbx): it comes up from behind the top edge of `anchor` (the lower nav), sitting in from each side by the
   nav's corner radius so its edges meet where the nav's curve starts, with a 2 px --line border and no bottom edge, top corners 18, and the short
   accent line across its top. It slides up in .34s cubic-bezier(.2,.8,.2,1) and goes back down the same way; the shade above it darkens and
   blurs in .3s. Page scrolling is locked while it is up. Escape, the close button or a tap on the shade close it. With no anchor it rises
   from the bottom of the window, 18 px in from each side.
   Colours: --gq-* first, then the site's own variables (--bar, --ink, --ink-muted, --line, --brand), then Giddy's gold on purple. */
import "../../apps/giddys-blinko/src/chat/chatCore.js";

const Core = globalThis.GiddyChatCore;
const SLIDE = ".34s cubic-bezier(.2,.8,.2,1)";   // Trip Sheet's sheets, both ways
const SLIDE_MS = 340, SHADE = ".3s ease";
const INSET = 18;   // Trip Sheet: calc(100% - 36px), the nav's corner radius on each side

const CSS = `
.gq-wrap{position:fixed;left:0;right:0;top:0;z-index:30;overflow:hidden;display:flex;align-items:flex-end;justify-content:center;
  background:rgba(0,0,0,0);-webkit-backdrop-filter:blur(0);backdrop-filter:blur(0);transition:background ${SHADE},backdrop-filter ${SHADE},-webkit-backdrop-filter ${SHADE}}
.gq-wrap.gq-on{background:rgba(0,0,0,.55);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}
.gq-sheet{position:relative;box-sizing:border-box;width:calc(100% - ${2 * INSET}px);max-width:524px;height:min(560px,calc(100% - 24px));display:flex;flex-direction:column;
  background:var(--gq-card,var(--bar,var(--card,#1a0f33)));color:var(--gq-ink,var(--ink,#fff));border:2px solid var(--gq-line,var(--line,#f5c542));border-bottom:0;
  border-radius:18px 18px 0 0;overflow:hidden;font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;transform:translateY(105%);transition:transform ${SLIDE}}
.gq-on .gq-sheet{transform:none}
.gq-grab{position:absolute;left:50%;top:0;width:150px;height:7px;margin-left:-75px;border-radius:0 0 6px 6px;background:var(--gq-acc,var(--brand,var(--acc,#f5c542)));pointer-events:none}
.gq-head{display:flex;align-items:center;justify-content:space-between;padding:16px 16px 8px}
.gq-title{font-weight:800;font-size:17px}
.gq-x{background:none;border:0;color:var(--gq-mut,var(--ink-muted,var(--mut,#d8d0ee)));font-size:22px;line-height:1;padding:4px 8px;cursor:pointer}
.gq-list{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:4px 16px 12px;display:flex;flex-direction:column;gap:8px}
.gq-b{max-width:84%;padding:8px 12px;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere}
.gq-giddy{align-self:flex-start;background:var(--gq-bg,var(--surface,var(--bg,#120a24)));border:1.5px solid var(--gq-line,var(--line,#f5c542));border-bottom-left-radius:4px}
.gq-me{align-self:flex-end;background:var(--gq-acc,var(--brand,var(--acc,#f5c542)));color:var(--gq-on-acc,var(--accInk,#fff));border-bottom-right-radius:4px}
.gq-note{color:var(--gq-mut,var(--ink-muted,var(--mut,#d8d0ee)));font-style:italic}
.gq-links{display:flex;flex-direction:column;gap:4px;margin-top:6px}
.gq-links a{color:var(--gq-acc,var(--brand,var(--acc,#f5c542)));font-weight:700}
.gq-foot{display:flex;gap:8px;padding:10px 16px 12px;border-top:2px solid var(--gq-line,var(--line,#f5c542))}
.gq-in{flex:1;min-width:0;padding:10px 12px;border-radius:12px;border:1.5px solid var(--gq-line,var(--line,#f5c542));background:var(--gq-bg,var(--surface,var(--bg,#120a24)));
  color:inherit;font:16px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.gq-go{padding:10px 16px;border-radius:12px;border:0;background:var(--gq-acc,var(--brand,var(--acc,#f5c542)));color:var(--gq-on-acc,var(--accInk,#fff));
  font:bold 14px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.06em;cursor:pointer}
.gq-go:disabled{opacity:.5;cursor:default}
@media (prefers-reduced-motion:reduce){.gq-wrap,.gq-sheet{transition:none}}`;

export class ChatSheet {
  /** opts: anchor (the lower nav element), url (default: team 2's), enabled, words, colours ({ bg, card, ink, mut, line, acc, onAcc }), and for tests document, fetch, storage, rand, window. */
  constructor(opts = {}) {
    this.opts = opts;
    this.doc = opts.document || globalThis.document;
    this.win = opts.window || globalThis;
    this.talk = new Core.Conversation({ url: opts.url || Core.DEFAULT_URL, enabled: opts.enabled, words: opts.words, fetch: opts.fetch, storage: opts.storage, rand: opts.rand,
      onChange: items => this.show(items) });
    this.words = this.talk.words;
    this.open_ = false;
    this.wrap = null;
    this.place = () => this.fit();
  }

  isOpen() { return this.open_; }
  toggle() { if (this.open_) this.close(); else this.open(); }

  el(tag, cls, text) { const e = this.doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

  styleOnce() {
    if (this.doc.getElementById("giddy-chat-sheet-css")) return;
    const s = this.el("style"); s.id = "giddy-chat-sheet-css"; s.textContent = CSS; this.doc.head.appendChild(s);
  }

  /** The wrap ends at the nav's top edge, so the sheet comes out of it; the sheet sits in from each side by the nav's corner radius. */
  fit() {
    if (!this.wrap) return;
    const a = this.opts.anchor, h = this.win.innerHeight || 0;
    let bottom = 0, width = null;
    if (a && a.getBoundingClientRect) {
      const r = a.getBoundingClientRect();
      bottom = Math.max(0, h - r.top);
      let radius = INSET;
      try { radius = parseFloat(this.win.getComputedStyle(a).borderTopLeftRadius) || INSET; } catch (e) { /* the default */ }
      if (r.width) width = Math.max(0, r.width - 2 * radius);
    }
    this.wrap.style.bottom = bottom + "px";
    if (width !== null) { this.sheet.style.width = width + "px"; this.sheet.style.maxWidth = "none"; }
  }

  paint() {
    const c = typeof this.opts.colours === "function" ? this.opts.colours() : this.opts.colours;
    if (!c) return;
    const map = { bg: "--gq-bg", card: "--gq-card", ink: "--gq-ink", mut: "--gq-mut", line: "--gq-line", acc: "--gq-acc", onAcc: "--gq-on-acc" };
    Object.keys(map).forEach(k => { if (typeof c[k] === "string") this.wrap.style.setProperty(map[k], c[k]); });
  }

  build() {
    this.styleOnce();
    const w = this.words, wrap = this.wrap = this.el("div", "gq-wrap");
    wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true"); wrap.setAttribute("aria-label", w.title);
    const sheet = this.sheet = this.el("div", "gq-sheet"), grab = this.el("i", "gq-grab"), head = this.el("div", "gq-head"), x = this.el("button", "gq-x", "\u00d7");
    grab.setAttribute("aria-hidden", "true");
    x.type = "button"; x.setAttribute("aria-label", w.close); x.addEventListener("click", () => this.close());
    head.appendChild(this.el("div", "gq-title", w.title)); head.appendChild(x);
    this.list = this.el("div", "gq-list"); this.list.setAttribute("aria-live", "polite");
    const foot = this.el("form", "gq-foot");
    this.input = this.el("input", "gq-in"); Object.assign(this.input, { type: "text", maxLength: Core.MAX_CHARS, placeholder: w.placeholder, autocomplete: "off" });
    this.input.setAttribute("aria-label", w.placeholder);
    this.go = this.el("button", "gq-go", w.send); this.go.type = "submit";
    foot.appendChild(this.input); foot.appendChild(this.go);
    foot.addEventListener("submit", e => { e.preventDefault(); this.send(this.input.value); });
    [grab, head, this.list, foot].forEach(p => sheet.appendChild(p));
    wrap.appendChild(sheet);
    wrap.addEventListener("click", e => { if (e.target === wrap) this.close(); });   // a tap on the shade closes, as with Trip Sheet's sheets
    wrap.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Escape") this.close(); });
  }

  /** Draw the conversation (the shared core calls this after every change). */
  show(items = this.talk.items) {
    if (!this.list) return;
    Array.from(this.list.children).forEach(c => this.list.removeChild(c));
    items.forEach(item => {
      const b = this.el("div", "gq-b " + (item.who === "me" ? "gq-me" : "gq-giddy") + (item.note ? " gq-note" : ""), item.text);
      if (item.links && item.links.length) {
        const box = this.el("div", "gq-links");
        item.links.forEach(l => { const a = this.el("a", null, l.label); a.href = l.url; a.target = "_blank"; a.rel = "noopener noreferrer"; box.appendChild(a); });
        b.appendChild(box);
      }
      this.list.appendChild(b);
    });
    this.list.scrollTop = this.list.scrollHeight;
    if (this.go) this.go.disabled = this.talk.busy;
  }

  open() {
    const doc = this.doc;
    if (this.open_ || !doc || !doc.body) return;
    this.open_ = true;
    this.lastFocus = doc.activeElement;
    this.build(); this.paint(); this.show();
    doc.body.appendChild(this.wrap);
    this.fit();
    if (this.win.addEventListener) this.win.addEventListener("resize", this.place);
    this.oldOverflow = doc.body.style.overflow; doc.body.style.overflow = "hidden";   // the page behind does not scroll while the sheet is up
    void this.wrap.offsetWidth;   // the starting place is drawn first, so the slide animates
    this.wrap.classList.add("gq-on");
    if (this.input) this.input.focus();
  }

  close() {
    if (!this.open_) return;
    this.open_ = false;
    const gone = this.wrap;
    gone.classList.remove("gq-on");   // slides back down into the nav the way it came
    setTimeout(() => { if (gone.parentNode) gone.parentNode.removeChild(gone); }, SLIDE_MS + 40);
    if (this.win.removeEventListener) this.win.removeEventListener("resize", this.place);
    this.doc.body.style.overflow = this.oldOverflow || "";
    this.wrap = this.sheet = this.list = this.input = this.go = null;
    if (this.lastFocus && this.lastFocus.focus) { try { this.lastFocus.focus(); } catch (e) { /* gone */ } }
  }

  async send(text) {
    if (this.input) this.input.value = "";
    const r = await this.talk.send(text);
    if (this.input) this.input.focus();
    return r;
  }
}

/** The shape liquidity/ask-giddy.js asks for: mount({ anchor, page }) -> { open(), close(), isOpen() }. */
export function mount(opts = {}) {
  const sheet = new ChatSheet(opts);
  return { open: () => sheet.open(), close: () => sheet.close(), isOpen: () => sheet.isOpen(), toggle: () => sheet.toggle(), send: t => sheet.send(t), sheet };
}
