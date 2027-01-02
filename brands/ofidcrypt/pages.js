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

/* Posts from X (.twitter-tweet blockquotes) show as plain quotes until someone asks for them. X's script, which can set X's
   own cookies, loads only after a tap on "Show the posts from X", the way the YouTube videos on giddys.ca wait for a tap. One
   button sits under each group of posts (.posts); a tap on any of them loads the script once for the whole page. */
const X_SCRIPT = 'https://platform.twitter.com/widgets.js';
const xGroups = [...new Set([...document.querySelectorAll('.twitter-tweet')].map((q) => q.closest('.posts') || q.parentElement))];
if (xGroups.length) {
  const buttons = [];
  const loadX = () => {
    for (const b of buttons) b.closest('.tap-load').remove();
    const script = document.createElement('script');
    script.src = X_SCRIPT;
    script.async = true;
    document.body.appendChild(script);
  };
  for (const group of xGroups) {
    const row = document.createElement('p');
    row.className = 'tap-load note';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tap-load-btn';
    btn.textContent = 'Show the posts from X';
    btn.addEventListener('click', loadX);
    row.append(btn, ' This loads X, which may set its own cookies.');
    group.after(row);
    buttons.push(btn);
  }
}
