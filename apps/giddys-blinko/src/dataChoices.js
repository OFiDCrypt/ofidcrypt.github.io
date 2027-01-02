/**
 * DELETE SOME DATA (Madden, Dec 30: Google Play's Data safety form asks whether players can delete some of their data without deleting
 * the account; "Should we build the feature in the play preview?"). DELETE SOME DATA in the Account drawer, just above DELETE ACCOUNT,
 * lists what can go on its own. Each choice says what it removes and what stays, then asks once. blinko.giddys.ca/delete-account
 * (delete-account.html) lists the same choices for anyone without the app.
 *
 *   name         the chosen name goes back to a made-up one and the player leaves the leaderboards   POST /v1/me/data/remove { part: 'name' }
 *   email        the email sign-in (only when one is saved). A fresh code proves the email first (Jan 1 2027): the engine checks it is
 *                this account's email ({ part: 'email', token }), then the account service deletes the email there too unless another
 *                app keeps data for it (emailProof() in src/engineHost.js)                                  { part: 'email', token }
 *   submissions  blog post ideas and world builder levels the player sent                            { part: 'submissions' }
 *   crashes      crash reports this phone sent while signed in (src/appReports.js; store apps only)  { part: 'crashes' }
 *   chat         this phone's Ask Giddy conversation (the chat server keeps no history past 2 hours)  on the phone only
 *   other        anything else: how to ask the team by email
 * Points, unlocks and cards go only with the whole account: points are shared with the linked apps, and card copies may be part of
 * swaps with other players. The engine's side: points-engine src/dataRemoval.js.
 *
 *   GB.DataChoices.create({ request, ui, apply, profile, chatReset, emailProof }) -> { open() }
 *     request, ui: the engine host's; apply(me): the engine host takes the account as the engine answers it; profile(): the shown profile;
 *     chatReset(): clears this phone's Ask Giddy conversation (the game's chat drawer, when it was opened)
 *     emailProof(): the engine host's email check for the email choice -> { token, forget(), done() } or null (cancelled or failed)
 */
