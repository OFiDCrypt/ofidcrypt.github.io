// The trivia setup page (admin.giddys.ca/trivia). See trivia.html for what it is for.
//
// How it is put together:
//   view   what the server sent (GET /admin/api/trivia): bank, game, points, sign-up switch, what the bot is using, the change log
//   bank   this page's working copy of the quizzes. Quiz and question edits, imports and Grok drafts change only this copy and
//          light the save bar; "Save quizzes" confirms and sends the whole bank, which the engine checks question by question.
//   Game settings, points and the sign-up switch save on their own, each after a confirm. Every save is logged by the engine.
(function () {
  'use strict';
  const { $, esc, status, api, confirmChange, ago, download } = window.Admin;
  const call = api('/admin/api/trivia', 'X-Trivia-Panel');
  const WHERE = { both: 'DMs and groups', dm: 'DMs only', group: 'Group rounds only' };
  const ACTIVITY_NAMES = { trivia_correct: 'Each right answer', trivia_set_done: 'Finishing the daily DM set', trivia_streak_day: 'Playing 2+ days in a row', trivia_round_top3: 'Top 3 in a group round' };
  // The categories Grok can write for (the bot's triviaDraft.js has the same list and knows which use only Giddy's own facts).
  const CATEGORIES = ["Giddy's Trivia", "Giddy's Blinko", 'The OFiD Crew', 'Tokens', 'OFiDCrypt', 'Solana', 'Staying safe', 'General knowledge'];
  const SOURCE = { panel: 'this page', file: 'its own question file (nothing saved here yet)', cache: 'its last copy from this page (the engine was out of reach)' };

  let view = null, bank = null, saved = '', openQuiz = null, editing = null, draft = null;
  const clone = x => JSON.parse(JSON.stringify(x));
  const countQs = b => b.quizzes.reduce((n, z) => n + z.questions.length, 0);
  const newId = p => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

  // ---------- quizzes (working copy) ----------
  function markDirty() {
    const dirty = JSON.stringify(bank) !== saved;
    $('saveBar').hidden = !dirty;
    $('saveBarText').textContent = dirty ? `Not saved yet: ${bank.quizzes.length} quizzes, ${countQs(bank)} questions` : '';
    renderQuizzes();
  }
  // The True and False choices of a true-or-false question, with its answer picked.
  const trueFalseOptions = (q) => ['True', 'False']
    .map((v) => `<option value="${v}"${q.choices[0] === v ? ' selected' : ''}>${v}</option>`).join('');
  // A question's answers as the list shows them: the right one first, ticked.
  const answersLine = (q, tf) => {
    const right = `<span class="is-right">✓ ${esc(q.choices[0])}</span>`;
    return tf ? `${right} <span class="admin-tag">True or false</span>` : `${right} · ${q.choices.slice(1).map(esc).join(' · ')}`;
  };
  // The buttons under an open quiz.
  const QUIZ_BUTTONS = '<button class="btn z-add" type="button">Add a question</button>'
    + '<button class="btn z-addtf" type="button">Add true or false</button>'
    + '<button class="btn btn-ghost z-del" type="button">Delete quiz</button>';
  function questionRow(z, q, i) {
    const key = `${z.id}:${i}`;
    if (editing === key) {
      const tf = q.choices.length === 2;
      return `<div class="admin-q admin-q-edit" data-q="${i}">
        <textarea class="admin-input q-text" rows="2" maxlength="300" placeholder="Question">${esc(q.q)}</textarea>
        ${tf ? `<label class="admin-field">The statement is
            <select class="admin-input q-tf">${trueFalseOptions(q)}</select></label>`
          : q.choices.map((c, k) => `<input class="admin-input q-choice" data-k="${k}" maxlength="120" value="${esc(c)}" placeholder="${k ? 'Wrong answer' : 'Right answer'}">`).join('')}
        <input class="admin-input q-note" maxlength="300" value="${esc(q.note)}" placeholder="Why (shown after the answer, optional)">
        <div class="admin-row"><button class="btn btn-primary q-done" type="button">Done</button><button class="btn btn-ghost q-cancel" type="button">Cancel</button></div>
      </div>`;
    }
    const tf = q.choices.length === 2;
    return `<div class="admin-q${q.on === false ? ' is-off' : ''}" data-q="${i}">
      <div class="admin-q-top"><strong>${esc(q.q)}</strong>
        <label class="admin-toggle admin-toggle-sm" title="Ask this question"><input type="checkbox" class="q-on" ${q.on !== false ? 'checked' : ''}><span class="admin-switch"></span></label></div>
      <p class="admin-q-answers">${answersLine(q, tf)}</p>
      ${q.note ? `<p class="admin-q-note">💡 ${esc(q.note)}</p>` : ''}
      <div class="admin-row admin-q-btns"><button class="btn btn-ghost q-edit" type="button">Edit</button><button class="btn btn-ghost q-del" type="button">Delete</button></div>
    </div>`;
  }
  function renderQuizzes() {
    if (!bank) return;
    $('counts').textContent = `${bank.quizzes.filter(z => z.on).length} of ${bank.quizzes.length} on · ${countQs(bank)} questions`;
    $('quizzes').innerHTML = bank.quizzes.length ? bank.quizzes.map((z, zi) => `
      <div class="admin-quiz${z.on ? '' : ' is-off'}${openQuiz === z.id ? ' is-open' : ''}" data-z="${zi}">
        <div class="admin-quiz-head">
          <button class="admin-quiz-name z-open" type="button" aria-expanded="${openQuiz === z.id}"><strong>${esc(z.name)}</strong><span>${z.questions.length} questions · ${WHERE[z.where] || WHERE.both}</span></button>
          <label class="admin-toggle" title="Use this quiz"><input type="checkbox" class="z-on" ${z.on ? 'checked' : ''}><span class="admin-switch"></span></label>
        </div>
        ${openQuiz === z.id ? `<div class="admin-quiz-body">
          <div class="admin-grid2">
            <label class="admin-field">Name <input class="admin-input z-name" maxlength="60" value="${esc(z.name)}"></label>
            <label class="admin-field">Asked in <select class="admin-input z-where">${Object.entries(WHERE).map(([k, v]) => `<option value="${k}"${z.where === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
          </div>
          <div class="admin-qs">${z.questions.map((q, i) => questionRow(z, q, i)).join('') || '<p class="admin-empty">No questions yet.</p>'}</div>
          <div class="admin-row">${QUIZ_BUTTONS}</div>
        </div>` : ''}
      </div>`).join('') : '<p class="admin-empty">No quizzes yet. Make one with Grok, import questions, or start a new quiz.</p>';
  }

  $('quizzes').addEventListener('click', e => {
    const box = e.target.closest('.admin-quiz'); if (!box) return;
    const z = bank.quizzes[+box.dataset.z], qBox = e.target.closest('.admin-q'), qi = qBox ? +qBox.dataset.q : -1;
    const cls = e.target.closest('button')?.classList;
    if (!cls) return;
    if (cls.contains('z-open')) { openQuiz = openQuiz === z.id ? null : z.id; editing = null; return renderQuizzes(); }
    if (cls.contains('z-add') || cls.contains('z-addtf')) {
      z.questions.push({ id: newId('q'), q: '', choices: cls.contains('z-addtf') ? ['True', 'False'] : ['', '', '', ''], note: '', on: true, fresh: true });
      editing = `${z.id}:${z.questions.length - 1}`; return renderQuizzes();
    }
    if (cls.contains('z-del')) return confirmChange(`Delete ${z.name}?`, `Its ${z.questions.length} questions go too. Nothing changes for players until you save the quizzes.`, 'Delete').then(ok => { if (ok) { bank.quizzes.splice(+box.dataset.z, 1); openQuiz = null; markDirty(); } });
    if (cls.contains('q-edit')) { editing = `${z.id}:${qi}`; return renderQuizzes(); }
    if (cls.contains('q-del')) { z.questions.splice(qi, 1); editing = null; return markDirty(); }
    if (cls.contains('q-cancel')) { if (z.questions[qi].fresh) z.questions.splice(qi, 1); editing = null; return renderQuizzes(); }
    if (cls.contains('q-done')) {
      const q = z.questions[qi];
      const text = qBox.querySelector('.q-text').value.trim(), note = qBox.querySelector('.q-note').value.trim();
      const tf = qBox.querySelector('.q-tf');
      const choices = tf ? (tf.value === 'True' ? ['True', 'False'] : ['False', 'True']) : [...qBox.querySelectorAll('.q-choice')].map(i => i.value.trim());
      if (!text) return status('Write the question first.', 'bad');
      if (choices.some(c => !c)) return status('Fill in all four answers: the right one first.', 'bad');
      if (new Set(choices.map(c => c.toLowerCase())).size !== choices.length) return status('Two answers are the same.', 'bad');
      Object.assign(q, { q: text, choices, note }); delete q.fresh;
      editing = null; status(''); return markDirty();
    }
  });
  $('quizzes').addEventListener('change', e => {
    const box = e.target.closest('.admin-quiz'); if (!box) return;
    const z = bank.quizzes[+box.dataset.z];
    if (e.target.classList.contains('z-on')) z.on = e.target.checked;
    else if (e.target.classList.contains('z-name')) z.name = e.target.value.trim() || z.name;
    else if (e.target.classList.contains('z-where')) z.where = e.target.value;
    else if (e.target.classList.contains('q-on')) z.questions[+e.target.closest('.admin-q').dataset.q].on = e.target.checked;
    else return;
    markDirty();
  });
  function addQuiz(name, questions, extra = {}) {
    const z = { id: newId('quiz-'), name: name || 'New quiz', on: true, where: 'both', questions: questions.map(q => ({ id: newId('q'), on: true, note: '', ...q })), ...extra };
    bank.quizzes.unshift(z); openQuiz = z.id; markDirty(); return z;
  }
  $('newQuiz').addEventListener('click', () => addQuiz('New quiz', []));
  $('undoAll').addEventListener('click', () => { bank = JSON.parse(saved); editing = null; markDirty(); status('Changes undone.'); });
  $('saveBank').addEventListener('click', async () => {
    const before = view.counts || { quizzes: 0, questions: 0 };
    const send = clone(bank); send.quizzes.forEach(z => z.questions.forEach(q => { delete q.fresh; }));
    if (!(await confirmChange('Save the quizzes?', `Before: ${before.quizzes} quizzes, ${before.questions} questions.\nAfter: ${send.quizzes.length} quizzes, ${countQs(send)} questions, ${send.quizzes.filter(z => z.on).length} quizzes on.\n\nThe bot uses them within a minute.`))) return;
    status('Saving…');
    try { load(await call('POST', '/bank', send)); status('Saved. The bot picks it up within a minute.', 'good'); }
    catch (e) { status(`Not saved: ${e.message}`, 'bad'); }
  });
  $('exportAll').addEventListener('click', () => download(`giddys-trivia-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ quizzes: bank.quizzes }, null, 1)));

  // ---------- import ----------
  $('importOpen').addEventListener('click', () => { $('importCard').hidden = false; $('importCard').scrollIntoView({ behavior: 'smooth' }); });
  $('importClose').addEventListener('click', () => { $('importCard').hidden = true; });
  $('importFile').addEventListener(
    'change',
    async e => { const f = e.target.files[0]; if (!f) return; $('importText').value = await f.text(); if (!$('importName').value) $('importName').value = f.name.replace(/\.[^.]+$/, ''); },
  );
  $('importGo').addEventListener('click', () => {
    const r = window.TriviaImport.parse($('importText').value);
    if (r.error) return void ($('importStatus').textContent = r.error);
    if (!r.questions.length) return void ($('importStatus').textContent = `No questions could be read${r.skipped ? ` (${r.skipped} lines didn't fit)` : ''}.`);
    addQuiz($('importName').value.trim() || 'Imported', r.questions);
    $('importStatus').textContent = `Added ${r.questions.length} questions as a new quiz${r.skipped ? `; ${r.skipped} lines didn't fit and were left out` : ''}. Save the quizzes to use them.`;
    $('importText').value = '';
  });

  // ---------- Grok ----------
  $('grokCats').innerHTML = CATEGORIES.map((c, i) => `<label class="admin-chip"><input type="checkbox" value="${esc(c)}" ${i < 2 ? 'checked' : ''}><span>${esc(c)}</span></label>`).join('');
  $('grokOpen').addEventListener('click', () => { $('grokCard').hidden = false; $('grokCard').scrollIntoView({ behavior: 'smooth' }); });
  $('grokClose').addEventListener('click', () => { $('grokCard').hidden = true; });
  function renderDraft() {
    if (!draft) { $('grokDraft').innerHTML = ''; return; }
    $('grokDraft').innerHTML = `<p class="admin-label">Grok's draft: tick the ones to keep</p>
      <div class="admin-qs">${draft.questions.map((q, i) => `<label class="admin-q admin-draft"><input type="checkbox" class="d-keep" data-i="${i}" ${q.keep ? 'checked' : ''}>
        <div><strong>${esc(q.q)}</strong><p class="admin-q-answers"><span class="is-right">✓ ${esc(q.choices[0])}</span>${q.choices.length === 4 ? ` · ${q.choices.slice(1).map(esc).join(' · ')}` : ' <span class="admin-tag">True or false</span>'}</p>
        ${q.note ? `<p class="admin-q-note">💡 ${esc(q.note)}</p>` : ''}${q.category ? `<span class="admin-tag">${esc(q.category)}</span>` : ''}</div></label>`).join('')}</div>
      <div class="admin-row"><button class="btn btn-primary" id="draftAdd" type="button">Add the ticked ones as a quiz</button><button class="btn btn-ghost" id="draftAgain" type="button">Make another draft</button></div>
      <p class="admin-from">You can still edit each question after adding it. Made by ${esc(draft.model || 'Grok')}.</p>`;
  }
  async function makeDraft() {
    const categories = [...document.querySelectorAll('#grokCats input:checked')].map(i => i.value);
    if (!categories.length) return void ($('grokStatus').textContent = 'Pick at least one category.');
    const count = Math.min(20, Math.max(1, Number($('grokCount').value) || 10));
    $('grokStatus').textContent = 'Grok is writing…'; $('grokGo').disabled = true;
    try {
      const avoid = bank.quizzes.flatMap(z => z.questions.map(q => q.q)).slice(0, 200);
      const r = await call('POST', '/draft', { categories, type: $('grokType').value, difficulty: $('grokLevel').value, count, notes: $('grokNotes').value.trim(), avoid });
      draft = { ...r, questions: r.questions.map(q => ({ ...q, keep: true })), name: $('grokName').value.trim() || categories.join(' + ') };
      $('grokStatus').textContent = `${draft.questions.length} questions. Check them before you add them.`;
    } catch (e) { $('grokStatus').textContent = `No draft: ${e.message}`; }
    $('grokGo').disabled = false; renderDraft();
  }
  $('grokGo').addEventListener('click', makeDraft);
  $('grokDraft').addEventListener('change', e => { if (e.target.classList.contains('d-keep')) draft.questions[+e.target.dataset.i].keep = e.target.checked; });
  $('grokDraft').addEventListener('click', e => {
    if (e.target.id === 'draftAgain') return makeDraft();
    if (e.target.id !== 'draftAdd') return;
    const keep = draft.questions.filter(q => q.keep).map(({ q, choices, note }) => ({ q, choices, note }));
    if (!keep.length) return void ($('grokStatus').textContent = 'Tick at least one question.');
    addQuiz(draft.name, keep);
    draft = null; renderDraft(); $('grokStatus').textContent = `Added ${keep.length} questions as a new quiz. Save the quizzes to use them.`;
    $('quizzes').scrollIntoView({ behavior: 'smooth' });
  });

  // ---------- game, points, sign-up ----------
  function renderSettings() {
    const g = view.game, r = view.ranges || {};
    document.querySelectorAll('#game [data-k]').forEach(i => { const k = i.dataset.k; i.value = g[k]; if (r[k]) { i.min = r[k][0]; i.max = r[k][1]; } });
    $('groups').value = (g.groups || []).join(', ');
    const p = view.points;
    $('points').innerHTML = p ? `${Object.entries(p.activities).map(([t, a]) => `
      <div class="admin-point" data-t="${t}"><span>${esc(ACTIVITY_NAMES[t] || t)}</span>
        <label>points <input class="admin-input admin-input-sm p-pts" type="number" min="0" inputmode="numeric" value="${a.points}"></label>
        <label>up to <input class="admin-input admin-input-sm p-day" type="number" min="0" inputmode="numeric" value="${a.perDay}"> a day</label></div>`).join('')}
      <div class="admin-point admin-point-cap"><span>Daily cap per player</span>
        <label><input class="admin-input admin-input-sm" id="capPts" type="number" min="0" inputmode="numeric" value="${p.dailyCap.points}"> points</label>
        <label><input class="admin-input admin-input-sm" id="capEv" type="number" min="0" inputmode="numeric" value="${p.dailyCap.events}"> paid events</label></div>` : '<p class="admin-empty">Trivia points are not set up on the engine.</p>';
    $('pointsFrom').textContent = p ? (p.fromPanel ? 'Set here.' : 'The starting numbers from the engine\'s settings.') : '';
    $('signup').checked = !!view.signup; $('signupLabel').textContent = view.signup ? 'On: /join makes an account' : 'Off';
  }
  $('saveGame').addEventListener('click', async () => {
    const game = {};
    document.querySelectorAll('#game [data-k]').forEach(i => { game[i.dataset.k] = Number(i.value); });
    game.groups = $('groups').value.split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
    const lines = `DM set: ${game.dmSize} questions. Group round: ${game.roundSize}. ${game.answerSeconds} seconds each.\n${game.roundsPerDay} group rounds a day. A question waits ${game.repeatDays} days before it repeats.${game.groups.length ? `\nExtra groups: ${game.groups.join(', ')}` : ''}`;
    if (!(await confirmChange('Save the game settings?', lines))) return renderSettings();
    try { load(await call('PATCH', '/settings', { game })); status('Saved.', 'good'); } catch (e) { status(`Not saved: ${e.message}`, 'bad'); }
  });
  $('savePoints').addEventListener('click', async () => {
    const activities = {};
    document.querySelectorAll('#points [data-t]').forEach(r => { activities[r.dataset.t] = {
      points: Number(r.querySelector('.p-pts').value),
      perDay: Number(r.querySelector('.p-day').value),
    }; });
    const dailyCap = { points: Number($('capPts').value), events: Number($('capEv').value) };
    const lines = Object.entries(activities).map(([t, a]) => `${ACTIVITY_NAMES[t] || t}: ${a.points} points, up to ${a.perDay} a day`).join('\n') + `\nDaily cap: ${dailyCap.points} points, ${dailyCap.events} paid events`;
    if (!(await confirmChange('Save the trivia points?', lines))) return renderSettings();
    try { load(await call('PATCH', '/settings', { points: { activities, dailyCap } })); status('Saved. New answers pay the new amounts.', 'good'); } catch (e) { status(`Not saved: ${e.message}`, 'bad'); }
  });
  $('resetPoints').addEventListener('click', async () => {
    if (!(await confirmChange('Go back to the starting numbers?', 'Points go back to the numbers in the engine\'s settings file (10 per right answer, 300 a day).', 'Go back'))) return;
    try { load(await call('PATCH', '/settings', { points: { reset: true } })); status('Back to the starting numbers.', 'good'); } catch (e) { status(`Not saved: ${e.message}`, 'bad'); }
  });
  $('signup').addEventListener('change', async e => {
    const on = e.target.checked;
    const ok = await confirmChange(on ? 'Turn on sign-up from Telegram?' : 'Turn off sign-up from Telegram?', on ? 'Anyone who DMs the bot /join gets a new Giddy\'s points account with a made-up name, and can earn trivia points without Blinko or Trip Sheet.' : 'New players can earn points only by linking a Blinko or Trip Sheet account. Accounts already made stay.', on ? 'Turn on' : 'Turn off');
    if (!ok) return renderSettings();
    try { load(await call('PATCH', '/settings', { signup: on })); status(on ? 'Sign-up from Telegram is on.' : 'Sign-up from Telegram is off.', 'good'); } catch (err) { status(`Not saved: ${err.message}`, 'bad'); renderSettings(); }
  });

  // ---------- the bot line and the change log ----------
  function describe(a) {
    const d = a.detail || {};
    if (a.action === 'trivia-bank') return `quizzes saved: ${d.after?.quizzes} quizzes, ${d.after?.questions} questions (was ${d.before?.quizzes}, ${d.before?.questions})`;
    if (a.action === 'trivia-seed') return `started with the bot's ${d.after?.questions} questions`;
    if (a.action === 'trivia-draft') return `Grok draft: ${d.count} questions (${(d.categories || []).join(', ')})`;
    if (a.action === 'trivia-settings') return [d.after?.game && 'game settings', d.after?.points && 'points', d.after?.signup !== undefined && `Telegram sign-up ${d.after.signup ? 'on' : 'off'}`].filter(Boolean).join(', ') + ' changed';
    return a.action;
  }
  function renderMeta() {
    const b = view.bot;
    $('botLine').textContent = b ? `The bot last checked ${ago(b.at)} and is using ${SOURCE[b.source] || 'its own question file'} (${b.questions} questions).` : 'The bot has not checked in yet. Until it does, it plays its own 47 questions.';
    $('audit').innerHTML = view.audit.length ? view.audit.map(a => `<li><time>${esc(new Date(a.at).toLocaleString())}</time>${esc(a.who)}: ${esc(describe(a))}</li>`).join('') : '<li>No changes yet.</li>';
  }

  function load(v) {
    view = v;
    bank = clone(v.bank || { quizzes: [] }); saved = JSON.stringify(bank);
    editing = null; $('saveBar').hidden = true;
    renderQuizzes(); renderSettings(); renderMeta();
  }
  window.addEventListener('beforeunload', e => { if (bank && JSON.stringify(bank) !== saved) { e.preventDefault(); e.returnValue = ''; } });
  call('GET').then(v => { load(v); status(''); }).catch(e => status(`Could not load: ${e.message}`, 'bad'));
  window.__triviaPanel = { load, api: () => ({ view, bank }) };   // used only to draw the page with sample data in a screenshot
})();
