/* Liquidity plug-in slot: the lower nav's Ask Giddy button.
   Off (today): the button stays a plain link to the docs, as it is now.
   On: a tap opens the site's help chat panel instead. The panel is the site's own presentation (slides out of the
   lower nav, Trip Sheet style) built on the shared chat core that Giddy's Blinko also uses; the game keeps its own
   side-drawer presentation on the same core.
   The switch and the module's address live here only, so every page with the lower nav behaves the same.
   Module contract: export function mount({ anchor, page }) returning { open(), close(), isOpen() }.
   anchor is the lower nav: the panel slides up out of its top edge (Trip Sheet style), inset to where the nav's corners curve. */
(() => {
  const ASK_GIDDY = {
    on: true, // Madden's "Publish Ask Giddy", 11:34 UTC Dec 23. false = the button goes back to being a link to the docs
    module: "/liquidity/chat/site-panel.js", // the site's panel on the shared chat core
  };
  const link = document.querySelector(".tabs [data-ask-giddy]");
  if (!link || !ASK_GIDDY.on) return;
  // On: the button only opens the panel. Its docs address comes off the link, so no tap, long press or
  // host page can follow it; the docs open only if the panel can't load.
  const docs = link.href;
  link.removeAttribute("href");
  link.setAttribute("role", "button");
  link.setAttribute("tabindex", "0");
  link.setAttribute("aria-haspopup", "dialog");
  link.style.cursor = "pointer";
  let chat = null;
  const toggle = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      chat ??= (await import(ASK_GIDDY.module)).mount({ anchor: link.closest(".tabs"), page: location.pathname });
      if (chat.isOpen?.()) chat.close?.(); else chat.open();
    } catch {
      location.href = docs; // panel missing or broken: go to the docs instead
    }
  };
  link.addEventListener("click", toggle, true);
  link.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") toggle(e); });
})();
