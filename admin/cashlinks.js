// admin.giddys.ca/cashlinks: edit the gift cards on giddys.ca/cashlinks.
// The cards file and the private links both go through this site's own server function (functions/admin/api/cashlinks): the links live in
// the points engine (security review, Dec 26), and the server saves the cards file to GitHub with the site's own token. The page holds
// no token and writes every value as text, never as HTML.
(function () {
  'use strict';
  const { $, status, api, confirmChange } = window.Admin;
  const call = api('/admin/api/cashlinks', 'X-Cashlinks-Panel');

  // The fields of one card, in the order the page shows them
  const FIELDS = [['id', 'ID'], ['ticker', 'Ticker'], ['title', 'Title'], ['imageSrc', 'Picture'], ['imageHref', 'Card link'], ['cashLink', 'Cash link']];

  let cards = [];          // the cards as edited here
  let loaded = false;      // true once Load live has answered
  let claimsHere = false;  // true when the points engine answers claims (RECAPTCHA_SECRET set on Railway)

  // Old copies of the in-page password and GitHub token box (both retired) are cleared from this browser
  try { localStorage.removeItem('ofid_gate_pass'); localStorage.removeItem('ofid_updater_config'); } catch { /* storage off */ }

  // ---------- drawing ----------

  function showEngineNote() {
    $('engine-note').textContent = !loaded ? 'Load the live cards first, so the links in the points engine are loaded.'
      : claimsHere ? 'The points engine answers claims, so saving takes the links out of the public file.'
      : 'The points engine keeps the links, but RECAPTCHA_SECRET is not set there yet, so the links also stay in the public file for now.';
  }

  /** One field: its label and input, wired to the card it belongs to. */
  function field(card, key, label) {
    const wrap = document.createElement('label');
    wrap.className = 'admin-field';
    const name = document.createElement('span');
    name.className = 'admin-label';
    name.textContent = label;
    const input = document.createElement('input');
    input.className = 'admin-input' + (key === 'cashLink' ? ' admin-mono' : '');
    input.value = card[key] || '';
    input.addEventListener('input', () => { card[key] = input.value; if (key === 'ticker') wrap.closest('.admin-card-quiet').querySelector('h3').textContent = input.value || 'New card'; });
    wrap.append(name, input);
    return wrap;
  }

  function draw() {
    const box = $('cards');
    box.replaceChildren();
    if (!cards.length) {
      const p = document.createElement('p');
      p.className = 'admin-empty';
      p.textContent = loaded ? 'No cards. Add one, or load the live cards again.' : 'No cards loaded yet.';
      box.append(p);
      return;
    }
    cards.forEach((card, i) => {
      const el = document.createElement('article');
      el.className = 'admin-card admin-card-quiet';
      const top = document.createElement('div');
      top.className = 'admin-card-head';
      const title = document.createElement('h3');
      title.textContent = card.ticker || 'New card';
      const copy = document.createElement('button');
      copy.type = 'button'; copy.className = 'btn btn-ghost'; copy.textContent = 'Copy page link';
      copy.addEventListener('click', () => copyLink(card.id, copy));
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'btn btn-ghost'; remove.textContent = 'Remove';
      remove.addEventListener('click', async () => {
        if (!(await confirmChange('Remove this card?', `${card.ticker || 'This card'} leaves the list here. Nothing changes on the site until you save.`, 'Remove'))) return;
        cards.splice(i, 1);
        draw();
      });
      top.append(title, copy, remove);
      el.append(top, ...FIELDS.map(([key, label]) => field(card, key, label)));
      box.append(el);
    });
  }

  // ---------- actions ----------

  async function load() {
    status('Loading…');
    try {
      const r = await call('GET');
      cards = Array.isArray(r.cards) ? r.cards : [];
      claimsHere = !!r.claimsHere;
      loaded = true;
      $('add').disabled = false;
      draw();
      status('Latest cards and links loaded.', 'good');
    } catch (e) {
      status(`Could not load the cards: ${e.message}`, 'bad');
    }
    showEngineNote();
  }

  function add() {
    if (!loaded) return;
    cards.push({ id: 'new', ticker: 'NEW', title: '', imageSrc: '', imageHref: '', cashLink: '' });
    draw();
    const last = $('cards').lastElementChild;
    last.scrollIntoView({ behavior: 'smooth', block: 'center' });
    last.querySelector('input').focus();
  }

  async function copyLink(id, btn) {
    try {
      await navigator.clipboard.writeText(`https://giddys.ca/cashlinks#${id}`);
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = 'Copy page link'; }, 1500);
    } catch { status('Could not copy the link here.', 'bad'); }
  }

  async function save() {
    if (!loaded) { status('Press Load live first, so the links in the points engine are loaded.', 'bad'); return; }
    if (!(await confirmChange('Save the cards?', `${cards.length} cards go to giddys.ca/cashlinks, and their links to the points engine.`))) return;
    status('Saving the links to the points engine and the cards to the site…');
    $('save').disabled = true;
    try {
      const r = await call('POST', '', { cards });
      claimsHere = !!r.claimsHere;
      const where = claimsHere ? 'Links saved to the points engine only' : 'Links saved to the points engine, and kept in the file until RECAPTCHA_SECRET is set';
      const saved = r.saved || [], failed = r.failed || [];
      if (!failed.length) status(`Saved. ${where}; cards saved (${saved.join(' and ')}).`, 'good');
      else status(`Links saved. Cards saved to ${saved.join(' and ') || 'no branch'}, but not to ${failed.join(' and ')}. Press Save again.`, 'bad');
    } catch (e) {
      status(`Not saved: ${e.message}`, 'bad');
    }
    $('save').disabled = false;
    showEngineNote();
  }

  // ---------- start ----------

  $('load').addEventListener('click', load);
  $('add').addEventListener('click', add);
  $('save').addEventListener('click', save);
  showEngineNote();

  // For cloudflare/cashlinks-admin.test.mjs: the same steps the buttons run
  window.CashLinksAdmin = { load, save, cards: () => cards };
})();
