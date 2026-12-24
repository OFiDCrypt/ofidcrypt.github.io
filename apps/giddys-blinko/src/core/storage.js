/**
 * Player data on this device: best time, cards and settings.
 *
 * Same ideas as Trip Sheet's storage:
 *  - ACCOUNTS ON ONE DEVICE: each signed-in player's data is kept under their own id, so two accounts on one phone
 *    never see each other's cards or times. A guest uses the original plain keys.
 *  - LOCAL FIRST, THEN SYNC: every save is written on the device first, then copied to the host's database through the
 *    platform adapter. If the copy fails it waits in an outbox and is retried (flush), so nothing is lost offline.
 * A host can still pass its own `storage` object with the same methods to keep all of this on its server instead.
 */
(function (GB) {
  'use strict';

  const OUTBOX = 'gb_outbox';
  const RESULTS_KEPT = 50;

  function create({ account = 'guest', platform = null } = {}) {
    const guest = account === 'guest';
    const k = base => (guest ? base : `${base}~${account}`);
    const keys = () => GB.CONFIG.storage;
    const get = key => { try { return localStorage.getItem(k(key)); } catch (e) { return null; } };
    const set = (key, v) => { try { localStorage.setItem(k(key), v); } catch (e) { /* ignore */ } };

    let queue = [];
    try { queue = JSON.parse(get(OUTBOX)) || []; } catch (e) { queue = []; }
    const saveQueue = () => set(OUTBOX, JSON.stringify(queue));
    const path = name => `data/users/${account}/game/${name}`;

    const store = {
      account,

      /** Copy to the host database; on failure keep it in the outbox (latest value per name wins). */
      push(name, value) {
        if (!platform || guest) return Promise.resolve(false);
        return Promise.resolve(platform.use('db')).then(db => {
          if (!db) throw new Error('db unavailable');
          return db.doc(path(name)).set({ value, at: Date.now() });
        }).then(() => { queue = queue.filter(q => q.name !== name); saveQueue(); return true; }, err => {
          if (platform.refused && platform.refused(err)) return false;   // view-only: do not keep retrying
          queue = queue.filter(q => q.name !== name).concat({ name, value });
          saveQueue();
          return false;
        });
      },

      /** Retry everything waiting in the outbox (call when the app comes back online). */
      flush() { return Promise.all(queue.slice().map(q => store.push(q.name, q.value))); },
      /** How many saves are still "waiting to sync". */
      pending() { return queue.length; },

      getCards() { try { return JSON.parse(get(keys().cardsKey)) || {}; } catch (e) { return {}; } },
      addCard(id) {
        const cards = store.getCards();
        cards[id] = (cards[id] || 0) + 1;
        set(keys().cardsKey, JSON.stringify(cards));
        store.push('cards', cards);
      },

      /** Cards collected since the collection was last opened, { cardId: how many }: the collection marks them, then they count as seen. Kept on this device only. */
      getUnseenCards() { try { return JSON.parse(get(keys().unseenKey)) || {}; } catch (e) { return {}; } },
      addUnseenCard(id) { const u = store.getUnseenCards(); u[id] = (u[id] || 0) + 1; set(keys().unseenKey, JSON.stringify(u)); },
      clearUnseenCards() { set(keys().unseenKey, '{}'); },

      getSettings() {
        let saved = {};
        try { saved = JSON.parse(get(keys().settingsKey)) || {}; } catch (e) { /* ignore */ }
        return Object.assign({}, GB.CONFIG.settingsDefaults, saved);
      },
      setSettings(settings) {
        set(keys().settingsKey, JSON.stringify(settings));
        store.push('settings', settings);
      },

      /** The last rounds played on this device (newest last), for the guest leaderboard. */
      getResults() { try { return JSON.parse(get(keys().resultsKey)) || []; } catch (e) { return []; } },
      addResult(result) {
        const list = store.getResults().concat(result).slice(-RESULTS_KEPT);
        set(keys().resultsKey, JSON.stringify(list));
        store.push('results', list);
      },

      /** The win / loss record on this device: { wins, losses, bestStreak }. Counted separately from the last-50 results, so it never loses old rounds. */
      getRecord() {
        let r = {};
        try { r = JSON.parse(get(keys().recordKey)) || {}; } catch (e) { /* ignore */ }
        return { wins: +r.wins || 0, losses: +r.losses || 0, bestStreak: +r.bestStreak || 0 };
      },
      addRecord({ won, bestStreak = 0 }) {
        const r = store.getRecord();
        if (won) r.wins += 1; else r.losses += 1;
        r.bestStreak = Math.max(r.bestStreak, +bestStreak || 0);
        set(keys().recordKey, JSON.stringify(r));
        store.push('record', r);
      },

      /** Everything ever collected on this device: { balls, coins: { [symbol]: how many } }. Counted when a round ends (a round left half way is not counted). */
      getLifetime() {
        let r = {};
        try { r = JSON.parse(get(keys().lifetimeKey)) || {}; } catch (e) { /* ignore */ }
        const coins = {};
        Object.keys(r.coins || {}).forEach(s => { coins[s] = +r.coins[s] || 0; });
        return { balls: +r.balls || 0, coins };
      },
      addLifetime({ balls = 0, coins = {} }) {
        const r = store.getLifetime();
        r.balls += +balls || 0;
        Object.keys(coins).forEach(s => { r.coins[s] = (r.coins[s] || 0) + (+coins[s] || 0); });
        set(keys().lifetimeKey, JSON.stringify(r));
        store.push('lifetime', r);
      },

      /**
       * Each character's own records, kept apart from the all-time ones (the last-50 results above would forget old rounds):
       * { [themeId]: { wins, losses, bestScore, bestTime } }. bestTime is the fastest WIN in seconds (0 = none yet).
       */
      getChars() { try { return JSON.parse(get(keys().charsKey)) || {}; } catch (e) { return {}; } },
      getChar(themeId) {
        const c = store.getChars()[themeId] || {};
        return { wins: +c.wins || 0, losses: +c.losses || 0, bestScore: +c.bestScore || 0, bestTime: +c.bestTime || 0 };
      },
      addCharRound({ themeId, won, points = 0, elapsed = 0 }) {
        if (!themeId) return;
        const all = store.getChars(), c = store.getChar(themeId);
        if (won) { c.wins += 1; if (elapsed > 0 && (!c.bestTime || elapsed < c.bestTime)) c.bestTime = elapsed; } else c.losses += 1;
        c.bestScore = Math.max(c.bestScore, +points || 0);
        all[themeId] = c;
        set(keys().charsKey, JSON.stringify(all));
        store.push('chars', all);
      },

      getBestTime() { return Number(get(keys().bestTimeKey)) || 0; },
      setBestTime(seconds) {
        set(keys().bestTimeKey, String(seconds));
        store.push('bestTime', seconds);
      },
    };
    return store;
  }

  /** Wins, losses, rounds played and the win percentage (null until `minRounds` rounds, so one early loss does not read as 0%). */
  GB.recordSummary = (rec, minRounds = 0) => {
    const wins = (rec && +rec.wins) || 0, losses = (rec && +rec.losses) || 0, played = wins + losses;
    return { wins, losses, played, percent: played >= Math.max(1, minRounds) ? Math.round((wins / played) * 100) : null };
  };

  /**
   * CLEAR THIS PHONE (Tokin, Dec 24): every game record this phone keeps, for the guest and for each account it has seen: best times, cards,
   * new-card marks, results, records, character stats, lifetime totals, the saves waiting to sync (gb_outbox) and the local database copies
   * (gb-db:...). Settings stay (sound, appearance, Lite mode and the rest: CONFIG.storage.settingsKey), and so do the small "already seen"
   * hints. The points engine's own entry (keys, tickets, rounds waiting to send) is cleared by its host (engineHost forget()). Returns how many
   * entries went. `store` is localStorage (a stand-in in tests).
   */
  function clearDevice(store) {
    let ls = store;
    if (!ls) { try { ls = globalThis.localStorage; } catch (e) { ls = null; } }
    if (!ls) return 0;
    const cfg = GB.CONFIG.storage, keep = cfg.settingsKey;
    const game = Object.keys(cfg).filter(k => /Key$/.test(k)).map(k => cfg[k]).filter(v => v && v !== keep).concat([OUTBOX]);
    const mine = name => name.indexOf('gb-db:') === 0 || game.some(g => name === g || name.indexOf(g + '~') === 0);
    const names = [];
    try { for (let i = 0; i < ls.length; i++) { const n = ls.key(i); if (n && mine(n)) names.push(n); } } catch (e) { return 0; }
    names.forEach(n => { try { ls.removeItem(n); } catch (e) { /* blocked: nothing more to do */ } });
    return names.length;
  }

  GB.Storage = create();          // the guest's storage, as before
  GB.Storage.create = create;     // a player's own storage: GB.Storage.create({ account, platform })
  GB.Storage.clearDevice = clearDevice;
})(globalThis.GBlinko = globalThis.GBlinko || {});
