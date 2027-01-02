/* The bell on every blog page, blog.ofidcrypt.com and blog.giddys.ca alike (Madden, Jan 1, 2027: the bell "needs to be
   consistent"). The same bell and list as the website and the Giddy's Shop app (liquidity/notify/notices.js), in the header's
   own button look, before the menu button. Its notes are about the blog you're reading and follow the brand pick in place
   (liquidity/blog-brands.js, window.LiquidityBlogBrand): a welcome that says whose posts you're viewing, with Show all or back to
   the domain's own brand, and one line to switch to the other brand's posts. Nothing pops up by itself; only the welcome adds to
   the count. The website's signed-in notes (the daily spin, liquidity/notify/site-bell.js) don't reach the blog, which keeps its
   own address and no sign-in. Loaded after blog-brands.js. Remove: delete this file and its script tag in blog/src/render.mjs. */
(function (root) {
  "use strict";
  const doc = root.document;
  const B = root.LiquidityBlogBrand;
  const tools = doc.querySelector(".header .header-tools");
  if (!B || !tools || tools.querySelector('[data-tool="bell"]')) return;

  // The button. liquidity/notify/notices.js finds the bell in .header .tools; liquidity/core.js may already have wrapped the menu
  // button in its own .tools, and the bell then goes in beside it there.
  const menu = tools.querySelector(".menu-btn");
  const holder = menu ? menu.parentNode : tools;
  if (!holder.closest(".tools")) holder.classList.add("tools");
  // It goes in once notices.css has loaded (below), so a refresh never shows an unstyled button first (Madden, Jan 2, 2027).
  const addButton = () => {
    if (holder.querySelector('[data-tool="bell"]')) return;
    const b = doc.createElement("button");
    b.type = "button"; b.className = "tool-btn bell-icon"; b.dataset.tool = "bell";
    b.setAttribute("aria-label", "Notifications");
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg><span class="count"></span>';
    holder.insertBefore(b, menu);   // before the menu button, or last when there is none
  };

  // The notes, worded for the pick as it is when the list opens
  const host = B.host, other = host === "giddys" ? "ofidcrypt" : "giddys";
  const whose = (n) => (n.endsWith("\u2019s") ? n : n + "\u2019s");   // Giddy's posts, OFiDCrypt's posts
  const source = {
    load() {
      const now = B.get();
      const viewing = now === "all" ? "every post" : whose(B.name(now)) + " posts";
      const welcome = {
        id: "blog:welcome:" + host, counts: true,
        title: "Welcome to the " + B.name(host) + " blog",
        text: "You\u2019re viewing " + viewing + ".",
        action: now === "all" ? { label: "Show " + B.name(host) + " only", run: () => B.set(host) } : { label: "Show all", run: () => B.set("all") },
      };
      if (now === other) return [welcome];
      return [welcome, {
        id: "blog:switch:" + other, counts: false,
        title: "Reading " + B.name(other) + "?",
        text: "Show only " + B.name(other) + " posts, right here.",
        action: { label: "Switch to " + B.name(other), run: () => B.set(other) },
      }];
    },
  };
  (root.LiquidityNoticeSources = root.LiquidityNoticeSources || []).push(source);
  root.addEventListener("liquidity:blog-brand", () => { if (root.LiquidityNotices) root.LiquidityNotices.refresh(); });

  // The list's files carry this file's own version mark (learn/src/assets.mjs), so a phone that kept an older copy gets the new one
  const v = (doc.currentScript && new URL(doc.currentScript.src).search) || "";
  // The look first, then the button, then the list (notices.js finds the button when it runs). With no look there is no bell.
  const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = "/liquidity/notify/notices.css" + v;
  css.onload = () => {
    addButton();
    const s = doc.createElement("script"); s.type = "module"; s.src = "/liquidity/notify/notices.js" + v; doc.head.appendChild(s);
  };
  doc.head.appendChild(css);
})(window);
