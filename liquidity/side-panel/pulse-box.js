/* ============================================================================================================================
   The Pulse box at the bottom of Settings (Madden, Dec 27: "the Solana heartbeat and health status checks with the indicators").
   The look of Giddy's Blinko's Pulse box (its Account drawer): closed at first, a heartbeat line across the closed row that is
   green with everything up and turns yellow, orange and red as one, two, three or more are down, and an arrow that opens the rows.
   The checks are liquidity/pulse.js; this file only draws them. Styles: .gp-pulse in side-panel.css.

     const box = pulseBox(pulse);   panel.body.append(box.el);   box.refresh();   (each time Settings opens)
   ============================================================================================================================ */

const BEAT = "M0 12 H34 L39 4 L45 20 L51 7 L55 12 H100";   // one heartbeat, drawn across a 100 x 24 box

export function pulseBox(pulse) {
  const el = document.createElement("section");
  el.className = "gp-pulse";
  el.setAttribute("aria-label", "Pulse");
  el.innerHTML = `<button type="button" class="gp-pulse-head" aria-expanded="false" aria-controls="gp-pulse-rows">
      <span>Pulse</span><svg class="gp-beat" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="${BEAT}"/></svg>
      <svg class="gp-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button>
    <div class="gp-pulse-rows" id="gp-pulse-rows"><dl></dl></div>`;
  const head = el.querySelector(".gp-pulse-head"), list = el.querySelector("dl"), beat = el.querySelector(".gp-beat");
  head.addEventListener("click", () => {
    const open = head.getAttribute("aria-expanded") !== "true";
    head.setAttribute("aria-expanded", String(open));
    el.classList.toggle("is-open", open);
  });

  const draw = () => {
    beat.style.color = pulse.color();
    list.replaceChildren(...pulse.rows().map((r) => {
      const row = document.createElement("div");
      row.className = `gp-pulse-row is-${r.tone}`;
      row.innerHTML = '<dt><i aria-hidden="true"></i></dt><dd></dd>';
      row.querySelector("dt").append(r.name);
      row.querySelector("dd").textContent = r.text;
      return row;
    }));
  };
  pulse.onChange = draw;
  draw();
  return { el, refresh: () => pulse.check() };
}
