/**
 * PARENT CONTROLS: the parent check and PARENT SETTINGS in the family version (Google Play's Families policy, Social apps and features:
 * "provide a method for adults to manage social features for child users" and "require adult action before enabling features that allow
 * children to exchange personal information"). Team 2's check of build 166 (HANDOFF-blinko-play-families-2027-01-02.md); Tokin, Jan 2 2027,
 * "Build with those picks": the PIN lives on the phone only, stored scrambled; a forgotten PIN is reset by clearing Giddy's Blinko's storage
 * in the phone's Settings; Ask Giddy starts off until a parent turns it on, leaderboards and card swaps start on.
 *
 * Only the family version uses it (GB.Family.on()); on the website every feature stays as it was. To remove: delete this file and its
 * script tag; every caller asks GB.Parent first and carries on as before without it.
 *
 *   The parent check (check)
 *   - No PIN yet: "Ask a parent or guardian" with an empty birth-year box (no year filled in, no age named). 18 or older: a 4-digit
 *     parent PIN, typed twice. Younger: "A parent or guardian needs to do this step.", and the phone keeps that answer for 24 hours,
 *     so another year can't be tried at once.
 *   - PIN set: the PIN only. 5 wrong tries: wait 15 minutes. FORGOT PIN? says how to reset it.
 *   - The PIN is kept as a salted PBKDF2 hash (Web Crypto), never as typed, in the storage engineHost uses (the store apps' secure store).
 *
 *   PARENT SETTINGS (settings), opened through the check from the Settings drawer: three switches, kept on the phone
 *   - 'leaderboards'  off: the leaderboard switch, SHARE and CHANGE MY NAME are hidden, and the engine is told onLeaderboards false
 *   - 'card-swaps'    off: SWAP under a card and the swap windows (HAVE A SWAP CODE) are gone
 *   - 'ask-giddy'     off: no ASK GIDDY anywhere (GameScene.chatPanel)
 *   A feature that is off says so where its button was (WORDS.off).
 *
 *   GB.Parent.on()                  true in the family version
 *   GB.Parent.allows(feature)       false only when the family version is on and a parent switched the feature off
 *   GB.Parent.use({ storage, ui, onChange })   engineHost hands over its storage and its dialogs (family version only)
 *   GB.Parent.check(reason)         the parent check: resolves true when an adult got through
 *   GB.Parent.settings()            the check, then the three switches
 *   GB.Parent.WORDS                 every line it shows
 */
