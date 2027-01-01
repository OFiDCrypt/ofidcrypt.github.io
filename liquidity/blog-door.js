/* Giddy's door to the blog (Madden, Jan 1, 2027): blog.giddys.ca serves the same blog as blog.ofidcrypt.com (functions/_middleware.js
   SITES, door: true) and this file makes it Giddy's when a page opens there: the Giddy's logo and title in the header, the lower
   bar's links and switcher on Giddy's (learn/src/appbar.mjs), the post list opening on Giddy's posts (liquidity/blog-brands.js reads
   window.LiquidityBlogDoor), and a welcome note in the bell, concise like the Daily Wheel's (liquidity/notify/notices.js; nothing
   pops up by itself). The reader's pick (Giddy's or all) is kept on the device. On blog.ofidcrypt.com this file changes nothing.
   A pages.dev preview can try it with ?door=giddys (kept for the visit). Remove: delete this file and its script tag in
   blog/src/render.mjs; blog.giddys.ca then shows the blog as blog.ofidcrypt.com does. No libraries. */
(function (root) {
  "use strict";
  var doc = root.document;
  var KEY = "lq:blog:giddys-view";   // 'giddys' (default) or 'all'
  var host = root.location.hostname;
  var preview = /\.pages\.dev$/.test(host);
  try {
    if (preview && new URLSearchParams(root.location.search).get("door") === "giddys") sessionStorage.setItem("lq:blog:door", "giddys");
  } catch (e) { /* private mode */ }
  var door = host === "blog.giddys.ca" || (preview && (function () { try { return sessionStorage.getItem("lq:blog:door") === "giddys"; } catch (e) { return false; } })());
  if (!door) return;
  var read = function () { try { return localStorage.getItem(KEY) === "all" ? "all" : "giddys"; } catch (e) { return "giddys"; } };
  var keep = function (v) { try { localStorage.setItem(KEY, v); } catch (e) { /* private mode */ } };
  // Read before the post list draws (liquidity/blog-brands.js runs after this file).
  root.LiquidityBlogDoor = Object.freeze({ brand: read() === "all" ? "all" : "giddys", pick: function (v) { keep(v === "all" ? "all" : "giddys"); } });

  var LOGO = "/brands/ofidcrypt/media/giddys-logo.webp";
  var HOME = "https://giddys.ca/", DOCS = "https://docs.ofidcrypt.com/giddys/overview", OFID = "https://blog.ofidcrypt.com/";
  var blogHome = preview ? "./?door=giddys" : "https://blog.giddys.ca/";

  function header() {
    var brand = doc.querySelector(".header .brand");
    if (brand) {
      brand.setAttribute("aria-label", "Giddy's Blog home");
      brand.innerHTML = '<img src="' + LOGO + '" alt="" width="36" height="36">Giddy\u2019s <span class="brand-sub">Blog</span>';
    }
    doc.title = doc.title.replace(/\|\s*OFiDCrypt(\s+Blog)?\s*$/, function (m, blog) { return "| Giddy\u2019s" + (blog ? " Blog" : ""); });
    var crumb = doc.querySelector("main .crumb");
    if (crumb && crumb.textContent.trim() === "OFiDCrypt") crumb.textContent = "Giddy\u2019s";
  }
  function bar() {
    var tabs = doc.querySelector(".tabs-labelled");
    if (!tabs) return;
    var set = function (sel, href, label) { var a = tabs.querySelector(sel); if (!a) return; a.href = href; if (label) { a.setAttribute("aria-label", label); a.title = label; } };
    set('[data-link="home"]', HOME, "Giddy\u2019s home");
    set('[data-link="blog"]', blogHome);
    set('[data-link="docs"]', DOCS);
    tabs.querySelectorAll(".tab-switch a").forEach(function (a) {
      a.setAttribute("aria-pressed", String(a.dataset.brand === "giddys"));
      if (a.dataset.brand === "giddys") a.href = blogHome;
    });
  }
  // The bell, before the menu button, in the header's own button look (as liquidity/notify/site-bell.js draws it on the website).
  function bell() {
    var tools = doc.querySelector(".header .header-tools");
    if (!tools || tools.querySelector('[data-tool="bell"]')) return;
    // liquidity/notify/notices.js finds the bell in .header .tools. liquidity/core.js (deferred, so it runs before this) may
    // already have wrapped the menu button in its own .tools; the bell then goes in beside it there.
    var menu = tools.querySelector(".menu-btn");
    var holder = menu ? menu.parentNode : tools;
    if (!holder.closest(".tools")) holder.classList.add("tools");
    var b = doc.createElement("button");
    b.type = "button"; b.className = "tool-btn bell-icon"; b.dataset.tool = "bell";
    b.setAttribute("aria-label", "Notifications");
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg><span class="count"></span>';
    holder.insertBefore(b, menu);   // before the menu button, or last when there is none
    var toList = function (v) { keep(v); root.location.href = blogHome; };
    var source = {
      load: function () {
        var all = read() === "all";
        return [
          { id: "blog-door:welcome", counts: true, title: "Welcome to the Giddy\u2019s blog",
            text: all ? "You\u2019re viewing every post." : "You\u2019re viewing Giddy\u2019s posts.",
            action: all ? { label: "Show Giddy\u2019s only", run: function () { toList("giddys"); } } : { label: "Show all", run: function () { toList("all"); } } },
          { id: "blog-door:switch", counts: false, title: "Reading OFiDCrypt?", text: "The OFiDCrypt blog opens on its own posts.",
            action: { label: "Switch to OFiDCrypt", run: function () { root.location.href = OFID; } } },
        ];
      },
    };
    (root.LiquidityNoticeSources = root.LiquidityNoticeSources || []).push(source);
    var css = doc.createElement("link"); css.rel = "stylesheet"; css.href = "/liquidity/notify/notices.css"; doc.head.appendChild(css);
    var s = doc.createElement("script"); s.type = "module"; s.src = "/liquidity/notify/notices.js"; doc.head.appendChild(s);
  }
  var go = function () { header(); bar(); bell(); };
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", go); else go();
})(window);
