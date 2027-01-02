/**
 * The gift reveal's stage picture (Madden, Jan 2: the stage with two lamps he made for the card reveal; "The lamps may need lining up";
 * "The aspect can change or be adjusted or zoomed as needed"). When CONFIG.gifts.stage names the picture, src/giftReveal.js draws it behind
 * everything in place of its own painted lamps, beams and floor light, so nothing lights over the card:
 *
 *   the picture, scaled and placed so the card stands on its floor where the two beams meet (PICTURE below);
 *   a dark veil over it, which lifts as the lights come on and flicker;
 *   a small glow (.gr-glint) on each lamp's lens, which the reveal's timeline switches on with its stutter (left, then right).
 *
 * Plain page elements, no filters, blends or masks (the Dec 29 rule in giftRevealLights.js): the picture is one decoded image that the phone
 * only moves and stretches with the camera.
 *
 *   GB.GiftRevealStage.build(el, camera, src) -> { root, img, veil, lenses: [left, right] }   made before the card, so it sits behind it
 *   GB.GiftRevealStage.place(parts, box, view) -> { left, top, w, h }   lines the picture up with the card's unscaled place (box, in px)
 *   GB.GiftRevealStage.frame(box, view)         the same numbers, without a page (tests)
 *   GB.GiftRevealStage.PICTURE                  where the lamps, the beams' meeting and the floor are in the picture: the one place to line it up
 */
(function (GB) {
  'use strict';

  // In fractions of the picture (assets/gifts/stage-lamps.webp, 1008 x 1792). The card stands with its bottom on the floor at `floor` and
  // takes `cardH` of the picture's height: inside the two beams where they meet (brightest near 0.52, floor line 0.76), with both lamps whole above it.
  const PICTURE = Object.freeze({ w: 1008, h: 1792, x: 0.5, floor: 0.80, cardH: 0.40, lenses: [[0.269, 0.334], [0.739, 0.331]], lens: 0.13 });

  const CSS = `
.gr-bd{position:absolute;left:0;top:0;pointer-events:none}
.gr-bd img{position:absolute;inset:0;width:100%;height:100%;display:block}
.gr-bd .veil{position:absolute;inset:0;background:#05030c;opacity:.92}
.gr-bd .fade{position:absolute;inset:0;background:linear-gradient(to bottom,rgba(5,3,12,0) 86%,#05030c 100%),linear-gradient(to right,#05030c 0,rgba(5,3,12,0) 8%,rgba(5,3,12,0) 92%,#05030c 100%)}
.gr-glint{position:absolute;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle,rgba(255,252,236,.95) 0,rgba(255,236,190,.55) 30%,rgba(255,226,160,0) 70%);opacity:0}
`;

  /** The picture's place on the unscaled screen (px), from the card's place: the card on the floor between the beams. */
  function frame(box, view) {
    const h = box.h / PICTURE.cardH, w = h * (PICTURE.w / PICTURE.h);
    const left = box.x + box.w / 2 - PICTURE.x * w, top = box.y + box.h - PICTURE.floor * h;
    return { left: Math.round(left), top: Math.round(top), w: Math.round(w), h: Math.round(h), covers: left <= 0 && top <= 0 && left + w >= view.w && top + h >= view.h };
  }

  function build(el, camera, src) {
    const doc = camera.ownerDocument;
    if (doc && !doc.getElementById('gr-stage-style')) { const s = doc.createElement('style'); s.id = 'gr-stage-style'; s.textContent = CSS; doc.head.appendChild(s); }
    const root = el('div', 'gr-bd', null);
    camera.insertBefore(root, camera.firstChild);   // behind everything the camera holds
    const img = el('img', null, root); img.alt = ''; img.decoding = 'async'; img.src = src;
    el('div', 'fade', root);
    const veil = el('div', 'veil', root);
    const lenses = PICTURE.lenses.map(() => el('div', 'gr-glint', root));
    return { root, img, veil, lenses };
  }

  function place(parts, box, view) {
    const f = frame(box, view);
    Object.assign(parts.root.style, { left: `${f.left}px`, top: `${f.top}px`, width: `${f.w}px`, height: `${f.h}px` });
    const d = Math.round(f.w * PICTURE.lens);
    parts.lenses.forEach((l, i) => Object.assign(l.style, { left: `${PICTURE.lenses[i][0] * 100}%`, top: `${PICTURE.lenses[i][1] * 100}%`, width: `${d}px`, height: `${d}px` }));
    return f;
  }

  GB.GiftRevealStage = { build, place, frame, PICTURE };
})(globalThis.GBlinko = globalThis.GBlinko || {});
