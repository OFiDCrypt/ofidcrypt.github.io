/* The blog's brand pick (blog.ofidcrypt.com and blog.giddys.ca): All, Giddy's or OFiDCrypt, switched in place on the page that
   loaded, with no reload (Madden, Jan 1, 2027: "keep the page on the originally loaded domain for a quick switch"). The pick shows
   only that brand's posts in the post list, the sidebar and the phone menu (each carries data-brands, blog/src/render.mjs), and
   the page follows it: the header's logo and title, the browser title, the heading over the list (in All, "OFiDCrypt + Giddy's"
   with the heading fading purple into gold), and the lower bar's Home, Docs and brand switcher (learn/src/appbar.mjs).
   Where the pick starts: ?brand= in the address, else on blog.giddys.ca the reader's last pick there (liquidity/blog-door.js,
   Giddy's the first time), else on blog.ofidcrypt.com its own posts: each domain opens on its own brand, so Giddy's posts
   don't show on the OFiDCrypt blog until All or Giddy's is picked (Madden, Jan 2, 2027: posts "set to giddy but are still
   showing in OFiDCrypt ... on entry"). The address keeps ?brand= so a shared link opens on the same pick.
   window.LiquidityBlogBrand = { get(), set(brand), host, name(brand) }; a change fires "liquidity:blog-brand" on window
   (the bell's notes follow it, liquidity/blog-bell.js). Loaded on every blog page. No libraries. */
