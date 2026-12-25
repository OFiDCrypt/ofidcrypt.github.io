/* Liquidity core: menu sheet and reveal motion. No styling or brand content here. */
{
  const btn = document.querySelector(".menu-btn");
  const sheet = document.getElementById("menu");
  const isOpen = () => btn.getAttribute("aria-expanded") === "true";
  const setMenu = (open) => {
    btn.setAttribute("aria-expanded", String(open));
    sheet.classList.toggle("is-open", open);
    document.body.classList.toggle("is-locked", open);
  };
  if (btn && sheet) {
    btn.addEventListener("click", () => setMenu(!isOpen()));
    sheet.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });
    matchMedia("(min-width: 900px)").addEventListener("change", (m) => { if (m.matches) setMenu(false); });

    // Any touch, click or scroll outside the open menu closes it, empty space included (Madden, Dec 25). That first tap only
    // closes the menu: it doesn't also follow a link or press a button under the finger. The menu button keeps its own toggle.
    let eat = 0;
    const outside = (t) => !sheet.contains(t) && !btn.contains(t);
    document.addEventListener("pointerdown", (e) => {
      if (!isOpen() || !outside(e.target)) return;
      setMenu(false);
      eat = Date.now();
    }, true);
    document.addEventListener("click", (e) => {
      if (eat && Date.now() - eat < 800 && outside(e.target)) { e.preventDefault(); e.stopPropagation(); }
      eat = 0;
    }, true);
    document.addEventListener("wheel", (e) => { if (isOpen() && outside(e.target)) setMenu(false); }, { capture: true, passive: true });

    // Swipe the menu up to close it. It follows the finger and fades as it goes; let go past a quarter of its height, or with a
    // quick flick, and it carries on up behind the header and closes; otherwise it settles back down.
    let drag = null;
    sheet.addEventListener("pointerdown", (e) => {
      if (!isOpen() || (e.pointerType === "mouse" && e.button !== 0)) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dy: 0, on: false, t: e.timeStamp, last: e.clientY, lastT: e.timeStamp, v: 0 };
    });
    sheet.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on) {
        if (Math.abs(dy) < 6 || Math.abs(dy) < Math.abs(dx)) return;
        drag.on = true;
        try { sheet.setPointerCapture(e.pointerId); } catch {}
        sheet.style.transition = "none";
      }
      const dt = e.timeStamp - drag.lastT;
      if (dt > 0) drag.v = (e.clientY - drag.last) / dt; // px per ms, up is negative
      drag.last = e.clientY; drag.lastT = e.timeStamp;
      drag.dy = dy < 0 ? dy : dy / 4; // pulling down only stretches a little
      const h = sheet.offsetHeight || 1;
      sheet.style.transform = `translateY(${drag.dy}px)`;
      sheet.style.opacity = String(Math.max(0, 1 + Math.min(0, drag.dy) / h));
    });
    const letGo = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (!d.on) return;
      eatSheetClick = Date.now(); // a swipe is never a tap on a link
      if (e.timeStamp - d.lastT > 120) d.v = 0; // the finger stopped before it lifted: no flick
      const h = sheet.offsetHeight || 1;
      const quick = d.dy < -40 && e.timeStamp - d.t < 300; // a short, fast flick
      if (d.dy < -h / 4 || d.v < -0.5 || quick) {
        // carry on up from where the finger left it, then close
        sheet.style.transition = "transform 200ms ease-out, opacity 200ms ease-out";
        sheet.style.transform = `translateY(${-h}px)`;
        sheet.style.opacity = "0";
        setTimeout(() => {
          sheet.style.transition = "none";
          setMenu(false);
          sheet.style.transform = ""; sheet.style.opacity = "";
          sheet.offsetHeight; // apply the closed place before the transition comes back
          sheet.style.transition = "";
        }, 210);
      } else {
        sheet.style.transition = ""; sheet.style.transform = ""; sheet.style.opacity = ""; // settles back
      }
    };
    sheet.addEventListener("pointerup", letGo);
    sheet.addEventListener("pointercancel", letGo);
    let eatSheetClick = 0;
    sheet.addEventListener("click", (e) => {
      if (eatSheetClick && Date.now() - eatSheetClick < 800) { e.preventDefault(); e.stopImmediatePropagation(); }
      eatSheetClick = 0;
    }, true);
  }

  // ---------- Page lock: the page behind an open panel never scrolls (all panels, one place) ----------
  // Every panel that covers the page (the menu, the Ask Giddy chat, the shop's sheets, the wallet's sheets, docs search)
  // puts body.is-locked on while it is open. overflow: hidden alone doesn't stop an iPhone: Safari still scrolls the page
  // under a finger, its bars grow and shrink, and fixed panels such as the chat drawer jump and flicker (Madden, Dec 25).
  // So while the class is on, a finger or wheel only scrolls something inside the page that can itself scroll (the chat's
  // messages, a sheet's body, a photo strip); everything else is held still. The page keeps its place, nothing is moved
  // or re-laid out, and panels that toggle the class need no change. core.css adds the html side (overflow, overscroll).
  {
    const locked = () => document.body.classList.contains("is-locked");
    // Is there something between the touch and the page that can scroll on its own?
    const canScroll = (t) => {
      for (let el = t instanceof Element ? t : t?.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        const s = getComputedStyle(el);
        if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) return true;
        if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) return true;
      }
      return false;
    };
    const hold = (e) => { if (locked() && e.cancelable && !canScroll(e.target)) e.preventDefault(); };
    document.addEventListener("touchmove", hold, { passive: false });
    document.addEventListener("wheel", hold, { passive: false });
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
