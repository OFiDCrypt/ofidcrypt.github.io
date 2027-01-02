/* Liquidity core: the shared page lock, menu sheet and reveal motion. No styling or brand content here.

   Sections, in order:
     1. Page lock   window.LiquidityPageLock: one lock for every panel that covers the page (counted by owner)
     2. Menu sheet  open, close on any touch outside, swipe up to close
     3. Finger hold while the page is locked (iPhone)
     4. Reveal motion, picture fade-in, footer Docs link, footer year
     5. Account spot and Leaderboard link: the signed-in picture (header on desktop, menu on phones) on every page;
        with the side panel on (liquidity/side-panel/), the picture opens the panel instead */

// ---------- 1. Page lock ----------
// Every panel that covers the page (the menu, the Ask Giddy chat, the shop's sheets, the wallet's sheets, docs search) asks
// for the lock while it is open and gives it back when it closes. The page stays locked while ANY panel still holds it, so
// closing one panel can't unlock the page under another (before, each panel switched body.is-locked on and off itself).
//   LiquidityPageLock.set(owner, on)   owner: a short name for the panel ("menu", "ask-giddy", "shop-sheet", ...)
//   LiquidityPageLock.isLocked()       true while any panel holds it
// body.is-locked is still the switch the CSS and section 3 read, so a page that sets the class by hand keeps working.
window.LiquidityPageLock = window.LiquidityPageLock || (() => {
  const owners = new Set();
  return {
    set(owner, on) {
      if (on) owners.add(owner); else owners.delete(owner);
      document.body?.classList.toggle("is-locked", owners.size > 0);
    },
    isLocked: () => owners.size > 0,
  };
})();

