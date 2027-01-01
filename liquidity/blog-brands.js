/* The blog's brand pick (blog.ofidcrypt.com): All, Giddy's or OFiDCrypt. Each post card and each post line in the sidebar and
   the phone menu carries its brands in data-brands (blog/src/render.mjs, from the post's "brands" line), so a pick shows only that
   brand's posts everywhere on the page, and a year in the sidebar with none left is hidden too (Madden, Jan 1, 2027: the left
   list should "hide and show the relevant posts as per categorized instead of being hardcoded").
   Where the pick comes from: ?brand=giddys in the address (the Giddy's Shop app's Read list uses it), or on blog.giddys.ca the
   reader's pick there (liquidity/blog-door.js). With neither, every post shows and the chips stay hidden, as before (Madden,
   Dec 27); set ALWAYS to true to show the chips always. The chips are on the post list only; a post page's sidebar follows the
   same pick, and the page being read always stays in the list. Loaded on every blog page. No libraries. */
(function () {
  "use strict";
  const ALWAYS = false;
  const door = window.LiquidityBlogDoor;   // blog.giddys.ca opens on Giddy's posts, or on all if the reader picked that
  const asked = new URLSearchParams(location.search).get("brand") || (door ? door.brand : null);
  const chips = document.querySelector(".brand-chips");
  const ids = ["all", ...new Set([...document.querySelectorAll("[data-brands]")].flatMap((el) => el.dataset.brands.split(" ")).filter(Boolean))];
  const hasBrand = (el, brand) => brand === "all" || (el.dataset.brands || "ofidcrypt").split(" ").includes(brand);

  // The sidebar and the phone menu: each post line, then each year's heading when none of its posts is left
  function lists(brand) {
    document.querySelectorAll(".side, #menu").forEach((nav) => {
      nav.querySelectorAll("a[data-year]").forEach((a) => { a.hidden = !hasBrand(a, brand) && a.getAttribute("aria-current") !== "page"; });
      nav.querySelectorAll(".side-group[data-year]").forEach((h) => {
        h.hidden = !nav.querySelector(`a[data-year="${h.dataset.year}"]:not([hidden])`);
      });
      // Off blog.giddys.ca the pick lives in the address, so the list's links carry it to the next page
      if (!door) nav.querySelectorAll("a[data-year], a[data-all]").forEach((a) => {
        const url = new URL(a.getAttribute("href"), location.href);
        brand === "all" ? url.searchParams.delete("brand") : url.searchParams.set("brand", brand);
        a.setAttribute("href", (url.pathname.split("/").pop() || ".") + url.search);
      });
    });
  }

  function show(brand, push) {
    if (!ids.includes(brand)) brand = "all";
    lists(brand);
    if (chips) {
      chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.brand === brand)));
      document.querySelectorAll(".post-grid .post-card").forEach((c) => { c.hidden = !hasBrand(c, brand); });
    }
    if (push) {
      const url = new URL(location.href);
      brand === "all" ? url.searchParams.delete("brand") : url.searchParams.set("brand", brand);
      history.replaceState(null, "", url);
    }
  }

  if (!ALWAYS && !asked) return;   // every post shows and the chips stay hidden
  if (chips) {
    chips.hidden = false;
    chips.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-brand]");
      if (!b) return;
      show(b.dataset.brand, true);
      if (door && (b.dataset.brand === "all" || b.dataset.brand === "giddys")) door.pick(b.dataset.brand);
    });
  }
  show(asked || "all", false);
})();
