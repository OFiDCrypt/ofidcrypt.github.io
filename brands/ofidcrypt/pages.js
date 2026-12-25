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
