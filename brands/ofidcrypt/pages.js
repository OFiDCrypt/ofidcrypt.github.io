/* OFiDCrypt info pages: "Read more" on long descriptions (.more holds a .more-text and a .more-btn). */
for (const btn of document.querySelectorAll('.more-btn')) {
  btn.addEventListener('click', () => {
    const open = btn.closest('.more').classList.toggle('is-open');
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Show less' : 'Read more';
  });
}

/* Pictures marked .fade show once they have loaded (see img.fade in pages.css). */
for (const img of document.querySelectorAll('img.fade')) {
  const show = () => img.classList.add('is-loaded');
  if (img.complete && img.naturalWidth) show();
  else { img.addEventListener('load', show, { once: true }); img.addEventListener('error', show, { once: true }); }
}

/* Picture sequences ([data-sequence], styles under .sequence in pages.css): the frame shown follows how far the
   figure has moved up through the view, so scrolling back plays it in reverse. The matching step in the same
   section's .sequence-steps list is marked. With reduced motion the last frame stays, as the page loads. */
const sequences = document.querySelectorAll('[data-sequence]');
if (sequences.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const frameFor = (fig) => {
    const top = fig.getBoundingClientRect().top;
    const p = (innerHeight - top) / (innerHeight * 0.9);   // 0 as the top comes into view, about 1 near the top of the view
    return p < 0.45 ? 1 : p < 0.8 ? 2 : 3;
  };
  let queued = false;
  const update = () => {
    queued = false;
    for (const fig of sequences) {
      const at = String(frameFor(fig));
      if (fig.dataset.at === at) continue;
      fig.dataset.at = at;
      for (const li of fig.closest('section').querySelectorAll('.sequence-steps li')) li.classList.toggle('is-now', li.dataset.step === at);
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  update();
}
