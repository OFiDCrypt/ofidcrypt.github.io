/* The blog's brand chips (blog.ofidcrypt.com, the post list): All, Giddy's and OFiDCrypt. Each post card carries its brands in
   data-brands (blog/src/render.mjs, from the post's "brands" line). A chip shows only that brand's posts; ?brand=giddys in the
   address opens on that chip (the side panel's "All posts" link uses it). Without this file every post shows, as before. */
(function () {
  "use strict";
  const chips = document.querySelector(".brand-chips");
  if (!chips) return;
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
  chips.addEventListener("click", (e) => { const b = e.target.closest("button[data-brand]"); if (b) show(b.dataset.brand, true); });
  show(new URLSearchParams(location.search).get("brand") || "all", false);
})();
