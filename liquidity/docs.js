/* Liquidity docs: search for a docs site. Loads with core.js (menu sheet and reveal motion).
   The search index is built with the pages (search-index.json beside them), so there is no server or service. */
{
  const base = document.documentElement.dataset.base || './';
  const panel = document.getElementById('search');
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');
  const openBtn = document.querySelector('.search-btn');
  const closeBtn = document.querySelector('.search-close');
  let index = null;
  let lastFocus = null;

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fold = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/𝕩/g, 'x');

  async function load() {
    if (index) return index;
    const res = await fetch(base + 'search-index.json');
    const pages = await res.json();
    index = pages.map((p) => ({ ...p, f: { title: fold(p.title), heads: fold(p.headings.map((h) => h.text).join(' ')), desc: fold(p.description), text: fold(p.text) } }));
    return index;
  }

  function snippet(text, words) {
    const low = fold(text);
    let at = -1;
    for (const w of words) { at = low.indexOf(w); if (at >= 0) break; }
    let start = Math.max(0, at - 60);
    if (start) { const sp = text.indexOf(' ', start); if (sp > -1 && sp < at) start = sp + 1; }
    let end = Math.min(text.length, start + 170);
    if (end < text.length) { const sp = text.lastIndexOf(' ', end); if (sp > start + 80) end = sp; }
    let s = (start ? '… ' : '') + text.slice(start, end) + (end < text.length ? ' …' : '');
    s = esc(s);
    for (const w of words) {
      if (w.length < 2) continue;
      s = s.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark>$1</mark>');
    }
    return s;
  }

  function search(q) {
    const words = fold(q).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const hits = [];
    for (const p of index) {
      let score = 0;
      let all = true;
      for (const w of words) {
        const inTitle = p.f.title.includes(w);
        const inHead = p.f.heads.includes(w);
        const inDesc = p.f.desc.includes(w);
        const inText = p.f.text.includes(w);
        if (!inTitle && !inHead && !inDesc && !inText) { all = false; break; }
        score += (inTitle ? 10 : 0) + (inHead ? 5 : 0) + (inDesc ? 3 : 0) + (inText ? 1 : 0);
      }
      if (!all) continue;
      const head = p.headings.find((h) => words.every((w) => fold(h.text).includes(w)));
      hits.push({ p, score, head });
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, 12);
  }

  async function render() {
    const q = input.value.trim();
    if (!q) { results.innerHTML = ''; return; }
    try { await load(); } catch { results.innerHTML = '<p class="search-empty">Search couldn\'t load. Check your connection and try again.</p>'; return; }
    const words = fold(q).split(/\s+/).filter(Boolean);
    const hits = search(q);
    if (!hits.length) { results.innerHTML = `<p class="search-empty">No pages match “${esc(q)}”.</p>`; return; }
    results.innerHTML = hits.map(({ p, head }) => {
      const href = base + p.url + (head ? '#' + head.id : '');
      return `<a href="${esc(href)}"><span class="hit-group">${esc(p.group)}${head ? ' · ' + esc(head.text) : ''}</span><span class="hit-title">${esc(p.title)}</span><span class="hit-text">${snippet(p.text, words)}</span></a>`;
    }).join('');
  }

  // The site's one page lock (liquidity/core.js, LiquidityPageLock), so closing search can't unlock the page under another panel
  const pageLock = (on) => (window.LiquidityPageLock ? LiquidityPageLock.set('docs-search', on) : document.body.classList.toggle('is-locked', on));
  function open() {
    if (!panel) return;
    lastFocus = document.activeElement;
    const menuBtn = document.querySelector('.menu-btn[aria-expanded="true"]');
    if (menuBtn) menuBtn.click();
    panel.hidden = false;
    pageLock(true);
    input.focus();
    input.select();
    load().catch(() => {});
  }
  function close() {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    pageLock(false);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  if (panel && input && results) {
    openBtn && openBtn.addEventListener('click', open);
    closeBtn && closeBtn.addEventListener('click', close);
    panel.addEventListener('click', (e) => { if (e.target === panel) close(); if (e.target.closest('a')) close(); });
    input.addEventListener('input', render);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { const first = results.querySelector('a'); if (first) { e.preventDefault(); first.focus(); } }
      if (e.key === 'Enter') { const first = results.querySelector('a'); if (first) { e.preventDefault(); first.click(); } }
    });
    results.addEventListener('keydown', (e) => {
      const links = [...results.querySelectorAll('a')];
      const i = links.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && i < links.length - 1) { e.preventDefault(); links[i + 1].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? links[i - 1] : input).focus(); }
    });
    document.addEventListener('keydown', (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
      if (e.key === 'Escape') close();
      else if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); open(); }
    });
    const q = new URLSearchParams(location.search).get('q');
    if (q) { open(); input.value = q; render(); }
  }
}
