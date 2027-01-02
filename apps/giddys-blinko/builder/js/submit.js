/**
 * SUBMIT FOR REVIEW (Madden, Dec 29: "The blinko builder needs an option to submit level to admin for review. A small form asks for a short
 * description about the level, it's difficulty out of 10 etc. the button could expand full width below the world edit buttons ... Prompt to
 * make sure it's saved and the one they want to submit is loaded. Collect ID, optional email if they want a response").
 *
 * A full-width button under the tool row opens a small form in place: which saved level is on the board, a short description, a difficulty
 * from 1 to 10 and an optional email for a reply. The player's ID is sent for them. Before anything is sent:
 *   - the board must match a saved level (Save first, or Open the one they mean), so what they send is a level they kept;
 *   - a confirm names that level ("Submit Sky ladder?").
 * The points engine keeps a frozen copy (POST /v1/levels/submissions, the engine's src/levelSubmissions.js) for the admin site's Builder levels
 * page. Who may send is the admin panel's 'builder' switch, the same one that lights the crane button (testers today); the engine checks it.
 *
 * Signing in: the builder reads the game's saved player key on this browser (src/engineHost.js keeps it under KEY) and starts a session of
 * its own with it (POST /v1/auth/player-key). It never writes the game's storage and never uses its refresh token, so a game open in another
 * tab stays signed in. The access token lives in memory only.
 */
