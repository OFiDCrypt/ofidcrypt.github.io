// admin.giddys.ca/gifts: card gifts (Madden, Dec 25). Find a player, pick a card, write a message, check the preview, Set gift.
// Talks only to /admin/api/gifts (functions/admin/api/gifts), which passes four requests to the points engine (src/cardGifts.js).
// Award cards (Golden Giddy) follow the engine's award rules: test network only, testers with an award wallet, a free numbered
// copy, at most 3 held. A gift that one of those rules holds up is still set, waits, and the list says why.
(function () {
  'use strict';
  const { Admin } = window;
  const { $, esc, status, api, confirmChange, ago } = Admin;
  const call = api('/admin/api/gifts', 'X-Gifts-Panel');
  const STATUS = { waiting: 'Waiting', collected: 'Collected', cancelled: 'Cancelled' };
  // Gift messages are one short line on the player's gift screen (Madden, Jan 2); a blank one sends THANKS, the words the game shows for
  // a gift with no message (apps/giddys-blinko/src/cardGifts.js WORDS.thanks). MAX matches the field's maxlength in gifts.html.
  const MAX = 40, THANKS = 'Thanks for playing at Giddy\u2019s!';
  const state = { view: null, player: null, card: null };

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

  /** The picked player, with the whole id to check against. */
  function drawPlayer() {
    const p = state.player;
    $('players').innerHTML = p ? `<div class="admin-gift-player" aria-pressed="true"><span><strong>${esc(p.name || 'No name')}</strong> · account ending ${esc(p.ending)}`
      + `${p.apps && p.apps.length ? ` · ${esc(p.apps.join(', '))}` : ''}<br><span class="admin-mono">${esc(p.id)}</span></span>`
      + `<small>joined ${esc(ago(p.joined))}${p.waitingGifts ? `, ${p.waitingGifts} gift${p.waitingGifts > 1 ? 's' : ''} waiting` : ''}</small></div>` : '';
  }

  /** The preview, drawn from what is picked and typed, as the player's gift window will show it. */
  function drawPreview() {
    const c = cardOf(state.card), msg = $('message').value.trim();
    $('pvCard').src = c && c.image ? c.image : '';
    $('pvCard').hidden = !(c && c.image);
    $('pvCard').alt = c ? `${c.name} card` : '';
    $('pvName').textContent = c ? c.name : 'Pick a card';
    $('pvMsg').textContent = msg || THANKS;
    $('count').textContent = `${$('message').value.length} of ${MAX}`;
    $('send').disabled = !(state.player && c);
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
    const change = a => `${a.action === 'gift-set' ? 'set' : 'cancelled'} ${a.detail.card} for ${a.detail.playerId}`;
    $('audit').innerHTML = v.audit.length
      ? v.audit.map(a => `<li><time>${esc(ago(a.at))}</time> ${esc(a.who)}: ${esc(change(a))}</li>`).join('')
      : '<li class="admin-empty">No changes yet.</li>';
  }

  function show(view) { state.view = view; drawCards(); drawGifts(); drawPreview(); }

  async function load() {
    try { show(await call('GET')); status(state.view.awards.giftsOn ? 'Ready. NFT cards give test copies on the test network.' : 'Ready. NFT card gifts are off (the engine is not on the test network).', 'good'); }
    catch (e) { status(`Could not load: ${e.message}`, 'bad'); }
  }

  // The player box is the shared picker (admin/player-picker.js): typing "disc" lists discocar from the live player table.
  Admin.playerPicker(
    $('find'),
    { onPick: p => { state.player = p; drawPlayer(); drawPreview(); }, onClear: () => { state.player = null; drawPlayer(); drawPreview(); } },
  );
  // From the Players page's Gift link (#player=<id>): that player, picked.
  const fromHash = /^#player=(p_[A-Za-z0-9]{8,32})$/.exec(location.hash);
  if (fromHash) Admin.searchPlayers(fromHash[1]).then(list => {
    const p = list.find(x => x.id === fromHash[1]);
    if (!p) return;
    state.player = p;
    $('find').value = p.name || p.id;
    $('find').dataset.playerId = p.id;
    drawPlayer();
    drawPreview();
  }).catch(() => {});
  $('cards').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b || b.disabled) return; state.card = b.dataset.id; drawCards(); drawPreview(); });
  $('message').addEventListener('input', drawPreview);

  $('giftForm').addEventListener('submit', async e => {
    e.preventDefault();
    const c = cardOf(state.card), p = state.player, typed = $('message').value.trim();
    if (!(c && p)) return;
    if (!typed && !(await confirmChange('No message set, use default?', `The player sees "${THANKS}" under the card.`, 'Use default'))) return;
    const message = typed || THANKS;
    const ok = await confirmChange(`Give ${c.name} to ${p.name}?`, `Account ending ${p.ending}. They see it with your message the next time they open the game, and it goes into their collection when they press COLLECT.${c.award ? ' This is an NFT test copy on the test network, and it waits until the award rules allow it.' : ''}`, 'Set gift');
    if (!ok) return;
    try {
      show(await call('POST', '', { playerId: p.id, card: c.id, message }));
      $('message').value = ''; state.card = null; drawCards(); drawPreview(); drawPlayer();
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
