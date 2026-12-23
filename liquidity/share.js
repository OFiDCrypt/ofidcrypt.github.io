/* Liquidity share bar, in the browser. Works on any <section class="lq-share"> made by liquidity/share.mjs.
   Adds the phone's own share sheet ("Share") and "Copy link" where the browser has them; the network links
   in the bar already work without this file. A Share button at the top of a page (.lq-share-jump) opens the
   share sheet straight away where there is one, and otherwise scrolls to the bar. */
(() => {
  const bars = document.querySelectorAll('.lq-share');
  if (!bars.length) return;
  const canShare = typeof navigator.share === 'function';
  const canCopy = !!(navigator.clipboard && window.isSecureContext);
  const data = (bar) => ({ url: bar.dataset.shareUrl || location.href, title: bar.dataset.shareTitle || document.title, text: bar.dataset.shareText || '' });

  const say = (bar, text) => {
    const note = bar.querySelector('.lq-share-note');
    if (!note) return;
    note.textContent = text;
    clearTimeout(note._t);
    note._t = setTimeout(() => { note.textContent = ''; }, 2600);
  };
  const native = async (bar) => {
    const d = data(bar);
    try { await navigator.share({ title: d.title, text: d.text, url: d.url }); return true; } catch (e) { return e && e.name === 'AbortError'; }
  };
  const copy = async (bar) => {
    try { await navigator.clipboard.writeText(data(bar).url); say(bar, 'Link copied.'); } catch { say(bar, "Couldn't copy here. Press and hold the address bar to copy the link."); }
  };

  bars.forEach((bar) => {
    const nb = bar.querySelector('[data-share-native]');
    const cb = bar.querySelector('[data-share-copy]');
    if (nb && canShare) { nb.hidden = false; nb.addEventListener('click', () => native(bar)); }
    if (cb && canCopy) { cb.hidden = false; cb.addEventListener('click', () => copy(bar)); }
    bar.classList.add(canShare ? 'has-native' : 'no-native');
  });

  document.querySelectorAll('[data-share-jump]').forEach((a) => {
    const bar = document.getElementById(a.dataset.shareJump);
    if (!bar || !canShare) return;
    a.addEventListener('click', async (e) => {
      e.preventDefault();
      if (!(await native(bar))) bar.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
})();