(function (GB) {
  'use strict';

  const KEY = 'giddys-blinko.parent.v1';
  const ADULT_AGE = 18;
  const PIN_LENGTH = 4;
  const MAX_TRIES = 5;
  const LOCK_MS = 15 * 60 * 1000;          // after 5 wrong PINs
  const YOUNG_HOLD_MS = 24 * 60 * 60 * 1000; // a younger year is kept this long
  const HASH_ROUNDS = 100000;

  // The switches, all but Ask Giddy on at first (Tokin, Jan 2 2027: a child can type anything in a chat)
  const FEATURES = Object.freeze([
    { id: 'leaderboards', label: 'LEADERBOARDS', start: true },
    { id: 'card-swaps', label: 'CARD SWAPS', start: true },
    { id: 'ask-giddy', label: 'ASK GIDDY', start: false },
  ]);

  const WORDS = Object.freeze({
    askTitle: 'Ask a parent or guardian',
    askBody: 'A parent or guardian does this step. Type your birth year.',
    yearPlaceholder: 'YEAR',
    notAdult: { title: 'Ask a parent or guardian', body: 'A parent or guardian needs to do this step.' },
    badYear: { title: 'Check the year', body: 'Type the year as four numbers, like the one on a driver\u2019s licence.' },
    setPin: { title: 'Set a parent PIN', body: 'Pick 4 numbers. You\u2019ll use this PIN to open Parent settings.' },
    repeatPin: { title: 'Type the PIN again', body: 'The same 4 numbers, to make sure.' },
    pinMismatch: { title: 'The PINs didn\u2019t match', body: 'Nothing was saved. Try again when you\u2019re ready.' },
    pinShort: { title: 'Use 4 numbers', body: 'A parent PIN is 4 numbers.' },
    enterPin: { title: 'Parent PIN', body: 'Type the parent PIN.' },
    wrongPin: left => ({ title: 'That PIN isn\u2019t right', body: left > 0 ? `${left} ${left === 1 ? 'try' : 'tries'} left before a 15-minute wait.` : 'Too many tries. Wait 15 minutes, then try again.' }),
    locked: minutes => ({ title: 'Wait a little', body: `Too many wrong PINs. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.` }),
    forgot: { lead: 'FORGOT THE PIN?', link: 'HOW TO RESET' },
    forgotHelp: {
      title: 'Forgot the parent PIN',
      body: 'Clear Giddy\u2019s Blinko\u2019s storage in the phone\u2019s Settings (Apps, then Giddy\u2019s Blinko, then Storage). That resets Parent settings and this phone\u2019s guest progress. A points account comes back when you sign in again.',
    },
    emailLine: 'A parent or guardian signs in with their own email.',
    settingsTitle: 'Parent settings',
    settingsBody: 'Tap a switch to turn it on or off. These stay on this phone.',
    done: 'DONE',
    off: 'A parent has turned this off.',
    settingsRow: { label: 'Parent settings', note: 'Leaderboards, card swaps and Ask Giddy. Opens with the parent PIN.', button: 'OPEN' },
  });

  let storage = null, ui = null, onChange = null;
  let memory = null;   // the saved state, read once from storage (or only here, with none: tests, a blocked browser)
  let ALT = null;      // what ui.prompt answers for the quieter third choice (engineHost's ALT_PICKED)

  const familyOn = () => !!(GB.Family && GB.Family.on());
  const now = () => Date.now();

  /** The saved state: { salt, hash, tries, lockUntil, youngUntil, switches: { id: bool } }. */
  function read() {
    if (memory) return memory;
    try {
      const raw = storage && storage.getItem(KEY);
      if (raw) memory = JSON.parse(raw);
    } catch (e) {
      /* unreadable: start again */
    }
    if (!memory || typeof memory !== 'object') memory = {};
    if (!memory.switches) memory.switches = {};
    return memory;
  }

  function write() {
    try {
      if (storage) storage.setItem(KEY, JSON.stringify(memory));
    } catch (e) {
      /* storage full or blocked: kept for this visit */
    }
  }

  function allows(feature) {
    if (!familyOn()) return true;
    const f = FEATURES.find(x => x.id === feature);
    if (!f) return true;
    const saved = read().switches[feature];
    return typeof saved === 'boolean' ? saved : f.start;
  }

  // ---- the PIN, kept scrambled ----

  const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');

  function newSalt() {
    const c = globalThis.crypto;
    const bytes = new Uint8Array(16);
    if (c && c.getRandomValues) c.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return hex(bytes);
  }

  /** PBKDF2-SHA-256 of the PIN with its salt, as hex. */
  async function hashPin(pin, salt) {
    const subtle = globalThis.crypto && globalThis.crypto.subtle;
    if (!subtle) throw new Error('no Web Crypto');
    const enc = new TextEncoder();
    const key = await subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: HASH_ROUNDS, hash: 'SHA-256' }, key, 256);
    return hex(bits);
  }

  const isPin = v => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(String(v || ''));

  // ---- the check ----

  /** First time: the birth year, then a new PIN typed twice. Resolves true when an adult set the PIN. */
  async function firstCheck(reason) {
    const s = read();
    if (s.youngUntil && s.youngUntil > now()) {
      await ui.show(WORDS.notAdult);
      return false;
    }
    const body = reason ? `${reason} ${WORDS.askBody}` : WORDS.askBody;
    const typed = await ui.prompt({ title: WORDS.askTitle, body, placeholder: WORDS.yearPlaceholder, digits: true, max: 4, ok: 'NEXT' });
    if (typed === null || typed === undefined || String(typed).trim() === '') return false;
    const year = Number(String(typed).trim()), thisYear = new Date(now()).getFullYear();
    if (!/^\d{4}$/.test(String(typed).trim()) || year < thisYear - 120 || year > thisYear) {
      await ui.show(WORDS.badYear);
      return false;
    }
    if (thisYear - year < ADULT_AGE) {
      s.youngUntil = now() + YOUNG_HOLD_MS;
      write();
      await ui.show(WORDS.notAdult);
      return false;
    }
    const pin = await ui.prompt({ ...WORDS.setPin, placeholder: 'PIN', digits: true, secret: true, max: PIN_LENGTH, ok: 'NEXT' });
    if (pin === null || pin === undefined) return false;
    if (!isPin(pin)) {
      await ui.show(WORDS.pinShort);
      return false;
    }
    const again = await ui.prompt({ ...WORDS.repeatPin, placeholder: 'PIN', digits: true, secret: true, max: PIN_LENGTH, ok: 'SAVE PIN' });
    if (again === null || again === undefined) return false;
    if (String(again) !== String(pin)) {
      await ui.show(WORDS.pinMismatch);
      return false;
    }
    s.salt = newSalt();
    s.hash = await hashPin(pin, s.salt);
    s.tries = 0;
    s.lockUntil = 0;
    write();
    return true;
  }

  /** PIN set: the PIN only, with 5 tries before a 15-minute wait. */
  async function pinCheck(reason) {
    const s = read();
    if (s.lockUntil && s.lockUntil > now()) {
      await ui.show(WORDS.locked(Math.max(1, Math.ceil((s.lockUntil - now()) / 60000))));
      return false;
    }
    const body = reason ? `${reason} ${WORDS.enterPin.body}` : WORDS.enterPin.body;
    const typed = await ui.prompt({ title: WORDS.enterPin.title, body, placeholder: 'PIN', digits: true, secret: true, max: PIN_LENGTH, ok: 'OK', alt: WORDS.forgot });
    if (typed === ALT) {
      await ui.show(WORDS.forgotHelp);
      return false;
    }
    if (typed === null || typed === undefined) return false;
    if (isPin(typed) && (await hashPin(typed, s.salt)) === s.hash) {
      s.tries = 0;
      write();
      return true;
    }
    s.tries = (s.tries || 0) + 1;
    const left = MAX_TRIES - s.tries;
    if (left <= 0) {
      s.tries = 0;
      s.lockUntil = now() + LOCK_MS;
    }
    write();
    await ui.show(WORDS.wrongPin(Math.max(left, 0)));
    return false;
  }

  /** The parent check. reason (optional): a line shown first, like WORDS.emailLine. Outside the family version it always passes. */
  async function check(reason) {
    if (!familyOn()) return true;
    if (!ui) return false;
    return read().hash ? pinCheck(reason) : firstCheck(reason);
  }

  /** PARENT SETTINGS: the check, then the three switches, one tap each, until DONE. */
  async function settings() {
    if (!familyOn() || !ui || !(await check())) return false;
    for (;;) {
      const items = FEATURES.map(f => ({ id: f.id, label: `${f.label}: ${allows(f.id) ? 'ON' : 'OFF'}` }));
      const picked = await ui.pick({ title: WORDS.settingsTitle, body: WORDS.settingsBody, items, cancel: WORDS.done, liveText: () => '' }).chosen;
      if (!picked) return true;
      const s = read();
      s.switches[picked] = !allows(picked);
      write();
      if (onChange) onChange(picked, s.switches[picked]);
    }
  }

  function use(o) {
    storage = (o && o.storage) || storage;
    ui = (o && o.ui) || ui;
    onChange = (o && o.onChange) || onChange;
    if (o && o.alt !== undefined) ALT = o.alt;
    memory = null;   // read again from the storage just handed over
  }

  /** The Settings drawer's row (view/settingsScreen.js), family version only: [] elsewhere or before engineHost handed over its dialogs. */
  function rows() {
    if (!familyOn() || !ui) return [];
    return [{ key: 'parentSettings', label: WORDS.settingsRow.label, note: WORDS.settingsRow.note, action: 'parent-settings', button: WORDS.settingsRow.button }];
  }

  GB.Parent = {
    on: familyOn, allows, check, settings, use, rows, WORDS, FEATURES,
    _reset: () => { storage = null; ui = null; onChange = null; memory = null; ALT = null; },
  };
  if (typeof module === 'object' && module.exports) module.exports = GB.Parent;
})(globalThis.GBlinko = globalThis.GBlinko || {});
