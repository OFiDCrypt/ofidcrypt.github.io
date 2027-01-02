/* The Giddy's side panel: what the left and right panels hold on a Giddy's page (Madden, Dec 27, 2026; Side panel plan).
   Loaded as a module on pages that turn the panel on with <meta name="liquidity-side-panel" content="on"> (the Giddy's Shop app
   adds both, apps/giddys-shop/mobile/build-www.js). Without that meta this file does nothing, so a page can carry it safely.

   Left panel:
     - you: the account picture and name, or "Sign in" (from liquidity/core.js, LiquidityAccount), opening the Leaderboard or the
       app's Points tab (signed out: the email sign-in); the gear beside it opens Settings
     - the account's first three options, as in Giddy's Blinko (account-panel.js; Madden Dec 27: "put the first three options in
       the blinko bar at the top ... above the blog articles"), or the ways to sign in
     - Read: the newest blog posts, with All, Giddy's and OFiDCrypt chips (blog/latest.json, made by blog/src/build.mjs); a tap opens
       the post's reading view inside the panel, with a button for the whole post. Placeholder rows show until the first list comes,
       and a chip or a new list moves the rows smoothly (smooth-list.js)
     - footer: the app's version (or "Giddy's" on the web) and the studio stamp
     The Giddy's page links (links.js) are not shown (Madden Dec 27: "we don't need page navigation").
   Right panel (Settings): the account's other options (wallet, share, delete), help, and the Pulse box at the bottom. Its tab shows
   only while it is open, on its left edge; the left panel's tab rests on the screen edge and rides on the panel's edge when open.

   What opens it: the header's brand logo, or the account picture in its place once signed in (core.js marks it .is-panel-opener)
   and the pull tab on the left edge (a tap or a swipe toward the middle). The app's Back button closes it first (LiquiditySidePanel.closeAny, native/shop-native.js).
   LiquiditySidePanel.signIn() opens the email sign-in (the app's Points tab uses it for new players), and
   LiquiditySidePanel.openAccount() opens the left panel on the account (the Points tab's "Signed in as" line uses it).

   Host hooks, all optional (the app sets them in native/app-panel.js, before this file runs):
     window.LiquiditySidePanelHost = {
       leavesApp(href) -> true when a link opens outside (it gets a small arrow),
       help: [{ text, href }]   more lines under Help (the app: account deletion by email, shown while signed out),
       version: "1.0.8",        shown in the footer and Settings
       name: "Giddy's Shop",    the product name beside the version
       blogBrand: "giddys",     the chip the Read section starts on ("all" when not set)
       points: session,         the points engine session (liquidity/points/session.js): turns the account parts on
       pulse: { site, points, solanaHealth },   what the Pulse box checks (liquidity/pulse.js): turns the Pulse box on
       open(url), share(text)   how a link to another app opens and how a rank is shared (default: this page, the share sheet)
       settings() -> [{ label, node }]   the app's own lines in Settings, each under its label, above Help (the Giddy's Shop app:
                                "Blinko app: Always / Ask first", native/blinko-handoff.js; Dec 29). Asked at each paint, so they show as they are now.
     }
   Other knobs: <meta name="liquidity-blog-feed" content="..."> for where latest.json is (default /blog/latest.json), and
   <meta name="liquidity-blog-live" content="..."> for the live list to read first (the app: blog.ofidcrypt.com's own latest.json,
   so new posts and their brands show without a new app build; Madden, Jan 1, 2027), with the feed above kept for when it can't load,
   and <meta name="liquidity-board"> (core.js) for the account page. Styles: side-panel.css, "the Giddy's panel's insides". */

import { createSidePanel } from "./side-panel.js";
import { HELP_LINKS, BLOG_BRANDS } from "./links.js";
import { accountParts } from "./account-panel.js";
import { pulseBox } from "./pulse-box.js";
import { smoothList } from "./smooth-list.js";

const on = !!document.querySelector('meta[name="liquidity-side-panel"][content="on"]');
if (on) mount();

