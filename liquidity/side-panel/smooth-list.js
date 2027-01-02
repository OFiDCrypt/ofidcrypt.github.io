/* Smooth list: a list whose rows never just pop in (Madden, Jan 2, 2027: "I just hate hard display in app"; "Make sure it looks
   nice and smooth between tabs too as cards and positions will change"). Used by the side panel's Read list (giddys-panel.js).

     const rows = smoothList(box, { count: 5, placeholder: () => node })
     rows.wait()          while nothing has come yet: placeholder rows of the real rows' size under the shared holo pass
                          (liquidity/loading.css: .lq-loader--holo-pass on the box, .lq-ph shapes inside each placeholder)
     rows.show(items)     items: [{ key, sig, make() }] in order. A row whose key and sig are already there is kept as it is (its
                          picture isn't loaded again); a kept row that changed place slides to its new place; a new row fades up
                          (the shared .lq-reveal), a little after the one before it; a row that goes fades out where it was; and
                          the box eases from its old height to its new one, so nothing under it jumps. The same list again does nothing.

   Motion off (prefers-reduced-motion): the placeholders show without the light pass, and the new rows simply replace the old.
   No app words here and no styles of its own beyond the two classes in side-panel.css (.sl-leave, .sl-moving). */

export const MOVE_MS = 320, FADE_MS = 220, STAGGER_MS = 45;

const calm = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const LOADER = ["lq-loader", "lq-loader--holo-pass"];

export function smoothList(box, { count, placeholder }) {
  let timer = 0;
  const rows = () => [...box.children].filter((n) => n.dataset.key && !n.classList.contains("sl-leave"));

  // Ends a slide or fade still under way, so a new one starts from where the rows are now
  function settle() {
    clearTimeout(timer);
    box.querySelectorAll(":scope > .sl-leave").forEach((n) => n.remove());
    box.classList.remove("sl-moving");
    box.style.height = box.style.transition = "";
    rows().forEach((n) => { n.style.transform = n.style.transition = ""; n.classList.remove("lq-reveal"); n.style.animationDelay = ""; });
  }
  function loading(on) {
    LOADER.forEach((c) => box.classList.toggle(c, on && !calm()));
    on ? box.setAttribute("aria-busy", "true") : box.removeAttribute("aria-busy");
  }

  function wait() {
    if (rows().length) return;   // rows already here stay until the new ones come
    box.replaceChildren(...Array.from({ length: count }, (_, i) => {
      const n = placeholder();
      n.dataset.key = `sl-wait-${i}`;
      n.setAttribute("aria-hidden", "true");
      return n;
    }));
    loading(true);
  }

  function show(items) {
    const old = rows();
    const same = old.length === items.length && old.every((n, i) => n.dataset.key === items[i].key && n.dataset.sig === items[i].sig);
    if (same) return;
    const boxAt = box.getBoundingClientRect();
    const first = new Map(old.map((n) => [n, n.getBoundingClientRect()]));
    const h0 = boxAt.height;
    settle();

    const byKey = new Map(old.map((n) => [n.dataset.key, n]));
    const kept = new Set(), entering = [];
    const next = items.map((it) => {
      const had = byKey.get(it.key);
      if (had && had.dataset.sig === it.sig) { kept.add(had); return had; }
      const n = it.make();
      n.dataset.key = it.key;
      n.dataset.sig = it.sig;
      entering.push(n);
      return n;
    });
    const leaving = old.filter((n) => !kept.has(n));
    loading(false);

    if (calm()) { box.replaceChildren(...next); return; }

    // The rows that go stay where they were, out of the flow, while they fade
    leaving.forEach((n) => {
      const r = first.get(n);
      Object.assign(n.style, { position: "absolute", left: `${r.left - boxAt.left - box.clientLeft}px`, top: `${r.top - boxAt.top - box.clientTop}px`, width: `${r.width}px`, margin: "0" });
    });
    box.replaceChildren(...next, ...leaving);

    const h1 = box.getBoundingClientRect().height;
    box.classList.add("sl-moving");
    box.style.height = `${h0}px`;
    // Each kept row starts drawn where it was (invert), then slides to where it is now (play)
    next.forEach((n) => {
      const was = first.get(n);
      if (!was) return;
      const dy = was.top - n.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5) n.style.transform = `translateY(${dy}px)`;
    });
    entering.forEach((n, i) => { n.style.animationDelay = `${i * STAGGER_MS}ms`; n.classList.add("lq-reveal"); });
    void box.offsetHeight;   // the starting places above are drawn before the moves below begin
    box.style.transition = `height ${MOVE_MS}ms cubic-bezier(.4, 0, .2, 1)`;
    box.style.height = `${h1}px`;
    next.forEach((n) => { if (n.style.transform) { n.style.transition = `transform ${MOVE_MS}ms cubic-bezier(.4, 0, .2, 1)`; n.style.transform = ""; } });
    leaving.forEach((n) => n.classList.add("sl-leave"));
    timer = setTimeout(settle, Math.max(MOVE_MS, FADE_MS, 260 + entering.length * STAGGER_MS) + 40);
  }

  return { wait, show };
}
