// The shared player picker (Madden, Dec 25: "where a user can be defined, add predictive field selection based on a live user table,
// example disc returns discocar"). Turns a text box into a search of the live player table: from 2 letters it lists matching players
// under the box (name, account ending, apps), picked with a tap or the arrow keys and Enter. Used by the Gifts, Control and Players
// pages. Reads only, through /admin/api/players (functions/admin/api/players). Load after admin-common.js.
//
//   Admin.playerPicker(input, { onPick(player), onClear() })
//     player: a row of the table ({ id, name, ending, apps, ... }). The box then shows the name, and input.dataset.playerId the full id.
//     onClear: the text changed after a pick, so nothing is picked any more.
(function () {
  'use strict';
  const { esc } = window.Admin;
  const DELAY_MS = 180, SHOW = 8;
  let n = 0;

  /** One live search of the player table. */
  async function search(text) {
    const res = await fetch(`/admin/api/players?find=${encodeURIComponent(text)}`, { credentials: 'same-origin' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error && data.error.message ? data.error.message : data.error || `HTTP ${res.status}`);
    return data.players || [];
  }

  function playerPicker(input, { onPick = () => {}, onClear = () => {} } = {}) {
    const id = `pp${++n}`;
    const box = document.createElement('div'); box.className = 'admin-picker';
    input.parentNode.insertBefore(box, input); box.appendChild(input);
    const list = document.createElement('ul'); list.className = 'admin-picker-list'; list.id = `${id}-list`; list.setAttribute('role', 'listbox'); list.hidden = true;
    box.appendChild(list);
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-controls', list.id);
    input.autocomplete = 'off'; input.spellcheck = false;
    let rows = [], at = -1, timer = 0, asked = 0, picked = null;

    const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); at = -1; };
    function draw(message) {
      list.innerHTML = message ? `<li class="admin-picker-note">${esc(message)}</li>` : rows.slice(0, SHOW).map((p, i) => `<li role="option" id="${id}-${i}" data-i="${i}" aria-selected="${i === at}">`
        + `<strong>${esc(p.name || 'No name')}</strong> <span>· ${esc(p.ending)}${p.apps && p.apps.length ? ` · ${esc(p.apps.join(', '))}` : ''}</span></li>`).join('');
      list.hidden = false; input.setAttribute('aria-expanded', 'true');
      if (at >= 0) input.setAttribute('aria-activedescendant', `${id}-${at}`); else input.removeAttribute('aria-activedescendant');
    }
    function pick(p) {
      picked = p; input.value = p.name || p.id; input.dataset.playerId = p.id; close(); onPick(p);
    }
    input.addEventListener('input', () => {
      if (picked) { picked = null; delete input.dataset.playerId; onClear(); }
      clearTimeout(timer);
      const text = input.value.trim();
      if (text.length < 2) { close(); return; }
      timer = setTimeout(async () => {
        const mine = ++asked;
        try {
          const found = await search(text);
          if (mine !== asked) return;   // a newer search is on its way
          rows = found; at = rows.length ? 0 : -1;
          draw(rows.length ? '' : 'Nobody matches');
        } catch (e) { if (mine === asked) { rows = []; draw(`Search failed: ${e.message}`); } }
      }, DELAY_MS);
    });
    input.addEventListener('keydown', e => {
      if (list.hidden) return;
      const max = Math.min(rows.length, SHOW);
      if (e.key === 'ArrowDown' && max) { e.preventDefault(); at = (at + 1) % max; draw(); }
      else if (e.key === 'ArrowUp' && max) { e.preventDefault(); at = (at - 1 + max) % max; draw(); }
      else if (e.key === 'Enter' && at >= 0 && rows[at]) { e.preventDefault(); pick(rows[at]); }
      else if (e.key === 'Escape') close();
    });
    list.addEventListener('mousedown', e => e.preventDefault());   // keeps the box focused, so the tap below picks
    list.addEventListener('click', e => { const li = e.target.closest('[data-i]'); if (li) pick(rows[+li.dataset.i]); });
    input.addEventListener('blur', () => setTimeout(close, 120));
    return { clear() { picked = null; input.value = ''; delete input.dataset.playerId; close(); }, picked: () => picked };
  }

  window.Admin.playerPicker = playerPicker;
  window.Admin.searchPlayers = search;
})();