(function () {
  'use strict';

  const GB = globalThis.GBlinko, APP = GB.BuilderApp;
  if (!APP) return;   // the builder is switched off
  const $ = id => document.getElementById(id);
  const esc = APP.esc;
  const KEY = 'giddys-blinko.engine.v1';           // the game's engine storage (src/engineHost.js); read only here
  const BASE = String((GB.CONFIG.engine && GB.CONFIG.engine.url) || '').replace(/\/+$/, '');
  const DESC_MIN = 10, DESC_MAX = 500, EMAIL_MAX = 120;   // the engine's LIMITS
  const box = $('submit');
  if (!box) return;

  // ---------- the engine: a session of the builder's own ----------
  let access = null, me = null, signing = null;
  const playerKey = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && typeof s.playerKey === 'string' ? s.playerKey : null; } catch (e) { return null; } };
  const hasGameAccount = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return !!(s && (s.playerKey || s.refreshToken)); } catch (e) { return false; } };

  async function call(method, path, body) {
    if (!BASE) throw Object.assign(new Error('No connection'), { code: 'network' });
    const headers = { 'Content-Type': 'application/json', 'X-App': 'blinko', 'X-Client': 'web' };
    if (access) headers.Authorization = 'Bearer ' + access;
    let res;
    try { res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch (e) { throw Object.assign(new Error('No connection. Try again when you are back online.'), { code: 'network' }); }
    const json = await res.json().catch(() => ({}));
    if (res.ok) return json;
    const err = (json && json.error) || {};
    throw Object.assign(new Error(err.message || `The server answered ${res.status}`), { code: err.code || 'error', status: res.status });
  }

  /** Signs in with the game's player key on this browser: { id, name } or null when this browser has no Blinko account. */
  function signIn() {
    if (me) return Promise.resolve(me);
    const key = playerKey();
    if (!key) return Promise.resolve(null);
    if (!signing) {
      signing = call('POST', '/v1/auth/player-key', { playerKey: key }).then(r => {
        access = r.accessToken || null;
        const p = r.me && r.me.profile;
        me = p && p.id ? { id: p.id, name: p.name || '' } : null;
        return me;
      }).finally(() => { signing = null; });
    }
    return signing;
  }

  // ---------- the panel ----------
  const form = { open: false, description: '', difficulty: 5, email: '', sent: null, mine: null, error: '', busy: false };
  const ending = id => String(id || '').slice(-4);

  function render() {
    const s = APP.state;
    if (s.review) { box.hidden = true; return; }   // a reviewer looking at someone's level doesn't send it again
    box.hidden = false;
    if (!form.open) {
      box.innerHTML = `<button type="button" class="bl-submit-open" data-sub="open" aria-expanded="false">Submit for review</button>`;
      return;
    }
    const copy = APP.savedCopy();
    const rules = s.problems.length;
    let body = '';
    if (form.sent) {
      body = `<p class="bl-sub-done"><strong>Sent for review.</strong> “${esc(form.sent.name)}” is waiting for Giddy’s to look at it.</p>
        ${form.mine ? `<p class="bl-muted bl-small">${esc(form.mine)}</p>` : ''}
        <div class="bl-sub-btns"><button type="button" class="bl-btn" data-sub="close">Close</button></div>`;
    } else {
      const which = copy
        ? `<div class="bl-sub-which"><span class="bl-muted">Level on the board</span><strong>${esc(s.name)}</strong><span class="bl-muted bl-small">Saved ${esc(new Date(copy.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</span></div>`
        : `<div class="bl-sub-which bl-sub-warn"><strong>Save the level first</strong><span>The board has changes that aren’t saved. Save it, or open the saved level you want to send.</span>
             <div class="bl-sub-btns bl-sub-two"><button type="button" class="bl-btn bl-primary" data-sub="save">Save it</button><button type="button" class="bl-btn" data-sub="pick">Open a level</button></div></div>`;
      body = `${which}
        ${copy ? `<p class="bl-muted bl-small">Not the one you mean? <button type="button" class="bl-link bl-inline" data-sub="pick">Open a different level</button></p>` : ''}
        ${rules ? `<p class="bl-note bl-small"><strong>${rules} rule${rules === 1 ? '' : 's'} not met</strong>You can still send it. Say in the description if that’s on purpose.</p>` : ''}
        <label class="bl-sub-field"><span>About the level <small class="bl-muted" id="sub-count">${form.description.length} / ${DESC_MAX}</small></span>
          <textarea id="sub-desc" rows="3" maxlength="${DESC_MAX}" placeholder="What makes it fun or tricky?">${esc(form.description)}</textarea></label>
        <label class="bl-sub-field"><span>Difficulty <strong id="sub-diff-out">${form.difficulty} / 10</strong></span>
          <input type="range" id="sub-diff" min="1" max="10" step="1" value="${form.difficulty}" aria-valuetext="${form.difficulty} out of 10">
          <span class="bl-sub-scale bl-muted"><span>1 easy</span><span>10 very hard</span></span></label>
        <label class="bl-sub-field"><span>Email <small class="bl-muted">optional</small></span>
          <input type="email" id="sub-email" maxlength="${EMAIL_MAX}" autocomplete="email" inputmode="email" placeholder="you@example.com" value="${esc(form.email)}">
          <small class="bl-muted">Only if you’d like a reply. Only Giddy’s reviewers see it.</small></label>
        <p class="bl-muted bl-small" id="sub-who">${who()}</p>
        ${form.error ? `<p class="bl-sub-err" role="alert">${esc(form.error)}</p>` : ''}
        <div class="bl-sub-btns bl-sub-main"><button type="button" class="bl-btn bl-primary" data-sub="send" ${copy && !form.busy ? '' : 'disabled'}>${form.busy ? 'Sending…' : 'Send for review'}</button><button type="button" class="bl-btn" data-sub="close">Cancel</button></div>`;
    }
    box.innerHTML = `<div class="bl-sub-card" role="region" aria-labelledby="sub-title"><div class="bl-sub-head"><h2 id="sub-title">Submit for review</h2></div>${body}</div>`;
  }

  /** The line that says who is sending: the player's ID, filled in for them. */
  function who() {
    if (me) return `Sending as ${esc(me.name || 'you')} (player ID ending ${esc(ending(me.id))}). Your ID is sent with the level.`;
    if (!hasGameAccount()) return 'To send a level, play Blinko once in this browser so it has your account, then come back here.';
    return 'Your player ID is sent with the level.';
  }

  async function openForm() {
    form.open = true; form.sent = null; form.error = ''; render();
    try { await signIn(); } catch (e) { form.error = e.message; }
    render();
  }

  async function send() {
    const s = APP.state, copy = APP.savedCopy();
    if (!copy) { render(); return; }
    form.description = ($('sub-desc').value || '').trim(); form.email = ($('sub-email').value || '').trim();
    if (form.description.length < DESC_MIN) { form.error = `Tell us a little about the level (at least ${DESC_MIN} characters).`; render(); $('sub-desc').focus(); return; }
    if (form.email && !$('sub-email').checkValidity()) { form.error = 'That email address doesn’t look right. You can leave it empty.'; render(); $('sub-email').focus(); return; }
    let who;
    try { who = await signIn(); } catch (e) { form.error = e.message; render(); return; }
    if (!who) {
      form.error = hasGameAccount()
        ? 'This browser’s Blinko sign-in can’t be used here yet. Open Blinko, then reload this page.'
        : 'Play Blinko once in this browser so it has your account, then come back here.';
      render(); return;
    }
    // The prompt Madden asked for: name the level that will go, as saved, before anything is sent.
    const n = s.level, many = (k, one, more) => `${k} ${k === 1 ? one : more}`;
    const counts = [
      many(n.platforms.length, 'shelf', 'shelves'),
      many(n.bars.length, 'spinner', 'spinners'),
      many(n.spikes.length, 'spike', 'spikes'),
      many(n.chests.length, 'crate', 'crates'),
    ].join(', ');
    APP.openModal(`Submit “${s.name}”?`, `<p>This sends the saved copy of <strong>${esc(s.name)}</strong> (${esc(counts)}), difficulty ${form.difficulty} of 10, for Giddy’s to review.</p>
      <p class="bl-muted bl-small">Changes you make after this don’t change what’s reviewed.</p>
      <div class="bl-sub-btns bl-sub-main"><button class="bl-btn bl-primary" id="sub-go">Submit</button><button class="bl-btn" data-act="modal-close">Cancel</button></div>`, { ownButtons: true });
    $('sub-go').onclick = async () => {
      APP.closeModal();
      form.busy = true; form.error = ''; render();
      try {
        const r = await call('POST', '/v1/levels/submissions', {
          name: s.name, description: form.description, difficulty: form.difficulty, email: form.email || undefined,
          level: APP.fromLevel(copy.level), palette: copy.pal || 'PAL-01', swap: copy.swap || {}, build: String(GB.BUILD || ''),
        });
        form.sent = { name: s.name }; form.description = '';
        form.mine = r.limits ? `You can send up to ${r.limits.perDay} levels a day.` : '';
      } catch (e) {
        form.error = e.code === 'builder_off' ? 'Sending levels is open to testers for now.' : e.message;
      }
      form.busy = false; render();
    };
  }

  box.addEventListener('click', e => {
    const b = e.target.closest('[data-sub]'); if (!b) return;
    const act = b.dataset.sub;
    if (act === 'open') openForm();
    if (act === 'close') { form.open = false; render(); }
    if (act === 'save') APP.saveDialog();
    if (act === 'pick') APP.openDialog();
    if (act === 'send') send();
  });
  box.addEventListener('input', e => {
    if (e.target.id === 'sub-desc') { form.description = e.target.value; $('sub-count').textContent = `${e.target.value.length} / ${DESC_MAX}`; }
    if (e.target.id === 'sub-email') form.email = e.target.value;
    if (e.target.id === 'sub-diff') {
      form.difficulty = +e.target.value;
      $('sub-diff-out').textContent = `${form.difficulty} / 10`;
      e.target.setAttribute('aria-valuetext', `${form.difficulty} out of 10`);
    }
  });

  // The board changed (a save, an open, an edit): show again whether it matches a saved level. Typing in the form isn't a board change.
  APP.onChange(() => { if (!document.activeElement || !box.contains(document.activeElement)) render(); });
  render();

  GB.BuilderSubmit = { render, signIn, _form: form };
})();