function mount() {
  const host = window.LiquiditySidePanelHost || {};
  const meta = (name) => document.querySelector(`meta[name="${name}"]`)?.content;
  const BOARD = meta("liquidity-board") || "https://giddys.ca/leaderboard.html";
  const FEED = meta("liquidity-blog-feed") || "/blog/latest.json";
  const LIVE = meta("liquidity-blog-live") || "";
  const BLOG = "https://blog.ofidcrypt.com";
  const POSTS_SHOWN = 5;
  const leaves = (href) => { try { return !!host.leavesApp?.(href); } catch (e) { return false; } };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5a7 7 0 0 1 14 0"/></svg>';

  // ---------- the two panels ----------
  // Each open paints the panel from what is known, then asks the engine for the account as it is now (it paints again on an answer)
  const opened = (paint) => (o) => { if (!o) return; paint(); session?.refresh().catch(() => {}); };
  const left = createSidePanel({ side: "left", id: "lq-side-left", title: "Menu", lock: "side-left", pullTab: true, onToggle: opened(() => paintLeft()) });
  const right = createSidePanel({ side: "right", id: "lq-side-right", title: "Settings", icon: GEAR, lock: "side-right", pullTab: "open", onToggle: opened(() => { paintRight(); pulse?.refresh(); }) });
  left.head.querySelector("h2").className = "sr-only";   // the left header shows you instead of a title

  // A step view (a post, a sign-in step, a question) takes a panel's body; Back paints the panel again where it was
  const kept = new Map();
  const show = (panel, node) => { kept.set(panel, panel.body.scrollTop); panel.body.replaceChildren(node); panel.body.scrollTop = 0; node.querySelector(".gp-back")?.focus({ preventScroll: true }); };
  const back = (panel) => { (panel === left ? paintLeft : paintRight)(); panel.body.scrollTop = kept.get(panel) || 0; };
  const session = host.points || null;
  const account = session && window.LiquiditySignIn
    ? accountParts({ session, signIn: window.LiquiditySignIn, host, left, right, show, back, repaint: () => { left.isOpen() && paintLeft(); right.isOpen() && paintRight(); } })
    : null;
  const pulse = host.pulse && window.LiquidityPulse ? pulseBox(window.LiquidityPulse.create(host.pulse)) : null;
  // The account changed (signed in, renamed, deleted, here or on the Points tab): paint whichever panel is open
  session?.subscribe(() => { left.isOpen() && !left.body.querySelector(".gp-step, .gp-read") && paintLeft(); right.isOpen() && !right.body.querySelector(".gp-step") && paintRight(); });

  // A link line, with the arrow when it leaves the app, and lit when it is this page
  const link = ({ text, href }) => {
    const url = href === "board" ? BOARD : href;
    const a = document.createElement("a");
    a.href = url;
    a.textContent = text;
    try { if (new URL(url, location.href).href.replace(/#.*$/, "") === location.href.replace(/#.*$/, "")) a.setAttribute("aria-current", "page"); } catch (e) {}
    if (leaves(url)) a.insertAdjacentHTML("beforeend", '<span class="gp-out" aria-label="opens in the browser">\u2197</span>');
    return a;
  };
  const links = (list) => { const n = document.createElement("nav"); n.className = "gp-links"; list.forEach((x) => n.append(link(x))); return n; };
  const label = (text) => { const p = document.createElement("p"); p.className = "gp-label"; p.textContent = text; return p; };

  // ---------- you (the left header) ----------
  function paintMe() {
    const a = window.LiquidityAccount?.get?.() || null;
    const name = a ? String(a.name || "").trim() || "My account" : "";
    const me = document.createElement("a");
    me.className = "gp-me";
    me.href = BOARD;
    if (!a && account) me.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); account.signInView(); });
    const pic = document.createElement("span");
    pic.className = "account-chip" + (a ? " is-in" : "");
    pic.setAttribute("aria-hidden", "true");
    if (!a) pic.innerHTML = PERSON;
    else {
      pic.textContent = (name.charAt(0) || "?").toUpperCase();
      if (a.picture) { const img = new Image(); img.alt = ""; img.onload = () => img.classList.add("is-ready"); img.onerror = () => img.remove(); img.src = a.picture; pic.append(img); }
    }
    const words = document.createElement("span");
    words.innerHTML = `<b></b><small></small>`;
    words.querySelector("b").textContent = a ? name : "Sign in";
    words.querySelector("small").textContent = a ? "Your points and account" : "Points and leaderboards";
    me.append(pic, words);
    const gear = document.createElement("button");
    gear.type = "button";
    gear.className = "gp-gear";
    gear.setAttribute("aria-label", "Settings");
    gear.innerHTML = GEAR;
    gear.addEventListener("click", () => right.open(gear));
    left.head.querySelectorAll(".gp-me, .gp-gear").forEach((x) => x.remove());
    left.head.append(me, gear);
  }

  // ---------- Read: the blog ----------
  let posts = null, brand = BLOG_BRANDS.some((b) => b.id === host.blogBrand) ? host.blogBrand : "all";
  // The live list first (when the page names one), giving up after 4 seconds; then the copy this page carries
  const getList = (src, ms) => {
    const stop = ms && typeof AbortController === "function" ? new AbortController() : null;
    const timer = stop ? setTimeout(() => stop.abort(), ms) : 0;
    return fetch(src, { cache: "no-cache", signal: stop?.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((list) => (Array.isArray(list) && list.length ? list : Promise.reject(new Error("empty"))))
      .finally(() => clearTimeout(timer));
  };
  // Read again each time the panel opens, so a post changed or added on the blog shows without closing the app (Madden, Jan 1,
  // 2027: "Make it reload"). A paint within 15 seconds of the last read (the account's own repaint) uses that read.
  let readAt = 0, lastList = null;
  const FRESH_MS = 15000;
  const loadPosts = (again) => {
    if (posts && !(again && Date.now() - readAt > FRESH_MS)) return posts;
    readAt = Date.now();
    return (posts = (LIVE ? getList(LIVE, 4000) : Promise.reject(new Error("no live list")))
      .catch(() => getList(FEED)).catch(() => lastList || [])
      .then((list) => (lastList = list)));
  };
  const dateText = (d) => { const t = new Date(d + "T12:00:00Z"); return isNaN(t) ? "" : t.toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); };
  const postUrl = (p) => `${BLOG}/${encodeURIComponent(p.slug)}`;

  // The Read section is made once and kept, so a repaint (each open, the account's answer, Back from a post) keeps its rows and
  // pictures as they are, and only what changed moves (smooth-list.js; Madden, Jan 2, 2027: "I just hate hard display in app")
  let readBox = null;
  function readSection() {
    if (readBox) { loadPosts(true).then(readBox.draw); return readBox; }
    const box = document.createElement("section");
    box.setAttribute("aria-label", "Read");
    box.append(label("Read"));
    const chips = document.createElement("div");
    chips.className = "gp-chips";
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "Show posts from");
    const list = document.createElement("div");
    list.className = "gp-posts";
    const rows = smoothList(list, { count: POSTS_SHOWN, placeholder: postWaiting });
    const more = document.createElement("a");
    more.className = "gp-more";
    const pressed = () => chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.brand === brand)));
    const draw = (all) => {
      pressed();
      const shown = all.filter((p) => brand === "all" || (p.brands || ["ofidcrypt"]).includes(brand)).slice(0, POSTS_SHOWN);
      const note = all.length ? "No posts here yet." : "Posts couldn't load just now.";
      rows.show(shown.length
        ? shown.map((p) => ({ key: p.slug, sig: [p.title, p.date, p.thumb || p.image || ""].join("\u0001"), make: () => postButton(p) }))
        : [{ key: "empty", sig: note, make: () => Object.assign(document.createElement("p"), { className: "gp-empty", textContent: note }) }]);
      more.href = brand === "all" ? BLOG + "/" : `${BLOG}/?brand=${brand}`;   // the blog's own list opens on the same chip
      more.textContent = "All posts";
      if (leaves(more.href)) more.textContent += " \u2197";
    };
    BLOG_BRANDS.forEach((b) => {
      const c = document.createElement("button");
      c.type = "button"; c.dataset.brand = b.id; c.textContent = b.text;
      c.addEventListener("click", () => { brand = b.id; pressed(); loadPosts().then(draw); });
      chips.append(c);
    });
    box.append(chips, list, more);
    box.draw = draw;
    if (lastList) draw(lastList); else { pressed(); rows.wait(); }   // the last list while the new one comes, or placeholder rows
    loadPosts(true).then(draw);
    return (readBox = box);
  }
  const initial = (p) => (String(p.title).match(/[\p{L}\p{N}]/u) || ["O"])[0];   // a post with no picture: its first letter, as on the blog
  // A post row: its picture fades in once it has loaded, over the placeholder's shape, so the row never changes size
  function postButton(p) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gp-post";
    const src = p.thumb || p.image;
    b.innerHTML = `<span class="gp-thumb${src ? "" : " gp-blank"}" aria-hidden="true">${src ? "" : esc(initial(p))}</span><span><b>${esc(p.title)}</b><small>${esc(dateText(p.date))}</small></span>`;
    if (src) {
      const img = new Image();
      img.alt = ""; img.decoding = "async";
      img.onload = () => img.classList.add("is-ready");
      img.onerror = () => { const t = img.parentNode; img.remove(); t.classList.add("gp-blank"); t.textContent = initial(p); };
      img.src = src;
      if (img.complete && img.naturalWidth) img.classList.add("is-ready");   // already in the cache: no fade
      b.firstChild.append(img);
    }
    b.addEventListener("click", () => readPost(p));
    return b;
  }
  // A placeholder row, about the size of a post row with a two-line title: the picture's box, two title bars and a date bar
  // (liquidity/loading.css .lq-ph)
  function postWaiting() {
    const d = document.createElement("div");
    d.className = "gp-post gp-post--wait";
    d.innerHTML = '<span class="gp-thumb"></span><span><i class="lq-ph"></i><i class="lq-ph"></i><i class="lq-ph"></i></span>';
    return d;
  }
  // The reading view: one post inside the panel. The whole post opens on the blog (in the app: the browser).
  function readPost(p) {
    const v = document.createElement("article");
    v.className = "gp-read";
    const tags = (p.brands || ["ofidcrypt"]).map((id) => BLOG_BRANDS.find((x) => x.id === id)?.text || id).join(" \u00b7 ");
    v.innerHTML = `<button type="button" class="gp-back">\u2190 Back</button>
      ${p.image ? `<img src="${esc(p.image)}" alt="" decoding="async">` : ""}
      <h3>${esc(p.title)}</h3>
      <p class="gp-tags">${esc(dateText(p.date))} \u00b7 ${esc(tags)}</p>
      <p>${esc(p.description)}</p>`;
    const whole = link({ text: "Read the whole post", href: postUrl(p) });
    whole.className = "btn btn-primary";
    v.append(whole);
    v.querySelector(".gp-back").addEventListener("click", () => back(left));
    show(left, v);
  }

  // ---------- footers ----------
  const stamp = (panel) => {
    panel.foot.innerHTML = `<div class="gp-stamp"><span></span><span>\u00a9 ${new Date().getFullYear()} OFiDCrypt</span></div>`;
    panel.foot.querySelector("span").textContent = host.version ? `${host.name || "Giddy\u2019s"} ${host.version}` : "Giddy\u2019s";
  };

  // ---------- painting (each open, so the account and posts are current) ----------
  function paintLeft() {
    paintMe();
    left.body.replaceChildren(...(account ? [account.left()] : []), readSection());
    stamp(left);
  }
  function paintRight() {
    const a = window.LiquidityAccount?.get?.() || null;
    const signedIn = !!session?.me();
    const acct = account ? h("div", "gp-account", account.right()) : links([{ text: a ? "Points, account and sign out" : "Sign in", href: "board" }]);
    // The help list's email deletion line is for people with no account here; signed in, Delete account does it in the app
    const help = [...HELP_LINKS, ...(host.help || []).filter((x) => !(signedIn && /delete/i.test(x.text)))];
    right.body.replaceChildren(label("Account"), acct, ...hostSettings(), label("Help"), links(help), ...(pulse ? [pulse.el] : []));
    stamp(right);
  }
  const h = (tag, cls, kids) => { const n = document.createElement(tag); n.className = cls; kids.forEach((k) => k && n.append(k)); return n; };
  // The host's own Settings lines (host.settings), each under its label; a host without them, or one that fails, adds nothing
  function hostSettings() {
    let rows = [];
    try { rows = host.settings?.() || []; } catch (e) { rows = []; }
    return rows.filter((r) => r && r.node).flatMap((r) => [label(String(r.label || "")), r.node]);
  }

  window.LiquiditySidePanel.signIn = () => { if (!account) return false; right.close(); left.open(); account.signInView(); return true; };
  // The left panel on its account part, as it is (the app's Points tab: "Signed in as ..." opens it, Madden Dec 29)
  window.LiquiditySidePanel.openAccount = () => { if (!account) return false; right.close(); left.open(); return true; };

  // ---------- what opens it ----------
  // The header's brand logo (core.js marks it .is-panel-opener). Caught on window, before the page's own link handlers (the app's
  // link rules in native/shop-native.js listen on document), so the tap opens the panel instead of following the logo's link.
  addEventListener("click", (e) => {
    const opener = e.target.closest?.(".is-panel-opener");
    if (!opener) return;
    e.preventDefault();
    e.stopPropagation();
    left.isOpen() ? left.close() : left.open(opener);
  }, true);
  // A link inside a panel closes it on the way (the page underneath may stay, for links that open in the browser)
  [left, right].forEach((p) => p.el.addEventListener("click", (e) => { if (e.target.closest("a[href]")) setTimeout(() => p.close(), 0); }));
}
