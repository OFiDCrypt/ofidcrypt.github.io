// Small helpers shared by the admin pages (trivia setup, system status). Plain browser JS, no build step: the page loads this
// before its own script and uses window.Admin. The control panel (control.js) has its own copies of these and can move onto
// this file later.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** The line under the page title: text, and 'good' or 'bad' for its colour. */
  function status(text, kind) { const el = $('status'); if (!el) return; el.textContent = text || ''; el.className = 'admin-status' + (kind ? ' ' + kind : ''); }

  /** A caller for one admin API. Changes send the page's own header, which the server function requires. */
  function api(base, pageHeader) {
    return async function call(method, path = '', body) {
      const res = await fetch(base + path, { method, credentials: 'same-origin', headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', [pageHeader]: '1' }, body: body ? JSON.stringify(body) : undefined });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error && data.error.message ? data.error.message : data.error || `HTTP ${res.status}`);
      return data;
    };
  }

  /** Asks before a change. Resolves true only on Save. */
  function confirmChange(title, body, okLabel = 'Save') {
    const d = $('confirm');
    if (!d || !d.showModal) return Promise.resolve(window.confirm(`${title}\n\n${body}`));
    $('confirmTitle').textContent = title; $('confirmBody').textContent = body;
    const ok = d.querySelector('button[value="yes"]'); if (ok) ok.textContent = okLabel;
    d.showModal();
    return new Promise(done => d.addEventListener('close', () => done(d.returnValue === 'yes'), { once: true }));
  }

  /** "3 min ago" style, for when something was last seen or checked. */
  function ago(iso) {
    if (!iso) return 'never';
    const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return `${Math.round(s / 86400)} days ago`;
  }

  /** Saves text as a file on the phone or computer (Export). */
  function download(name, text, type = 'application/json') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  window.Admin = { $, esc, status, api, confirmChange, ago, download };
})();