// ---------- 2. Menu sheet ----------
{
  const btn = document.querySelector(".menu-btn");
  const sheet = document.getElementById("menu");
  const isOpen = () => btn.getAttribute("aria-expanded") === "true";
  const setMenu = (open) => {
    btn.setAttribute("aria-expanded", String(open));
    sheet.classList.toggle("is-open", open);
    LiquidityPageLock.set("menu", open);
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
    // A menu taller than the screen scrolls instead (a long docs or blog list): the swipe is off there, and the finger scrolls
    // it, because a scroll read as a swipe faded the menu until the page showed through it (Madden, Jan 1, 2027, iPhone).
    const scrolls = () => sheet.scrollHeight > sheet.clientHeight + 1;
    const fit = () => sheet.classList.toggle("can-scroll", scrolls());
    if (window.ResizeObserver) new ResizeObserver(fit).observe(sheet);
    sheet.addEventListener("toggle", fit, true);   // a docs group folding open or shut
    let drag = null;
    sheet.addEventListener("pointerdown", (e) => {
      if (!isOpen() || scrolls() || (e.pointerType === "mouse" && e.button !== 0)) return;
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

  // ---------- 3. Finger hold while the page is locked ----------
  // While the page lock is on (section 1), overflow: hidden alone doesn't stop an iPhone: Safari still scrolls the page
  // under a finger, its bars grow and shrink, and fixed panels such as the chat drawer jump and flicker (Madden, Dec 25).
  // So while the class is on, a finger or wheel only scrolls something inside the page that can itself scroll (the chat's
  // messages, a sheet's body, a photo strip); everything else is held still. The page keeps its place, nothing is moved
  // or re-laid out. core.css adds the html side (overflow, overscroll).
  {
    const locked = () => document.body.classList.contains("is-locked");
    // The nearest thing between the touch and the page that can scroll on its own along this axis
    const scroller = (t, axis) => {
      for (let el = t instanceof Element ? t : t?.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        const s = getComputedStyle(el);
        if (axis === "y" && /(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) return el;
        if (axis === "x" && /(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) return el;
      }
      return null;
    };
    // A finger may scroll such a thing, but not past its ends: there an iPhone hands the rest of the move to the page
    // (with the keyboard up it slides the whole view, which is the chat's flicker), so at an end the move is held too.
    let lastX = 0, lastY = 0; // where the finger was at its last move (the direction is this move's, not the whole swipe's)
    document.addEventListener("touchstart", (e) => { const t = e.touches[0]; if (t) { lastX = t.clientX; lastY = t.clientY; } }, { passive: true });
    const hold = (e) => {
      if (!locked() || !e.cancelable) return;
      // A slider (the swap sheet's amount slider) drags with its own sideways moves: holding them stopped the drag, so the thumb
      // only jumped to a tap (Madden, Dec 29: "doesn't grab and slide smoothly"). It moves no page, so it is left alone.
      if (e.target instanceof Element && e.target.closest('input[type="range"], [data-own-drag]')) return;
      let dx, dy;
      if (e.type === "wheel") { dx = -e.deltaX; dy = -e.deltaY; } // same sign as a finger: positive = content moves down
      else {
        const t = e.touches[0]; if (!t) return;
        dx = t.clientX - lastX; dy = t.clientY - lastY; lastX = t.clientX; lastY = t.clientY;
        if (!dx && !dy) return;
      }
      const axis = Math.abs(dy) >= Math.abs(dx) ? "y" : "x";
      const el = scroller(e.target, axis);
      if (!el) { e.preventDefault(); return; }
      const d = axis === "y" ? dy : dx;
      const pos = axis === "y" ? el.scrollTop : el.scrollLeft;
      const end = axis === "y" ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
      if ((d > 0 && pos <= 0) || (d < 0 && pos >= end - 1)) e.preventDefault(); // already at that end
    };
    document.addEventListener("touchmove", hold, { passive: false });
    document.addEventListener("wheel", hold, { passive: false });
  }

  // ---------- 4. Reveal motion, picture fade-in, footer Docs link, footer year ----------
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

  // Pictures marked .fade-in fade in once loaded (core.css), never pop in. One that has already loaded shows at once.
  document.querySelectorAll("img.fade-in").forEach((img) => {
    const show = () => img.classList.add("is-loaded");
    if (img.complete && img.naturalWidth) show();
    else { img.addEventListener("load", show, { once: true }); img.addEventListener("error", show, { once: true }); }
  });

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
  // ---------- 5. Account spot and Leaderboard link ----------
  // One place for every page, like the footer Docs link: no page carries this markup itself.
  //   Desktop: a picture (.account-chip) first in the header's .tools, beside the links.
  //   Phones (the header is full there): a row first in the menu (picture and name, or "Sign in"), and a green signed-in dot
  //   on the menu button's corner while signed in (Dec 30). Signed out, each opens sign-in on the Leaderboard page.
  // It knows nothing about how sign-in works. Whatever sign-in the site uses (liquidity/account/sign-in.js on the Leaderboard
  // page today) calls LiquidityAccount.set({ name, picture }) on sign-in and LiquidityAccount.set(null) on sign-out; the state is
  // kept in this browser ("lq:account-chip"), so every page shows it at once. Styles: .account-chip etc. in core.css.
  // Leaderboard: a link after Blinko in the menu and the footer's Giddy's list, unless the page has one. On desktop the picture
  // itself opens the Leaderboard, so the header links stay as they are.
  {
    const KEY = "lq:account-chip";
    // A host can point it at its own board page with <meta name="liquidity-board" content="..."> (the Giddy's Shop app: its Points tab)
    const BOARD = document.querySelector('meta[name="liquidity-board"]')?.content || "https://giddys.ca/leaderboard.html";
    const onBoard = /\/leaderboard(\.html)?$/.test(location.pathname) || new URL(BOARD, location.href).pathname === location.pathname;
    // A host with no menu (<meta name="liquidity-header" content="account">, the Giddy's Shop app, Madden Dec 27): the header's
    // account button takes the menu button's place at every width, with "Sign in" or the name beside the picture (core.css)
    if (document.querySelector('meta[name="liquidity-header"][content="account"]')) document.documentElement.dataset.header = "account";
    // A site with its own sign-in and no account spot opts out with data-account="off" on <html> (the admin site: admin/admin-nav.js
    // sets it, Jan 2, 2027). Nothing is drawn then, in the header, the menu or the Leaderboard links; LiquidityAccount still answers.
    const off = document.documentElement.dataset.account === "off";
    // A page with the side panel (<meta name="liquidity-side-panel" content="on">, the Giddy's Shop app first, Madden Dec 27): the
    // picture is the panel's opener. It sits first in the header, before the brand, at every width, and a tap opens the panel
    // (liquidity/side-panel/giddys-panel.js catches the tap; its link still points at the Leaderboard if that file doesn't load).
    // The menu button and its sheet aren't shown there (core.css).
    const sidePanel = !!document.querySelector('meta[name="liquidity-side-panel"][content="on"]');
    if (sidePanel) document.documentElement.dataset.sidePanel = "on";
    const signInHref = onBoard ? "#points" : BOARD + "#points";   // signed in or out, the picture opens the Leaderboard
    // The way in to the one account (Madden, Jan 2, 2027: "a Sign in or Open a store link in the OFiDCrypt and Giddy's
    // headers, so people can find the sign-up"). The sign-up page (pages/signup.html on www.ofidcrypt.com) is the account
    // page: sign in with an emailed code, the checkout profile, a store and Concierge, all on the one account.
    //   OFiDCrypt pages: the picture / "Sign in" opens the sign-up page (signed in: "Your account"), and "Open a store" is
    //   the last of the header's links on computers and the last row of the phone menu.
    //   Giddy's pages: the picture still opens the Leaderboard (the same account, with the points Giddy's pages are about),
    //   and "Open a store" is the last row of the phone menu. The computer header is already full of links there.
    //   The Giddy's Shop app (side panel or its own board page) is left as it was.
    // A link to another of our sites carries the sign-in across (LiquidityAccountSession.goTo, the #acct= hand-off).
    const ofid = !sidePanel && !document.querySelector('meta[name="liquidity-board"]') &&
      (/(^|\.)ofidcrypt\.com$/.test(location.hostname) ||
        (!/(^|\.)giddys\.ca$/.test(location.hostname) && document.querySelector(".site-footer[data-brand]")?.dataset.brand === "ofidcrypt"));
    const onSignup = /\/pages\/signup(\.html)?$/.test(location.pathname);
    const SIGNUP = /(^|\.)ofidcrypt\.com$|pages\.dev$|^localhost$/.test(location.hostname) ? "/pages/signup" : "https://www.ofidcrypt.com/pages/signup";
    const signupHref = (hash) => (onSignup ? "" : SIGNUP) + (hash || (onSignup ? "#signup" : ""));
    const accountHref = ofid ? signupHref("") : signInHref;
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } };
    let current = read();
    const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5a7 7 0 0 1 14 0"/></svg>';

    const circle = (tag) => {
      const c = document.createElement(tag);
      c.className = "account-chip";
      c.classList.toggle("is-in", !!current);
      if (!current) { c.innerHTML = PERSON; return c; }
      const name = String(current.name || "").trim();
      const initial = document.createElement("span");
      initial.textContent = (name.charAt(0) || "?").toUpperCase();
      c.appendChild(initial);
      if (current.picture) {   // fades in over the initial once loaded, never pops in
        const img = new Image();
        img.alt = ""; img.decoding = "async";
        img.onload = () => img.classList.add("is-ready");
        img.onerror = () => img.remove();
        img.src = current.picture;
        c.appendChild(img);
      }
      return c;
    };
    const paint = () => {
      if (off) return;
      const name = current ? String(current.name || "").trim() || "My account" : "";
      const tools = document.querySelector(".header .tools") || (() => {
        const btn = document.querySelector(".header .menu-btn");
        if (!btn) return null;
        const t = document.createElement("div");
        t.className = "tools";
        btn.replaceWith(t); t.appendChild(btn);
        return t;
      })();
      // With the side panel the picture lives first in the header's row; otherwise first in .tools
      const holder = sidePanel ? document.querySelector(".header .wrap") : tools;
      if (holder) {
        const old = holder.querySelector(":scope > .account-chip");
        const chip = circle("a");
        chip.href = accountHref;
        if (ofid) chip.dataset.ofidAccount = "";
        chip.setAttribute("aria-label", sidePanel ? (current ? name + ": open the menu" : "Open the menu and sign in") : current ? name + (ofid ? ": your account" : ": points and account") : "Sign in");
        chip.title = current ? name : "Sign in";
        if (sidePanel) { chip.classList.add("is-panel-opener"); chip.setAttribute("aria-haspopup", "dialog"); chip.setAttribute("aria-controls", "lq-side-left"); }
        const label = document.createElement("b");   // shown only where the header has no menu (core.css)
        label.className = "account-label";
        label.textContent = current ? name : "Sign in";
        chip.appendChild(label);
        old ? old.replaceWith(chip) : holder.prepend(chip);
      }
      const sheet = document.getElementById("menu");
      if (sheet) {
        const row = document.createElement("a");
        row.className = "account-row";
        row.href = accountHref;
        if (ofid) row.dataset.ofidAccount = "";
        const c = circle("span");
        c.setAttribute("aria-hidden", "true");
        const words = document.createElement("span"), b = document.createElement("b"), small = document.createElement("small");
        b.textContent = current ? name : "Sign in";
        small.textContent = ofid ? (current ? "Your account and store" : "One account to shop and sell")
          : current ? "Your points and account" : "Points and leaderboards";
        words.append(b, small);
        row.append(c, words);
        const old = sheet.querySelector(":scope > .account-row");
        old ? old.replaceWith(row) : sheet.prepend(row);
      }
      document.querySelectorAll(".menu-btn").forEach((btn) => {
        btn.querySelector(".account-badge")?.remove();
        if (!current) return;
        // A green signed-in dot (core.css .account-badge; Madden, Dec 30), no longer the purple initial
        const badge = document.createElement("i");
        badge.className = "account-badge";
        badge.setAttribute("aria-hidden", "true");
        btn.appendChild(badge);
      });
    };

    window.LiquidityAccount = window.LiquidityAccount || {
      set(a) {
        const next = a && (a.name || a.picture) ? { name: a.name || "", picture: a.picture || "" } : null;
        if (JSON.stringify(next) === JSON.stringify(current)) return;
        current = next;
        try { next ? localStorage.setItem(KEY, JSON.stringify(next)) : localStorage.removeItem(KEY); } catch (e) { /* private mode: this page only */ }
        paint();
      },
      get: () => current,
    };
    addEventListener("storage", (e) => { if (e.key === KEY) { current = read(); paint(); } });   // signed in or out in another tab
    paint();

    // Leaderboard link after Blinko, in the menu and the footer's Giddy's list
    if (!off) ["#menu", ".footer nav"].forEach((sel) => {
      document.querySelectorAll(sel).forEach((list) => {
        const blinko = list.querySelector(':scope > a[href="https://giddys.ca/blinko"]');
        if (!blinko || list.querySelector(':scope > a:not(.account-row)[href^="' + BOARD + '"], :scope > a[href="https://giddys.ca/leaderboard"]')) return;
        const a = document.createElement("a");
        a.href = BOARD;
        a.textContent = "Leaderboard";
        if (onBoard) a.setAttribute("aria-current", "page");
        blinko.after(a);
      });
    });

    // "Open a store": the last row of the phone menu on every page, and the last header link on OFiDCrypt computers (see
    // the way-in note above). The sign-up page opens its store setup from #store (liquidity/signup/signup.js).
    if (!off && !sidePanel) {
      const store = (cls) => {
        const a = document.createElement("a");
        a.className = cls;
        a.href = signupHref("#store");
        a.dataset.ofidAccount = "";
        a.textContent = "Open a store";
        return a;
      };
      const sheet = document.getElementById("menu");
      if (sheet && !sheet.querySelector(":scope > .open-store")) sheet.appendChild(store("open-store"));
      const nav = ofid && document.querySelector(".header .nav");
      if (nav && !nav.querySelector(":scope > .open-store")) nav.appendChild(store("open-store"));
    }
    // Our account links to another of our sites go signed in: goTo() adds a one-time #acct= code when this browser is signed
    // in (liquidity/account/session.js); signed out, or on the same site, it's a plain link.
    document.addEventListener("click", (e) => {
      const a = e.target.closest && e.target.closest("a[data-ofid-account]");
      const S = window.LiquidityAccountSession;
      if (!a || !S || !S.signedIn() || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (new URL(a.href, location.href).host === location.host) return;
      e.preventDefault();
      S.goTo(a.href);
    });
  }
}

// ---------- 6. Signed in? One answer for every page (Madden, Dec 30) ----------
// "All app pages should detect signed in account regardless for station side menu and page operations if added later."
// Every page loads the one website session (liquidity/points/site-session.js, after assets/js/site/servers.js), which answers
// "signed in?" the same way everywhere and carries the sign-in across our sites on our own links (#signin=, see that file).
// A page or feature that is only for signed-in accounts asks through LiquidityWhenSignedIn(fn): fn runs once, now if this
// browser is signed in, or later when it signs in (a sign-in carried in from another of our sites lands a moment after load).
// For anything else, listen for the window's "liquidity:account" event ({ detail: { signedIn } }).
// Only on our page domains (and preview addresses): Blinko, docs, blog and admin keep their own sign-ins.
{
  const SESSION = "/liquidity/points/site-session.js?v=2027-01-02a";
  const SERVERS = "/assets/js/site/servers.js";
  // The shared account (Madden, Jan 2, 2027): the account service's sign-in, then its kept session, before the points session
  const SIGN_IN = "/liquidity/account/sign-in.js?v=2027-01-02a";
  const ACCOUNT = "/liquidity/account/session.js?v=2027-01-02a";
  const CODE = "/liquidity/account/code-boxes.js?v=2027-01-02a";   // the six code boxes the sign-in cards use
  const host = location.hostname;
  const ours = /(^|\.)(giddys\.ca|ofidcrypt\.com|cadgold\.ca|expb\.ca|expb\.fun|giddydollar\.(com|ca)|pages\.dev)$|^localhost$/.test(host)
    && !/^(blinko|docs|blog|admin)\./.test(host);
  const load = (src) => new Promise((ok) => {
    if (document.querySelector(`script[src^="${src.split("?")[0]}"]`)) return ok();
    const s = document.createElement("script");
    s.src = src; s.onload = s.onerror = () => ok();
    document.head.appendChild(s);
  });
  // A page's own <script> tag for the session may still be loading: wait for it as well
  const settle = () => new Promise((ok) => (window.LiquiditySiteSession || document.readyState === "complete" ? ok() : addEventListener("load", () => ok(), { once: true })));
  const ready = ours ? load(SERVERS).then(() => load(SIGN_IN)).then(() => load(CODE)).then(() => load(ACCOUNT)).then(() => load(SESSION)).then(settle) : Promise.resolve();
  window.LiquidityWhenSignedIn = (fn) => ready.then(() => {
    const S = window.LiquiditySiteSession;
    if (!S) return;
    let ran = false;
    const go = () => { if (!ran && S.signedIn()) { ran = true; fn(); } };
    go();
    if (!ran) S.onChange(go);
  });
}

// The Daily Wheel slide-out (liquidity/wheel/daily-site.js), back beside the bell (Madden, Dec 31: "The 24 hour notification for
// daily wheel should slide out automatically with a checkbox for do not remind me"). Off Dec 30 to Dec 31 in favour of the bell alone.
// For a browser signed in with an email, on every page but giddys.ca/wheel (the wheel is already on screen there). It opens at
// most once per wheel day, only at a safe moment, and never when the account ticked "Don't remind me" (liquidity/wheel/daily-remind.js);
// the bell keeps listing the spin either way. Remove: delete this block.
window.LiquidityWhenSignedIn(() => {
  if (/^\/wheel(\.html)?\/?$/.test(location.pathname)) return;
  if (!document.querySelector('script[src*="liquidity/wheel/daily-site.js"]')) {
    const s = document.createElement("script");
    s.src = "/liquidity/wheel/daily-site.js?v=2026-12-31a";
    s.defer = true;
    document.head.appendChild(s);
  }
});

// The bell (liquidity/notify/site-bell.js; Madden, Dec 30: "Bell on the website"): for a browser signed in with an email, on every
// page. A guest's page loads nothing more. Signed in: section 6 (the one check, Dec 30).
window.LiquidityWhenSignedIn(() => {
  if (!document.querySelector('script[src*="liquidity/notify/site-bell.js"]')) {
    const s = document.createElement("script");
    s.src = "/liquidity/notify/site-bell.js?v=2027-01-02t1";
    s.defer = true;
    document.head.appendChild(s);
  }
});