(function (root) {
  "use strict";
  const doc = root.document;
  const door = root.LiquidityBlogDoor || null;   // set only on blog.giddys.ca (and a preview opened with ?door=giddys)
  const HOST = door ? "giddys" : "ofidcrypt";    // whose blog this domain is
  const START = HOST;                            // what the page shows with no ?brand=: the domain's own posts
  const BRANDS = {
    ofidcrypt: { name: "OFiDCrypt", logo: "/brands/ofidcrypt/media/ofidcrypt-logo.webp", home: "https://www.ofidcrypt.com/", docs: "https://docs.ofidcrypt.com/" },
    giddys: { name: "Giddy\u2019s", logo: "/brands/ofidcrypt/media/giddys-logo.webp", home: "https://giddys.ca/", docs: "https://docs.ofidcrypt.com/giddys/overview" },
  };
  const BOTH = "OFiDCrypt + Giddy\u2019s";
  const name = (b) => (BRANDS[b] ? BRANDS[b].name : BOTH);
  const valid = (b) => b === "all" || !!BRANDS[b];

  const chips = doc.querySelector(".brand-chips");   // on the post list only
  const asked = new URLSearchParams(root.location.search).get("brand");
  let current = valid(asked) ? asked : door ? door.brand : START;
  const hasBrand = (el, b) => b === "all" || (el.dataset.brands || "ofidcrypt").split(" ").includes(b);

  // A link to another blog page keeps the pick (the domain's own starting pick needs no ?brand=)
  function carry(href, b) {
    const url = new URL(href, root.location.href);
    b === START ? url.searchParams.delete("brand") : url.searchParams.set("brand", b);
    return (url.pathname.split("/").pop() || ".") + url.search;
  }

  // ---------- the posts: list cards, sidebar and phone menu ----------
  // The sidebar and phone menu show the picked brand's newest posts (and the one being read) and hold the rest behind
  // Show more, which adds more each tap, like the Read list in the Shop app's panel (Madden, Jan 1, 2027: "rather than list
  // them all"), so the phone menu fits without scrolling.
  const SHOWN = 5, STEP = 10;   // five, as in the Shop app panel (POSTS_SHOWN, liquidity/side-panel/giddys-panel.js)
  let limit = SHOWN;
  function posts(b) {
    const cards = [...doc.querySelectorAll(".post-grid .post-card")];
    cards.forEach((c) => { c.hidden = !hasBrand(c, b); });
    const count = doc.querySelector("[data-post-count]");   // the list's "35 posts" counts what the pick shows
    if (count) { const n = cards.filter((c) => !c.hidden).length; count.textContent = n + (n === 1 ? " post" : " posts"); }
    doc.querySelectorAll(".side, #menu").forEach((nav) => {
      let n = 0;
      nav.querySelectorAll("a[data-year]").forEach((a) => {
        const here = a.getAttribute("aria-current") === "page";
        if (hasBrand(a, b) && !here) n++;
        a.hidden = !here && (!hasBrand(a, b) || n > limit);
      });
      const more = nav.querySelector("[data-more]");
      if (more) more.hidden = n <= limit;
      nav.querySelectorAll(".side-group[data-year]").forEach((h) => { h.hidden = !nav.querySelector(`a[data-year="${h.dataset.year}"]:not([hidden])`); });
      nav.querySelectorAll("a[data-year], a[data-all]").forEach((a) => a.setAttribute("href", carry(a.getAttribute("href"), b)));
    });
    if (chips) chips.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.brand === b)));
  }

  // ---------- the page around them: header, titles, heading, lower bar ----------
  function page(b) {
    const brand = doc.querySelector(".header .brand");
    if (brand) {
      const logos = BRANDS[b] ? [b] : ["ofidcrypt", "giddys"];
      brand.classList.toggle("brand-pair", logos.length > 1);
      brand.setAttribute("aria-label", name(b) + " Blog home");
      brand.setAttribute("href", carry("./", b));
      brand.innerHTML = '<span class="brand-logos">' + logos.map((id) => `<img src="${BRANDS[id].logo}" alt="" width="36" height="36">`).join("") + "</span>"
        + (BRANDS[b] ? name(b) + " " : "") + '<span class="brand-sub">Blog</span>';
    }
    doc.title = doc.title.replace(/\|\s*(OFiDCrypt \+ Giddy\u2019s|OFiDCrypt|Giddy\u2019s)(\s+Blog)?\s*$/, (m, who, blog) => "| " + name(b) + (blog ? " Blog" : ""));
    // The post list's brand line and heading (a post page's crumb is a link back to the list, and stays)
    const crumb = [...doc.querySelectorAll("main .crumb")].find((p) => !p.querySelector("a"));
    const h1 = crumb && crumb.nextElementSibling && crumb.nextElementSibling.tagName === "H1" ? crumb.nextElementSibling : null;
    if (crumb) { crumb.textContent = name(b); crumb.classList.toggle("brand-fade", b === "all"); }
    if (h1) h1.classList.toggle("brand-fade", b === "all");
    bar(b);
  }
  function bar(b) {
    const tabs = doc.querySelector(".tabs-labelled");
    if (!tabs) return;
    const own = BRANDS[b] || BRANDS[HOST];   // All: the domain's own brand
    const set = (sel, href, label) => { const a = tabs.querySelector(sel); if (!a) return; a.href = href; if (label) { a.setAttribute("aria-label", label); a.title = label; } };
    set('[data-link="home"]', own.home, own.name + " home");
    set('[data-link="blog"]', carry("./", b));
    set('[data-link="docs"]', own.docs);
    tabs.querySelectorAll(".tab-switch a[data-brand]").forEach((a) => {
      a.setAttribute("aria-pressed", String(b === "all" || a.dataset.brand === b));
      a.href = carry("./", a.dataset.brand);
    });
  }

  // ---------- changing it ----------
  function set(b, fromUser) {
    if (!valid(b)) b = "all";
    if (!chips && fromUser) { root.location.href = carry("./", b); return; }   // a post page: open the list on that pick
    if (b !== current) limit = SHOWN;   // a new pick starts short again
    current = b;
    if (chips) chips.hidden = false;
    posts(b);
    page(b);
    if (fromUser) {
      const url = new URL(root.location.href);
      b === START ? url.searchParams.delete("brand") : url.searchParams.set("brand", b);
      root.history.replaceState(null, "", url);
      if (door) door.pick(b);
    }
    root.dispatchEvent(new CustomEvent("liquidity:blog-brand", { detail: { brand: b } }));
  }

  root.LiquidityBlogBrand = Object.freeze({ get: () => current, set: (b) => set(b, true), host: HOST, name });

  if (chips) chips.addEventListener("click", (e) => { const x = e.target.closest("button[data-brand]"); if (x) set(x.dataset.brand, true); });
  // The lower bar's logos pick in place on the post list, and open the list on that pick from a post
  const switcher = doc.querySelector(".tabs-labelled .tab-switch");
  if (switcher) switcher.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-brand]");
    if (!a) return;
    e.preventDefault();
    set(a.dataset.brand, true);
  });
  doc.addEventListener("click", (e) => { if (e.target.closest("[data-more]")) { limit += STEP; posts(current); } });
  set(current, false);
})(window);
