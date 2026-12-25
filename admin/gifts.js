// admin.giddys.ca/gifts: card gifts (Madden, Dec 25). Find a player, pick a card, write a message, check the preview, Set gift.
// Talks only to /admin/api/gifts (functions/admin/api/gifts), which passes four requests to the points engine (src/cardGifts.js).
// Award cards (Golden Giddy) follow the engine's award rules: test network only, testers with an award wallet, a free numbered
// copy, at most 3 held. A gift that one of those rules holds up is still set, waits, and the list says why.
(function () {
  'use strict';
  const { $, esc, status, api, confirmChange, ago } = window.Admin;
  const call = api('/admin/api/gifts', 'X-Gifts-Panel');
  const STATUS = { waiting: 'Waiting', collected: 'Collected', cancelled: 'Cancelled' };
  const state = { view: null, player: null, card: null, found: [] };

  const cardOf = id => (state.view ? state.view.cards.find(c => c.id === id) : null);

  /** The card picker. Award cards can't be picked while gifts of them are off (anything but the test network). */
  function drawCards() {
    const v = state.view;
    $('cards').innerHTML = v.cards.map(c => {
      const off = c.award && !v.awards.giftsOn;
      return `<button type="button" class="admin-gift-card" data-id="${esc(c.id)}" aria-pressed="${c.id === state.card}"${off ? ' disabled' : ''}>`
        + `${c.image ? `<img src="${esc(c.image)}" alt="" loading="lazy">` : ''}${esc(c.name)}${c.award ? `<span class="admin-gift-tag">${off ? 'NFT card, off' : 'NFT test copy'}</span>` : ''}</button>`;
    }).join('');
    const c = cardOf(state.card);
    const note = $('awardNote');
    note.hidden = !(c && c.award);
    if (c && c.award) note.textContent = `${c.name} is an NFT card. A gift gives a numbered test copy on the test network, the same as one found in play: the player must be a tester with an award wallet, a copy must be free, and they can hold up to 3. Until then the gift waits and the list below says why.`;
  }

  function drawPlayers() {
    $('players').innerHTML = state.found.length
      ? state.found.map(p => `<button type="button" class="admin-gift-player" data-id="${esc(p.id)}" aria-pressed="${state.player && state.player.id === p.id}">`
        + `<span><strong>${esc(p.name || 'No name')}</strong> · account ending ${esc(p.ending)}</span><small>joined ${esc(ago(p.joined))}${p.waitingGifts ? `, ${p.waitingGifts} gift${p.waitingGifts > 1 ? 's' : ''} waiting` : ''}</small></button>`).join('')
      : '';
  }

  /** The preview, drawn from what is picked and typed, as the player's gift window will show it. */
  function drawPreview() {
    const c = cardOf(state.card), msg = $('message').value.trim();
    $('pvCard').src = c && c.image ? c.image : '';
    $('pvCard').hidden = !(c && c.image);
    $('pvCard').alt = c ? `${c.name} card` : '';
    $('pvName').textContent = c ? c.name : 'Pick a card';
    $('pvMsg').textContent = msg;
    $('count').textContent = `${$('message').value.length} of 300`;
    $('send').disabled = !(state.player && c && msg);
  }

  function drawGifts() {
    const v = state.view;
    $('gifts').innerHTML = v.gifts.length ? v.gifts.map(g => {
      const c = cardOf(g.card);
      const when = g.status === 'collected' ? `collected ${ago(g.collectedAt)}` : `set ${ago(g.createdAt)}`;
      const wait = g.status === 'waiting' && g.waitingFor ? `<span class="admin-gift-wait">Not shown yet: ${esc(g.waitingFor)}</span>` : '';
      const award = g.awardStatus ? ` · test copy ${esc(g.awardStatus)}` : '';
      return `<li>${c && c.image ? `<img src="${esc(c.image)}" alt="">` : ''}<span class="admin-gift-what"><strong>${esc(g.cardName)}</strong> for ${esc(g.playerName || 'a deleted player')} (${esc(g.ending)})`
        + `<small>${esc(g.message)}</small>${wait}</span><span class="admin-tag">${esc(STATUS[g.status] || g.status)}, ${esc(when)}${award}</span>`
        + `${g.status === 'waiting' ? `<button class="btn" type="button" data-cancel="${esc(g.id)}">Cancel</button>` : ''}</li>`;
    }).join('') : '<li class="admin-empty">No gifts yet.</li>';
    $('audit').innerHTML = v.audit.length ? v.audit.map(a => `<li><time>${esc(ago(a.at))}</time> ${esc(a.who)}: ${esc(a.action === 'gift-set' ? `set ${a.detail.card} for ${a.detail.playerId}` : `cancelled ${a.detail.card} for ${a.detail.playerId}`)}</li>`).join('') : '<li class="admin-empty">No changes yet.</li>';
  }

  function show(view) { state.view = view; drawCards(); drawGifts(); drawPreview(); }

  async function load() {
    try { show(await call('GET')); status(state.view.awards.giftsOn ? 'Ready. NFT cards give test copies on the test network.' : 'Ready. NFT card gifts are off (the engine is not on the test network).', 'good'); }
    catch (e) { status(`Could not load: ${e.message}`, 'bad'); }
  }

  async function find() {
    const text = $('find').value.trim();
    if (text.length < 2) { status('Type at least 2 letters of the name, or 4 characters of the account ending.', 'bad'); return; }
    try {
      state.found = (await call('GET', `/players?find=${encodeURIComponent(text)}`)).players;
      state.player = state.found.length === 1 ? state.found[0] : null;
      drawPlayers(); drawPreview();
      status(state.found.length ? (state.player ? `Found ${state.player.name}.` : `${state.found.length} players match: pick one.`) : 'Nobody matches.', state.found.length ? 'good' : 'bad');
    } catch (e) { status(`Search failed: ${e.message}`, 'bad'); }
  }

  $('findBtn').addEventListener('click', find);
  $('find').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
  $('players').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; state.player = state.found.find(p => p.id === b.dataset.id) || null; drawPlayers(); drawPreview(); });
  $('cards').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b || b.disabled) return; state.card = b.dataset.id; drawCards(); drawPreview(); });
  $('message').addEventListener('input', drawPreview);

  $('giftForm').addEventListener('submit', async e => {
    e.preventDefault();
    const c = cardOf(state.card), p = state.player, message = $('message').value.trim();
    if (!(c && p && message)) return;
    const ok = await confirmChange(`Give ${c.name} to ${p.name}?`, `Account ending ${p.ending}. They see it with your message the next time they open the game, and it goes into their collection when they press COLLECT.${c.award ? ' This is an NFT test copy on the test network, and it waits until the award rules allow it.' : ''}`, 'Set gift');
    if (!ok) return;
    try {
      show(await call('POST', '', { playerId: p.id, card: c.id, message }));
      $('message').value = ''; state.card = null; drawCards(); drawPreview();
      status(`Gift set for ${p.name}.`, 'good');
    } catch (err) { status(`Not set: ${err.message}`, 'bad'); }
  });

  $('gifts').addEventListener('click', async e => {
    const b = e.target.closest('[data-cancel]'); if (!b) return;
    const g = state.view.gifts.find(x => x.id === b.dataset.cancel); if (!g) return;
    if (!(await confirmChange(`Cancel ${g.cardName} for ${g.playerName || 'this player'}?`, 'They will not see it. A collected gift stays in their collection and cannot be cancelled.', 'Cancel gift'))) return;
    try { show(await call('DELETE', `/${g.id}`)); status('Gift cancelled.', 'good'); } catch (err) { status(`Not cancelled: ${err.message}`, 'bad'); }
  });

  load();
})();
