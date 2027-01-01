/* The blog's brand chips (blog.ofidcrypt.com, the post list): All, Giddy's and OFiDCrypt. Each post card carries its brands in
   data-brands (blog/src/render.mjs, from the post's "brands" line). A chip shows only that brand's posts; ?brand=giddys in the
   address opens on that chip (the side panel's "All posts" link uses it). Without this file every post shows, as before.
   For now (Madden, Dec 27: the side panel is the Android app's only) the chips show only when the address carries ?brand=,
   that is, when someone comes from the app's Read list; the blog looks as before for everyone else. To show them always,
   set ALWAYS to true. On blog.giddys.ca they always show, opening on Giddy's (liquidity/blog-door.js). */
(function () {
  "use strict";
  const ALWAYS = false;
  const chips = document.querySelector(".brand-chips");
  if (!chips) return;
  const door = window.LiquidityBlogDoor;   // blog.giddys.ca opens on Giddy's posts, or on all if the reader picked that (liquidity/blog-door.js)
  const asked = new URLSearchParams(location.search).get("brand") || (door ? door.brand : null);
  if (!ALWAYS && !asked) return;   // the chips stay hidden and every post shows
  const cards = [...document.querySelectorAll(".post-grid .post-card")];
  const ids = [...chips.querySelectorAll("button")].map((b) => b.dataset.brand);
  const show = (brand, push) => {
    if (!ids.includes(brand)) brand = "all";
    chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.brand === brand)));
    cards.forEach((c) => { c.hidden = brand !== "all" && !(c.dataset.brands || "ofidcrypt").split(" ").includes(brand); });
    if (push) {
      const url = new URL(location.href);
      brand === "all" ? url.searchParams.delete("brand") : url.searchParams.set("brand", brand);
      history.replaceState(null, "", url);
    }
  };
  chips.hidden = false;
  chips.addEventListener("click", (e) => { const b = e.target.closest("button[data-brand]"); if (b) { show(b.dataset.brand, true); if (door && (b.dataset.brand === "all" || b.dataset.brand === "giddys")) door.pick(b.dataset.brand); } });
  show(asked || "all", false);
})();