(function (GB) {
  'use strict';

  const CONTACT = 'hello@giddys.ca';   // Giddy's own inbox (the delete-account page and the Play Console use the same one)

  const CHOICES = [
    {
      id: 'name',
      label: 'MY NAME AND LEADERBOARD PLACE',
      title: 'Remove your name?',
      body: 'Your name goes back to a made-up one and you leave the leaderboards. Your points, cards and unlocks stay.',
      ok: 'REMOVE',
      done: 'Your name is removed and you are off the leaderboards.',
    },
    {
      id: 'email',
      label: 'MY EMAIL SIGN-IN',
      when: p => !!(p && p.emailSignedIn),
      title: 'Remove your email sign-in?',
      prove: true,
      body: 'You keep playing on this phone with your points and cards, but you can\u2019t sign in with your email on another phone. We send a code to your email first to make sure it\u2019s yours. You can add an email again later.',
      ok: 'REMOVE',
      done: 'Your email sign-in is removed, and your email is deleted from our sign-in service too.',
      kept: apps =>
        `Your email sign-in is removed from your points. Your email stays in our sign-in service because you use it for ${apps}.`,
      half: `Your email sign-in is removed from your points. Our sign-in service didn\u2019t answer, so email ${CONTACT} and we\u2019ll delete your email there too.`,
    },
    {
      id: 'submissions',
      label: 'IDEAS AND LEVELS I SENT',
      title: 'Delete your ideas and levels?',
      body: 'Blog post ideas and world builder levels you sent are deleted, including ones still waiting for review. Your points and cards stay.',
      ok: 'DELETE',
      done: 'Your ideas and levels are deleted.',
    },
    {
      id: 'crashes',
      label: 'CRASH REPORTS FROM THIS PHONE',
      when: () => !!(GB.AppReports && GB.AppReports.on()),
      title: 'Delete your crash reports?',
      body: 'Reports this phone sent when the game hit a problem while you were signed in are deleted. Your points and cards stay.',
      ok: 'DELETE',
      done: 'Your crash reports are deleted.',
    },
    {
      id: 'chat',
      label: 'MY ASK GIDDY CHAT',
      title: 'Clear your Ask Giddy chat?',
      local: true,
      body: 'The chat on this phone is cleared. Giddy\u2019s server doesn\u2019t keep chats: it forgets them after 2 hours.',
      ok: 'CLEAR',
      done: 'Your Ask Giddy chat is cleared.',
    },
    {
      id: 'other',
      label: 'SOMETHING ELSE',
      title: 'Delete something else',
      info: true,
      body: `Email ${CONTACT} from the address on your account, or with your account\u2019s name, and say what you\u2019d like deleted. Points, unlocks and cards go with the whole account (DELETE ACCOUNT).`,
    },
  ];

  const APP_NAMES = { 'trip-sheet': 'Trip Sheet', blinko: 'Giddy\u2019s Blinko', ofidcrypt: 'your OFiDCrypt account' };   // keptFor names from the sign-in service (account-service src/leaveApp.js)
  const namesOf = list => list.map(a => APP_NAMES[a] || a).join(' and ');

  function create({ request, ui, apply, profile, chatReset, emailProof }) {
    /** MY EMAIL SIGN-IN: prove the email, remove it from the points account, then from the sign-in service. */
    async function removeEmail(c) {
      const proof = emailProof ? await emailProof() : null;
      if (!proof) return;   // cancelled, or the reason was already shown
      try {
        const r = await request('POST', '/v1/me/data/remove', { part: 'email', token: proof.token });
        if (r && r.me && apply) apply(r.me);
      } catch (e) {
        proof.done();
        const body = e && e.code === 'other_email' ? 'That email isn\u2019t the one on this account. Nothing was removed.'
          : e && e.status === 0 ? 'No connection. Try again when you are online.' : 'Try again in a moment.';
        return ui.show({ title: 'Not removed', body });
      }
      let left = null;
      try { left = await proof.forget(); } catch (e) { left = null; }
      proof.done();
      const body = !left ? c.half : left.deleted ? c.done : c.kept(namesOf(left.keptFor || []));
      return ui.show({ title: 'Done', body });
    }

    async function open() {
      const p = typeof profile === 'function' ? profile() : null;
      const list = CHOICES.filter(c => !c.when || c.when(p));
      if (!ui.pick) return;
      const picker = ui.pick({ title: 'Delete some data', body: 'Pick what to delete. Your account stays.', items: list.map(c => ({ id: c.id, label: c.label })), cancel: 'CLOSE',
        maxHeight: '52vh', liveText: n => `${n} choices` });
      const id = await picker.chosen;
      const c = list.find(x => x.id === id);
      if (!c) return;
      if (c.info) return ui.show({ title: c.title, body: c.body });
      if (!(await ui.confirm({ title: c.title, body: c.body, ok: c.ok, cancel: 'KEEP IT' }))) return;
      if (c.prove && emailProof) return removeEmail(c);
      if (c.local) {
        try {
          if (chatReset) chatReset();
          try {
            globalThis.sessionStorage.removeItem('giddy-chat.session');
          } catch (e) {
            /* private mode */
          }
        } catch (e) {
          /* nothing open */
        }
        return ui.show({ title: 'Done', body: c.done });
      }
      try {
        const r = await request('POST', '/v1/me/data/remove', { part: c.id });
        if (r && r.me && apply) apply(r.me);
        return ui.show({ title: 'Done', body: c.done });
      } catch (e) {
        return ui.show({ title: 'Not deleted', body: e && e.status === 0 ? 'No connection. Try again when you are online.' : 'Try again in a moment.' });
      }
    }
    return { open };
  }

  GB.DataChoices = { create, CHOICES, CONTACT };
})(globalThis.GBlinko = globalThis.GBlinko || {});
