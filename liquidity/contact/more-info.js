/*
 * Contact forms (Madden, Dec 29-30): a button in a page module opens a short form right below that module, and what the
 * visitor writes is emailed to Madden (functions/api/more-info.js). The inbox goes by the site: www.ofidcrypt.com forms
 * mail me@ofidcrypt.com ("Get more info" on Merchant Services), giddys.ca forms mail hello@giddys.ca ("Send us a note"
 * on the Giddy's home).
 *
 * Markup (any page, any module; styles: liquidity/contact/more-info.css, linked by the page):
 *   <button class="btn btn-primary" type="button" data-more-info aria-controls="ID" aria-expanded="false">…</button>
 *   <div class="more-info" id="ID" hidden> <form class="form more-info-form" novalidate> … </form> … </div>
 * The button's words are the page's (merchant-services: "Get more info", Madden's words for it). The form's fields: name, email, business (optional), message, and website, a field people never see (spam check).
 * The panel's .more-info-done shows after a send; .more-info-error shows a problem; [data-fallback] (the email address
 * to write to) shows when the form can't send, so the visitor always has a way to reach us.
 *
 * A page whose form is the page itself (pages/contact.html) marks the panel data-more-info-open and has no button: the
 * form is wired at load. A <select name="topic"> (what the message is about, see TOPICS in functions/api/more-info.js)
 * is preset from the address, as in /pages/contact?topic=link, when the value is one of its options.
 *
 * Kept here, not in a page's own script, so another page can add the same form with the markup alone.
 */
(() => {
  const ENDPOINT = '/api/more-info';

  // One form: its panel, and the button that opens it (none for a panel that is always open).
  const wire = (panel, btn) => {
    const form = panel && panel.querySelector('form');
    if (!form) return;
    const errorBox = panel.querySelector('.more-info-error');
    const done = panel.querySelector('.more-info-done');
    const fallback = panel.querySelector('[data-fallback]');
    const send = form.querySelector('button[type="submit"]');
    let startedAt = 0;   // when the form was first opened: a send seconds later is a bot's (checked on the server)

    const showError = (text, withFallback = false) => {
      errorBox.textContent = text;
      errorBox.hidden = !text;
      if (fallback) fallback.hidden = !withFallback;
    };

    if (!btn) startedAt = Date.now();   // always open: the clock starts when the page loads
    const pick = form.querySelector('select[name="topic"]');
    const asked = new URLSearchParams(location.search).get('topic');
    if (pick && asked && [...pick.options].some((o) => o.value === asked)) pick.value = asked;

    if (btn) btn.addEventListener('click', () => {
      const open = panel.hidden;
      panel.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (!open) return;
      if (!startedAt) startedAt = Date.now();
      // Bring the form into view. No cursor in the first box: on a phone that would open the keyboard over the form
      // before the visitor has seen it (same as the Ask Giddy drawer, which opens with no autofocus).
      panel.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError('');
      const data = Object.fromEntries(new FormData(form));
      // The same checks the server makes, so most mistakes are caught before sending.
      if (!String(data.name || '').trim()) return showError('Please add your name.');
      if (!form.elements.email.checkValidity() || !String(data.email || '').trim()) return showError('Please check your email address.');
      if (String(data.message || '').trim().length < 10) return showError('Please tell us a little about what you need.');

      send.disabled = true;
      send.textContent = 'Sending…';
      try {
        const res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...data, startedAt }),
        });
        const out = await res.json().catch(() => ({}));
        if (res.ok && out.ok) {
          form.hidden = true;
          done.hidden = false;
          done.focus();
          return;
        }
        showError(out.error || 'The message didn’t send.', !!out.fallback || res.status >= 500);
      } catch {
        showError('The message didn’t send. Check your connection and try again.', true);
      } finally {
        send.disabled = false;
        send.textContent = 'Send';
      }
    });
  };

  for (const btn of document.querySelectorAll('[data-more-info]')) wire(document.getElementById(btn.getAttribute('aria-controls') || ''), btn);
  for (const panel of document.querySelectorAll('.more-info[data-more-info-open]')) wire(panel, null);
})();
