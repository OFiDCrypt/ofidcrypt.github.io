/**
 * DELETE SOME DATA (Madden, Dec 30: Google Play's Data safety form asks whether players can delete some of their data without deleting
 * the account; "Should we build the feature in the play preview?"). DELETE SOME DATA in the Account drawer, just above DELETE ACCOUNT,
 * lists what can go on its own. Each choice says what it removes and what stays, then asks once. blinko.giddys.ca/delete-account
 * (delete-account.html) lists the same choices for anyone without the app.
 *
 *   name         the chosen name goes back to a made-up one and the player leaves the leaderboards   POST /v1/me/data/remove { part: 'name' }
 *   email        the email sign-in (only when one is saved)                                          { part: 'email' }
 *   submissions  blog post ideas and world builder levels the player sent                            { part: 'submissions' }
 *   crashes      crash reports this phone sent while signed in (src/appReports.js; store apps only)  { part: 'crashes' }
 *   chat         this phone's Ask Giddy conversation (the chat server keeps no history past 2 hours)  on the phone only
 *   other        anything else: how to ask the team by email
 * Points, unlocks and cards go only with the whole account: points are shared with the linked apps, and card copies may be part of
 * swaps with other players. The engine's side: points-engine src/dataRemoval.js.
 *
 *   GB.DataChoices.create({ request, ui, apply, profile, chatReset }) -> { open() }
 *     request, ui: the engine host's; apply(me): the engine host takes the account as the engine answers it; profile(): the shown profile;
 *     chatReset(): clears this phone's Ask Giddy conversation (the game's chat drawer, when it was opened)
 */
(function (GB) {
  'use strict';

  const CONTACT = 'hello@giddys.ca';   // Giddy's own inbox (the delete-account page and the Play Console use the same one)

  const CHOICES = [
    { id: 'name', label: 'MY NAME AND LEADERBOARD PLACE', title: 'Remove your name?',
      body: 'Your name goes back to a made-up one and you leave the leaderboards. Your points, cards and unlocks stay.', ok: 'REMOVE', done: 'Your name is removed and you are off the leaderboards.' },
    { id: 'email', label: 'MY EMAIL SIGN-IN', when: p => !!(p && p.emailSignedIn), title: 'Remove your email sign-in?',
      body: 'You keep playing on this phone with your points and cards, but you can\u2019t sign in with your email on another phone. You can add an email again later.', ok: 'REMOVE', done: 'Your email sign-in is removed from this account.' },
    { id: 'submissions', label: 'IDEAS AND LEVELS I SENT', title: 'Delete your ideas and levels?',
      body: 'Blog post ideas and world builder levels you sent are deleted, including ones still waiting for review. Your points and cards stay.', ok: 'DELETE', done: 'Your ideas and levels are deleted.' },
    { id: 'crashes', label: 'CRASH REPORTS FROM THIS PHONE', when: () => !!(GB.AppReports && GB.AppReports.on()), title: 'Delete your crash reports?',
      body: 'Reports this phone sent when the game hit a problem while you were signed in are deleted. Your points and cards stay.', ok: 'DELETE', done: 'Your crash reports are deleted.' },
    { id: 'chat', label: 'MY ASK GIDDY CHAT', title: 'Clear your Ask Giddy chat?', local: true,
      body: 'The chat on this phone is cleared. Giddy\u2019s server doesn\u2019t keep chats: it forgets them after 2 hours.', ok: 'CLEAR', done: 'Your Ask Giddy chat is cleared.' },
    { id: 'other', label: 'SOMETHING ELSE', title: 'Delete something else', info: true,
      body: `Email ${CONTACT} from the address on your account, or with your account\u2019s name, and say what you\u2019d like deleted. Points, unlocks and cards go with the whole account (DELETE ACCOUNT).` },
  ];

  function create({ request, ui, apply, profile, chatReset }) {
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
      if (c.local) { try { if (chatReset) chatReset(); try { globalThis.sessionStorage.removeItem('giddy-chat.session'); } catch (e) { /* private mode */ } } catch (e) { /* nothing open */ } return ui.show({ title: 'Done', body: c.done }); }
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
