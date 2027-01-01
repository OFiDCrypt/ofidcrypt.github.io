/* Giddy's door to the blog (Madden, Jan 1, 2027): blog.giddys.ca serves the same blog as blog.ofidcrypt.com
   (functions/_middleware.js SITES, door: true). This file only says that the page opened there, and keeps the reader's pick
   there (Giddy's the first time, then All, Giddy's or OFiDCrypt as they last chose, on this device). liquidity/blog-brands.js does
   the rest from window.LiquidityBlogDoor: the Giddy's header and title, the list on Giddy's posts, the lower bar on Giddy's;
   liquidity/blog-bell.js words the bell's welcome for Giddy's. Loaded in <head>, before both. On blog.ofidcrypt.com it does nothing.
   A pages.dev preview can try it with ?door=giddys (kept for the visit). Remove: delete this file and its script tag in
   blog/src/render.mjs; blog.giddys.ca then shows the blog as blog.ofidcrypt.com does. No libraries. */
(function (root) {
  "use strict";
  var KEY = "lq:blog:giddys-view";   // the reader's pick on blog.giddys.ca: giddys (default), all or ofidcrypt
  var host = root.location.hostname;
  var preview = /\.pages\.dev$/.test(host);
  try {
    if (preview && new URLSearchParams(root.location.search).get("door") === "giddys") sessionStorage.setItem("lq:blog:door", "giddys");
  } catch (e) { /* private mode */ }
  var door = host === "blog.giddys.ca" || (preview && (function () { try { return sessionStorage.getItem("lq:blog:door") === "giddys"; } catch (e) { return false; } })());
  if (!door) return;
  var PICKS = ["giddys", "all", "ofidcrypt"];
  var read = function () { try { var v = localStorage.getItem(KEY); return PICKS.indexOf(v) >= 0 ? v : "giddys"; } catch (e) { return "giddys"; } };
  root.LiquidityBlogDoor = Object.freeze({
    brand: read(),
    pick: function (v) { try { localStorage.setItem(KEY, PICKS.indexOf(v) >= 0 ? v : "giddys"); } catch (e) { /* private mode */ } },
  });
})(window);
