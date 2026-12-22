/* Liquidity plug-in slot: the lower nav's Ask Giddy button.
   Off (today): the button stays a plain link to the docs, as it is now.
   On: a tap opens the shared help chat module (the same one Giddy's Blinko uses) instead.
   The switch and the module's address live here only, so every page with the lower nav behaves the same.
   Module contract: export function mount({ anchor, page }) returning { open(), close(), isOpen() }.
   anchor is the lower nav: the panel slides up out of its top edge (Trip Sheet style), inset to where the nav's corners curve. */
(() => {
  const ASK_GIDDY = {
    on: false, // turn on only once the chat module is shared and the chat route is switched on
    module: "/liquidity/chat/chat.js", // shared help chat module (not built yet)
  };
  const link = document.querySelector(".tabs [data-ask-giddy]");
  if (!link || !ASK_GIDDY.on) return;
  link.setAttribute("aria-haspopup", "dialog");
  let chat = null;
  link.addEventListener("click", async (e) => {
    e.preventDefault();
    try {
      chat ??= (await import(ASK_GIDDY.module)).mount({ anchor: link.closest(".tabs"), page: location.pathname });
      if (chat.isOpen?.()) chat.close?.(); else chat.open();
    } catch {
      location.href = link.href; // module missing or broken: fall back to the docs link
    }
  });
})();
