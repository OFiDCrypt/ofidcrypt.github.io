/* The Giddy's side panel: what the left and right panels hold on a Giddy's page (Madden, Dec 27, 2026; Side panel plan).
   Loaded as a module on pages that turn the panel on with <meta name="liquidity-side-panel" content="on"> (the Giddy's Shop app
   adds both, apps/giddys-shop/mobile/build-www.js). Without that meta this file does nothing, so a page can carry it safely.

   Left panel (everything):
     - you: the account picture and name, or "Sign in" (from liquidity/core.js, LiquidityAccount), opening the Leaderboard or the
       app's Points tab, where sign-in lives; the gear beside it opens Settings
     - Read: the newest blog posts, with All, Giddy's and OFiDCrypt chips (blog/latest.json, made by blog/src/build.mjs); a tap opens
       the post's reading view inside the panel, with a button for the whole post
     - Explore Giddy's: the Giddy's pages (links.js)
     - footer: the app's version (or "Giddy's" on the web) and the studio stamp
   Right panel (Settings only): account, help and about.

   What opens it: the header's brand logo (core.js marks it .is-panel-opener; the account picture lives only in this panel, Madden
   Dec 27) and the pull tab on the left edge (a tap or a swipe toward the middle). The app's Back button closes it first (LiquiditySidePanel.closeAny, native/shop-native.js).

   Host hooks, all optional (the app sets them in native/app-panel.js, before this file runs):
     window.LiquiditySidePanelHost = {
       leavesApp(href) -> true when a link opens outside (it gets a small arrow),
       help: [{ text, href }]   more lines under Help (the app: account deletion),
       version: "1.0.8",        shown in the footer and Settings
       name: "Giddy's Shop",    the product name beside the version
       blogBrand: "giddys",     the chip the Read section starts on ("all" when not set)
     }
   Other knobs: <meta name="liquidity-blog-feed" content="..."> for where latest.json is (default /blog/latest.json),
   and <meta name="liquidity-board"> (core.js) for the account page. Styles: side-panel.css, "the Giddy's panel's insides". */

import { createSidePanel } from "./side-panel.js";
import { GIDDYS_LINKS, HELP_LINKS, BLOG_BRANDS } from "./links.js";

const on = !!document.querySelector('meta[name="liquidity-side-panel"][content="on"]');
if (on) mount();

function mount() {
  const host = window.LiquiditySidePanelHost || {};
  const meta = (name) => document.querySelector(`meta[name="${name}"]`)?.content;
  const BOARD = meta("liquidity-board") || "https://giddys.ca/leaderboard.html";
  const FEED = meta("liquidity-blog-feed") || "/blog/latest.json";
  const BLOG = "https://blog.ofidcrypt.com";
  const POSTS_SHOWN = 5;
  const leaves = (href) => { try { return !!host.leavesApp?.(href); } catch (e) { return false; } };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5a7 7 0 0 1 14 0"/></svg>';

  // ---------- the two panels ----------
  const left = createSidePanel({ side: "left", id: "lq-side-left", title: "Menu", lock: "side-left", pullTab: true, onToggle: (o) => o && paintLeft() });
  const right = createSidePanel({ side: "right", id: "lq-side-right", title: "Settings", icon: GEAR, lock: "side-right", onToggle: (o) => o && paintRight() });
  left.head.querySelector("h2").className = "sr-only";   // the left header shows you instead of a title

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
  const loadPosts = () => posts || (posts = fetch(FEED, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : [])).catch(() => []));
  const dateText = (d) => { const t = new Date(d + "T12:00:00Z"); return isNaN(t) ? "" : t.toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); };
  const postUrl = (p) => `${BLOG}/${encodeURIComponent(p.slug)}`;

  function readSection() {
    const box = document.createElement("section");
    box.setAttribute("aria-label", "Read");
    box.append(label("Read"));
    const chips = document.createElement("div");
    chips.className = "gp-chips";
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "Show posts from");
    const list = document.createElement("div");
    list.className = "gp-posts";
    const more = document.createElement("a");
    more.className = "gp-more";
    const draw = (all) => {
      chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.brand === brand)));
      const shown = all.filter((p) => brand === "all" || (p.brands || ["ofidcrypt"]).includes(brand)).slice(0, POSTS_SHOWN);
      list.replaceChildren(...shown.map(postButton));
      if (!shown.length) list.innerHTML = `<p class="gp-empty">${all.length ? "No posts here yet." : "Posts couldn't load just now."}</p>`;
      more.href = brand === "all" ? BLOG + "/" : `${BLOG}/?brand=${brand}`;   // the blog's own list opens on the same chip
      more.textContent = "All posts";
      if (leaves(more.href)) more.textContent += " \u2197";
    };
    BLOG_BRANDS.forEach((b) => {
      const c = document.createElement("button");
      c.type = "button"; c.dataset.brand = b.id; c.textContent = b.text;
      c.addEventListener("click", () => { brand = b.id; loadPosts().then(draw); });
      chips.append(c);
    });
    box.append(chips, list, more);
    list.innerHTML = '<p class="gp-empty">Loading posts\u2026</p>';
    loadPosts().then(draw);
    return box;
  }
  function postButton(p) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gp-post";
    b.innerHTML = `${p.thumb || p.image ? `<img src="${esc(p.thumb || p.image)}" alt="" loading="lazy" decoding="async">` : `<span class="gp-blank" aria-hidden="true">${esc((String(p.title).match(/[\p{L}\p{N}]/u) || ["O"])[0])}</span>`}<span><b>${esc(p.title)}</b><small>${esc(dateText(p.date))}</small></span>`;
    b.addEventListener("click", () => readPost(p));
    return b;
  }
  // The reading view: one post inside the panel. The whole post opens on the blog (in the app: the browser).
  let listScroll = 0;
  function readPost(p) {
    listScroll = left.body.scrollTop;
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
    v.querySelector(".gp-back").addEventListener("click", () => { paintLeft(); left.body.scrollTop = listScroll; });
    left.body.replaceChildren(v);
    left.body.scrollTop = 0;
    v.querySelector(".gp-back").focus({ preventScroll: true });
  }

  // ---------- footers ----------
  const stamp = (panel) => {
    panel.foot.innerHTML = `<div class="gp-stamp"><span></span><span>\u00a9 ${new Date().getFullYear()} OFiDCrypt</span></div>`;
    panel.foot.querySelector("span").textContent = host.version ? `${host.name || "Giddy\u2019s"} ${host.version}` : "Giddy\u2019s";
  };

  // ---------- painting (each open, so the account and posts are current) ----------
  function paintLeft() {
    paintMe();
    left.body.replaceChildren(readSection(), label("Explore Giddy\u2019s"), links(GIDDYS_LINKS));
    stamp(left);
  }
  function paintRight() {
    const a = window.LiquidityAccount?.get?.() || null;
    const acct = links([{ text: a ? "Points, account and sign out" : "Sign in", href: "board" }]);
    right.body.replaceChildren(label("Account"), acct, label("Help"), links([...HELP_LINKS, ...(host.help || [])]));
    stamp(right);
  }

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
