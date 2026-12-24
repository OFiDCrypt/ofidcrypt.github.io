/* Liquidity core: menu sheet and reveal motion. No styling or brand content here. */
{
  const btn = document.querySelector(".menu-btn");
  const sheet = document.getElementById("menu");
  const setMenu = (open) => {
    btn.setAttribute("aria-expanded", String(open));
    sheet.classList.toggle("is-open", open);
    document.body.classList.toggle("is-locked", open);
  };
  if (btn && sheet) {
    btn.addEventListener("click", () => setMenu(btn.getAttribute("aria-expanded") !== "true"));
    sheet.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });
    matchMedia("(min-width: 900px)").addEventListener("change", (m) => { if (m.matches) setMenu(false); });
  }

  const items = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    items.forEach((el) => io.observe(el));
  } else {
    items.forEach((el) => el.classList.add("is-in"));
  }

  // Every footer gets a small Docs link (one place for all pages), before Privacy, unless the page already has one.
  const fnav = document.querySelector(".footer nav");
  if (fnav && !fnav.closest(".footer").querySelector('a[href^="https://docs.ofidcrypt.com"]')) {
    const docs = document.createElement("a");
    docs.href = "https://docs.ofidcrypt.com/";
    docs.textContent = "Docs";
    const privacy = [...fnav.querySelectorAll("a")].find((x) => /privacy/i.test(x.textContent));
    fnav.insertBefore(docs, privacy || null);
  }

  // The © year: #year on older footers, every .sf-year on the shared ones (a page can carry more than one).
  document.querySelectorAll("#year, .sf-year").forEach((el) => { el.textContent = new Date().getFullYear(); });
}
