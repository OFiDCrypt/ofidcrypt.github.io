/* OFiDCrypt info pages: "Read more" on long descriptions (.more holds a .more-text and a .more-btn). */
for (const btn of document.querySelectorAll('.more-btn')) {
  btn.addEventListener('click', () => {
    const open = btn.closest('.more').classList.toggle('is-open');
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Show less' : 'Read more';
  });
}
