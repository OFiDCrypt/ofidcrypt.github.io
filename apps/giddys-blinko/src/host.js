/**
 * Public API for apps that embed the game (Trip Sheet, Kinnected, the website).
 *
 *   const game = GiddysBlinko.mount(document.getElementById('slot'), {
 *     theme: 'buster',                // name or theme object to start on
 *     themes: ['buster', 'rex', 'giddy'], // characters offered on the select screen (omit for just `theme`)
 *     level: 'level1',                // name, or a level object
 *     assetBase: '/apps/giddys-blinko/', // where assets/ lives, when the page is elsewhere
 *     seed: undefined,                // fix the seed for testing; default is random per round
 *     storage: { getBestTime, setBestTime, getCards, addCard, getSettings, setSettings },  // optional: keep these on your server
 *     platform: { name, available(), use(name) },   // optional: the host's adapter ('user', 'db', 'downloads'); see core/platform.js
 *     serverUrl: 'https://...',         // optional: your own server's address for the Pulse box to ping (default: the Giddy price/redeem server on Railway)
 *     solanaRpc: 'https://...',         // optional: the Solana RPC the Pulse box asks (default: the public mainnet-beta one)
 *     hideSolana: true,                 // optional: no Solana row in the Pulse box and no Solana request (the points-only store apps)
 *     updateCheck: false,               // optional: turn off the update check and the footer card's update arrows (a host that updates the game itself)
 *     onLoadFail: info => true,         // optional: the game could not finish loading ({ reason: 'offline'|'slow'|'files', files }); return true to show your own screen, else the game shows TRY AGAIN
 *     splash: false,                    // optional: skip the Liquidity UX Games intro; sponsors: [{ name, image }] adds sponsor slides
 *     profile: { id, name, avatarUrl, level, points, stats, cards, canLink, canDelete, nudge, offline, syncedAt, pending, pendingPoints }, // optional: who is playing (shown on the home screen; omit for "Guest").
 *                                       // Later: game.setProfile(profile) (null = back to guest). stats { wins, losses, bestTime, bestScore } and cards { cardId: count } are the account's
 *                                       // figures (the Account drawer shows them in place of this device's); canLink / canDelete / canShare show the LINK AN APP, DELETE ACCOUNT and leaderboard-switch buttons (onLeaderboards says if it is on; note adds a plain line);
 *                                       // nudge: true adds the line asking the player to link Trip Sheet. offline: true + syncedAt (ms) = these are the last synced figures (no
 *                                       // connection now); pending = counted rounds not yet confirmed, pendingPoints = what they earned on the phone. The home screen's sync note (core/syncNote.js) shows them.
 *     accounts: true,                   // optional: the host offers accounts (a points module is plugged in); the "This phone only" note then offers to sign in
 *     signInWith: ['new', 'email', 'trip-sheet'], // optional: the Account drawer's sign-in buttons, in order (ids: new, email, trip-sheet, kinnected). Omit for the usual three.
 *     clearPhone: true,                 // optional: guests get CLEAR THIS PHONE in the Account drawer (onAction('clear-phone'); the host wipes and restarts)
 *     client: 'web',                    // optional: 'web' (default) | 'ios' | 'android': which kind of app this is. The standalone page reads it from its own mount options and tells the points engine (X-Client)
 *     leaderboard: query => rows,      // optional: query = { metric: 'points'|'time', period: 'all'|'week', board: 'blinko'|'giddys' } (board 'giddys' = every app's points, offered when accounts: true);
 *                                       // return (or resolve) rows [{ rank, name, value, isYou }], or { rows, offline: true, syncedAt } for standings kept from the last sync (shown marked offline).
 *                                       // Without it the game shows this device's own best rounds.
 *     unlockedThemes: ['classic/royal-violet', 'trip-sheet/ocean'],  // optional: card back colour themes the player owns (the theme store's tile ids; 'all' opens every tile).
 *                                       // 'classic/original' (Blinko Original) is always open. Update later with game.setThemes({ unlocked, selected, prices }).
 *                                       // prices: { 'trip-sheet/original': 5000 } = what a locked tile costs in points; the theme store prints it under the padlock.
 *     menuTheme: 'liquidity',   // optional: 'legacy' = Blinko Legacy, the original purple menus with gold outlines and pill buttons (default for now 'legacy'; 'liquidity' = the core Gold look)
 *     cardBackTheme: 'classic/original',   // optional: the colour theme in use (the host remembers the player's choice and passes it back)
 *     unlocked: ['buster'],             // optional: characters that are open (Giddy is always free; 'all' opens everyone). Update later with game.setUnlocked([...]).
 *     nextRound: () => ({ roundId, seed }), // optional: the server's round for the next START (or game.setNextRound(...)). Without one the round is practice.
 *     onAction: (name, data) => true,   // optional: 'profile' | 'leaderboard' | 'settings' taps on the home screen, plus the theme store:
 *                                       // 'theme-selected' {id, collection} when an owned tile is chosen, 'unlock-theme' {id, collection} when a locked tile is tapped, 'unlock-character' {id} when a locked character is tapped, 'share-rank' {} for SHARE MY RANK (shown when profile.canShareRank).
 *                                       // Return true to show your own screen; return nothing and the game shows its own
 *     onEvent: evt => { ... },        // every game event (see README)
 *   });
 *   game.on(fn);
 *   game.pause(); game.resume();   // while the slide that shows the game is off screen
 *   game.destroy();                // when it is removed: stops the game, the intro and the listeners
 *
 * The game never talks to a points server itself. The host decides what to do
 * with each event, so any app can connect it to its own backend.
 */
(function (GB) {
  'use strict';

  /** The cards that live in a wallet (kind.wallet: the Originals): held, not collected, so only the account's count counts. */
  const walletIds = () => ((GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.walletKinds) || []).map(k => k.id);

  const EVENT_SCHEMA = 1;
  const UNLOCK_ASK_MS = 120000;   // an unlock the player asked for counts as theirs to celebrate for two minutes (time to read the host's question and say yes)

  function newRoundId() {
    if (globalThis.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function randomSeed() {
    if (globalThis.crypto && typeof crypto.getRandomValues === 'function') return crypto.getRandomValues(new Uint32Array(1))[0];
    return Math.floor(Math.random() * 4294967296) >>> 0;
  }

  /** Wraps the options a host passes in: stamps events with ids, hands them out, and owns seeds and storage. */
  class HostBridge {
    constructor(options, level, theme, element) {
      this.options = options || {};
      this.level = level;
      this.theme = theme;
      this.element = element || null;
      // The platform adapter is the only way the game reaches its host (accounts, database, downloads).
      this.platform = this.options.platform || null;
      const profile = this.options.profile;
      const account = profile && profile.id ? String(profile.id) : 'guest';
      this.account = account;   // the player's id (or 'guest'), put on card claims
      this.local = GB.Storage.create({ account, platform: this.platform });   // this player's own copy, kept apart per account
      this.storage = this.options.storage || this.local;
      this.assetBase = this.options.assetBase || '';
      this.listeners = new Set();
      if (typeof this.options.onEvent === 'function') this.listeners.add(this.options.onEvent);
      this.roundId = null;
      this.seq = 0;
      this.pendingSeed = null;
      this.whenReady = new Promise(resolve => { this.markReady = resolve; });
      this.online = typeof navigator === 'undefined' || navigator.onLine !== false;   // does the phone have a connection (kept up to date by mount)
      this.pulse = new GB.Pulse({ assetBase: this.assetBase, solanaRpc: this.options.solanaRpc, serverUrl: this.options.serverUrl, skipSolana: this.options.hideSolana === true });   // is the site, and Solana, reachable (Account drawer's Pulse box)
      this.onStatusChanged = null;   // the scene redraws the Account Pulse box when this fires
      this.pulse.onChange = () => { if (this.onStatusChanged) this.onStatusChanged(); };
      this.whenFailed = new Promise(resolve => { this.markFailed = resolve; });   // resolved by the scene when pictures did not load: { files: [...] } (the load error screen shows)   // resolved by the scene once the home screen is drawn (the intro waits for it)
    }

    /**
     * A round the host issued: { roundId, seed }. Pass it ahead of the player pressing START (game.setNextRound, the iframe 'round' message, or the mount
     * option `nextRound: () => ({ roundId, seed })`). It is used once. A round with no issued seed is a practice round: the phone picks its own seed
     * and `round_started` says `practice: true`, so the server knows not to count it.
     */
    setNextRound(round) {
      this.issued = validRound(round) ? { roundId: String(round.roundId), seed: round.seed >>> 0 } : null;
      if (this.issued && round.original && typeof round.original.card === 'string') this.issued.original = { card: round.original.card };   // the engine's Original for this round (view/originalDrop.js)
    }

    takeIssued() {
      if (!this.issued && typeof this.options.nextRound === 'function') {
        try {
          this.setNextRound(this.options.nextRound());
        } catch (err) {
          console.error('giddys-blinko: nextRound handler failed', err);
        }
      }
      const r = this.issued; this.issued = null; return r;
    }

    /** Seed shown behind the menu (does not start a round). */
    peekSeed() {
      if (this.issued) return this.issued.seed;
      if (this.pendingSeed === null) this.pendingSeed = this.options.seed !== undefined ? this.options.seed >>> 0 : randomSeed();
      return this.pendingSeed;
    }

    /** Begin a new round: fresh round id, sequence reset, returns its seed. */
    newRound() {
      const issued = this.takeIssued();
      const seed = issued ? issued.seed : this.peekSeed();
      this.pendingSeed = null;
      this.practice = !issued;
      this.original = issued && issued.original ? issued.original : null;
      this.roundId = issued ? issued.roundId : newRoundId();
      this.seq = 0;
      return seed;
    }

    /** The player's card collection { cardId: count }, from the host's storage if it has one. */
    getCards() {
      const own = (typeof this.storage.getCards === 'function' ? this.storage.getCards() : this.local.getCards()) || {};
      const account = this.profile && this.profile.cards;   // the account's cards (counted rounds): each card shows the larger of the account's and this device's count
      if (!account || typeof account !== 'object') return own;
      const out = Object.assign({}, own);
      Object.keys(account).forEach(id => { out[id] = Math.max(+out[id] || 0, +account[id] || 0); });
      // A wallet card (an Original) is owned only while the account holds it (Madden, Dec 25: the count drops as soon as a copy goes back
      // to the vault), so its count is the account's alone; a copy this device caught earlier doesn't keep it on show.
      walletIds().forEach(id => { if (+account[id] > 0) out[id] = +account[id]; else delete out[id]; });
      return out;
    }

    /** Cards this device has that the signed-in account does not (caught before the account kept cards, or in a round that didn't count):
     * ids in collection order. Empty for a guest or when the host keeps no account cards, since then nothing is on an account to compare. */
    phoneOnlyCards() {
      const account = this.profile && this.profile.cards;
      if (!account || typeof account !== 'object') return [];
      const own = (typeof this.storage.getCards === 'function' ? this.storage.getCards() : this.local.getCards()) || {};
      const wallet = walletIds();
      return GB.CONFIG.card.kinds.map(k => k.id).filter(id => !wallet.includes(id) && (+own[id] || 0) > 0 && !((+account[id] || 0) > 0));   // a wallet card (walletKinds) is never a phone-only card
    }

    /** Player settings, from the host's storage if it keeps them. */
    getSettings() { return typeof this.storage.getSettings === 'function' ? this.storage.getSettings() : this.local.getSettings(); }

    setSettings(settings) { (typeof this.storage.setSettings === 'function' ? this.storage : this.local).setSettings(settings); }

    /** True when the host supplies real rankings (otherwise the leaderboard screen would only show this device's own rounds). */
    get hasLeaderboard() { return typeof this.options.leaderboard === 'function'; }

    /** Who is playing: { id, name, avatarUrl, level, points, ... } from the host, or null for a guest. */
    get profile() { return this.options.profile || null; }

    /** The host says who is playing now (after a sign-in, a link, a round that paid, a delete). null = guest again. The home screen name and an open Account drawer redraw. */
    setProfile(profile) {
      this.options.profile = profile && typeof profile === 'object' ? profile : null;
      // The store apps leave the Solana row out (hideSolana), except for a tester whose wallet features are on (Madden, Dec 25: the Play app links wallets now).
      if (this.options.hideSolana === true && this.pulse) this.pulse.skipSolana = !(this.options.profile && this.options.profile.canWallet);
      if (this.onProfileChanged) this.onProfileChanged(this.options.profile);
    }

    /**
     * The host is fetching the account's numbers (a sign-in, the start of a visit, coming back online): true until they arrive. The CARDS button
     * shows a spinning loading icon in place of its count meanwhile, so an account's collection never reads 0/8 while it loads (Tokin, Dec 23).
     */
    setSyncing(on) {
      const v = !!on;
      if (v === !!this.syncing) return;
      this.syncing = v;
      if (this.onSyncingChanged) this.onSyncingChanged(v);
    }

    /** The card series' states from the host's server ({ 'emotes-s1': 'preview' | 'live' | 'hidden', ... }, the admin panel's switch): the
     *  card book shows the Bouncy emote pages by them (view/emotePage.js), and an open book redraws. */
    setSeries(states) {
      if (GB.EmotePage && GB.EmotePage.setSeries) GB.EmotePage.setSeries(states);
      if (this.onSeriesChanged) this.onSeriesChanged();
    }

    /** Rankings for the leaderboard screen: resolves { rows, local, offline, syncedAt }. The host supplies the real ones; without them the
     *  screen shows this device's own best rounds (local: true). */
    fetchLeaderboard(query) {
      if (typeof this.options.leaderboard !== 'function') {
        const name = (this.profile && this.profile.name) || 'You';
        return Promise.resolve({ rows: GB.localLeaderboard(this.getResults(), query, name), local: true });
      }
      // a host may answer { rows, offline: true, syncedAt }: the standings it kept from the last sync, which the screen marks as such
      return Promise.resolve(this.options.leaderboard(query)).then(r => ({
        rows: Array.isArray(r) ? r : (r && r.rows) || [],
        local: false,
        offline: !!(r && r.offline),
        syncedAt: (r && +r.syncedAt) || 0,
      }));
    }

    /** Rounds played on this device, from the host's storage if it keeps them. */
    getResults() { return typeof this.storage.getResults === 'function' ? this.storage.getResults() : this.local.getResults(); }

    /** False when the host updates the game itself (mount option updateCheck: false, the store apps): the footer card's arrows then open the store page (updateAction). */
    get updatesOn() { return this.options.updateCheck !== false; }

    /** The update check found a newer build: the footer card in every drawer says so (onUpdateChanged repaints it). */
    setUpdateReady(build) {
      this.updateReady = build || null;
      if (this.onUpdateChanged) this.onUpdateChanged(this.updateReady);
    }

    /** The footer card's arrows: load the newest build (the page reloads; the offline worker asks the network first). */
    reloadGame() { if (typeof location !== 'undefined' && location.reload) location.reload(); }

    /** In a store app (updatesOn false), the game's store page for this phone (CONFIG.footer.storePages by BlinkoNative.platform), else null. */
    get storePage() {
      if (this.updatesOn) return null;
      const native = globalThis.BlinkoNative, pages = (GB.CONFIG.footer && GB.CONFIG.footer.storePages) || {};
      return (native && pages[native.platform]) || null;
    }

    /** What the footer card's arrows do: 'reload' on the web, 'store' in a store app that has a store page, null (no arrows) otherwise. */
    get updateAction() { return this.updatesOn ? 'reload' : this.storePage ? 'store' : null; }

    /** The arrows in a store app: open the store page. The app's web view hands a page off its own site to the phone, so the store app opens. */
    openStorePage() { const url = this.storePage; if (url && typeof location !== 'undefined') location.href = url; }

    /** True when the host offers accounts (the points module is plugged in: mount option `accounts: true`). Without it there is nothing to sign in to. */
    get hasAccounts() { return this.options.accounts === true; }
    /** The host clears this phone for a guest (mount option `clearPhone`: the Account drawer shows CLEAR THIS PHONE, sent as onAction('clear-phone')). */
    get canClearPhone() { return this.options.clearPhone === true; }

    /** The sign-in buttons the host offers, in order (mount option `signInWith`), or null for the game's usual list. */
    get signInWith() { return Array.isArray(this.options.signInWith) ? this.options.signInWith.slice() : null; }
    /** True when the host's leaderboard knows more than one board (the points engine: Blinko and All Giddy's apps): the leaderboard screen offers the choice. */
    get hasBoards() { return this.hasAccounts && typeof this.options.leaderboard === 'function'; }

    /**
     * The three home-screen numbers and where they come from, for the home screen, the Account drawer and the sync note (core/syncNote.js).
     * Signed in with the account's figures (profile.stats): the account's, also offline (the host passes the last synced profile with offline: true and
     * syncedAt). Otherwise this phone's own. The two are never added together. pending = counted rounds the host has not had confirmed yet.
     * pendingPoints = the points those rounds earned on this phone (the engine confirms the real number).
     * -> { source: 'account' | 'phone', bestTime, bestScore, record: { wins, losses }, offline, syncedAt, pending, pendingPoints, hasAccounts }
     */
    homeStats() {
      const p = this.profile, st = p && p.id && p.stats && typeof p.stats === 'object' ? p.stats : null;
      const base = { pending: p && +p.pending > 0 ? +p.pending : 0, pendingPoints: p && +p.pendingPoints > 0 ? +p.pendingPoints : 0, hasAccounts: this.hasAccounts };
      if (st)
        return {
          ...base,
          source: 'account',
          bestTime: +st.bestTime || 0,
          bestScore: +st.bestScore || 0,
          record: { wins: +st.wins || 0, losses: +st.losses || 0 },
          offline: p.offline === true,
          syncedAt: +p.syncedAt || 0,
        };
      const rec = this.getRecord() || {};
      return {
        ...base,
        source: 'phone',
        bestTime: +this.storage.getBestTime() || 0,
        bestScore: this.bestScore(),
        record: { wins: +rec.wins || 0, losses: +rec.losses || 0 },
        offline: false,
        syncedAt: 0,
      };
    }

    /** The highest points of any round on this device (0 if none yet): the best score. */
    bestScore() { return this.getResults().reduce((best, r) => Math.max(best, +r.points || 0), 0); }

    /** Remember a finished round { points, elapsed, won, themeId, at } for the leaderboard. */
    addResult(result) { (typeof this.storage.addResult === 'function' ? this.storage : this.local).addResult(result); }

    /** The win / loss record { wins, losses, bestStreak } from the host's storage if it keeps one, otherwise this device's own. */
    getRecord() { return (typeof this.storage.getRecord === 'function' ? this.storage : this.local).getRecord(); }

    /** Count a finished round: { won, bestStreak }. */
    addRecord(round) { (typeof this.storage.addRecord === 'function' ? this.storage : this.local).addRecord(round); }

    /** Every ball caught and coin collected so far { balls, coins: { CADG, GIDDY } }, from the host's storage if it keeps them (getLifetime / addLifetime), otherwise this device's own. */
    getLifetime() { return (typeof this.storage.getLifetime === 'function' ? this.storage : this.local).getLifetime(); }

    /** Add a finished round's collection: { balls, coins: { CADG: n, GIDDY: n } }. */
    addLifetime(round) { (typeof this.storage.addLifetime === 'function' ? this.storage : this.local).addLifetime(round); }

    /** One character's own records { wins, losses, bestScore, bestTime }, from the host's storage if it keeps them (getChar / addCharRound), otherwise this device's own. */
    getCharRecord(themeId) { return (typeof this.storage.getChar === 'function' ? this.storage : this.local).getChar(themeId); }

    /** Count a finished round for the character who played it: { themeId, won, points, elapsed }. */
    addCharRound(round) { (typeof this.storage.addCharRound === 'function' ? this.storage : this.local).addCharRound(round); }

    /** Card back colour themes (the theme store). Ids look like 'classic/royal-violet'; the host owns who has what, the game only shows it. */
    get themeState() { return this._themes || (this._themes = { unlocked: [].concat(this.options.unlockedThemes || []), selected: this.options.cardBackTheme || 'classic/original' }); }

    isThemeOwned(id) { const u = this.themeState.unlocked; return id === 'classic/original' || /^blinko\//.test(id) || u.includes(id) || u.includes('all'); }   // Blinko Original and Blinko's own look are open to everyone

    /**
     * The app look (how the menus, buttons and drawers look): 'legacy' (Blinko's own look, id blinko/legacy, the default) or 'liquidity' (Trip Sheet's
     * look, id trip-sheet/liquidity). Order: what the player or the host set this visit, the host's mount option, what this phone remembers, the config.
     * Trip Sheet's look is used only while the player has it (their account is linked to Trip Sheet, or they unlocked it): a look remembered on this
     * phone that they no longer have falls back to Blinko's. A host that asks for a look (mount option or setThemes) always gets it.
     */
    menuLook() {
      if (this._menuLook) return this._menuLook;
      if (this.options.menuTheme) return this.options.menuTheme;
      let saved = '';
      try { saved = this.getSettings().menuTheme || ''; } catch (e) { saved = ''; }
      if (saved === 'liquidity' && !this.isThemeOwned(GB.ThemeIds.LOOKS.liquidity)) saved = '';
      return saved || GB.CONFIG.menuTheme || 'legacy';
    }

    /** Use a menu look ('legacy' or 'liquidity'): remembered on this device, the menus repaint, an open theme store redraws. */
    setMenuLook(look) {
      look = look === 'legacy' ? 'legacy' : 'liquidity';
      this._menuLook = look;
      try { this.setSettings({ ...this.getSettings(), menuTheme: look }); } catch (e) { /* kept for this visit */ }
      if (this.onMenuLookChanged) this.onMenuLookChanged(look);
      if (this.onThemesChanged) this.onThemesChanged();
    }

    /** Points a locked card back costs (the host's catalog), or null when the host did not say: the theme store prints it under the padlock. */
    themePrice(id) { const p = this.themeState.prices && this.themeState.prices[id]; return typeof p === 'number' && p > 0 ? p : null; }

    selectedTheme() { const s = this.themeState.selected; return this.isThemeOwned(s) ? s : 'classic/original'; }

    /** The host (direct mount or iframe message) says what the player owns now and which is in use; an open theme store redraws. */
    setThemes({ unlocked, selected, menuTheme, prices } = {}) {
      const t = this.themeState, asked = this.askedUnlock('theme'), wasOwned = asked ? this.isThemeOwned(asked) : true;
      if (prices && typeof prices === 'object') t.prices = prices;
      const lookBefore = this.menuLook();
      if (menuTheme === 'legacy' || menuTheme === 'liquidity') this._menuLook = menuTheme;
      if (Array.isArray(unlocked)) t.unlocked = unlocked.map(String);
      if (typeof selected === 'string') t.selected = selected;
      const opened = asked && !wasOwned && this.isThemeOwned(asked) ? asked : null;
      if (opened) {   // the card back or app look the player just asked to unlock is theirs now: it goes straight into use (and the host is told, so the account keeps it)
        this._unlockAsk = null;
        const [collection] = opened.split('/'), look = GB.ThemeIds.lookOf(opened);
        if (look) {
          this._menuLook = look;
          try {
            this.setSettings({ ...this.getSettings(), menuTheme: look });
          } catch (e) {
            /* kept for this visit */
          }
          this.action('theme-selected', { id: opened, collection, kind: 'menu', selected: true, unlocked: true });
        } else {
          t.selected = opened;
          this.action('theme-selected', { id: opened, collection, unlocked: true });
        }
      }
      if ((menuTheme === 'legacy' || menuTheme === 'liquidity' || this.menuLook() !== lookBefore) && this.onMenuLookChanged) this.onMenuLookChanged(this.menuLook());   // the look changed (or the host set it): the menus repaint
      if (this.onThemeApplied) this.onThemeApplied(this.selectedTheme());   // the card backs repaint
      if (this.onThemesChanged) this.onThemesChanged();
      if (opened && this.onUnlocked) this.onUnlocked({ kind: 'theme', id: opened });   // the unlock plays where the player is looking (GB.UnlockFx)
    }

    /**
     * The id the player last asked the host to unlock (a tap on a locked tile or character), while that ask is fresh (UNLOCK_ASK_MS).
     * Only that item plays the unlock moment, so a list of unlocks arriving at sign-in or from another phone does not set off a show.
     */
    askedUnlock(kind) {
      const a = this._unlockAsk;
      if (!a || a.kind !== kind) return null;
      if (Date.now() - a.at > UNLOCK_ASK_MS) { this._unlockAsk = null; return null; }
      return a.id;
    }

    /** What each locked character costs in points: { buster: 15000 }. The home screen prints it in a gold pill above LOCKED. */
    setCharacterPrices(map) {
      this.characterPrices = map && typeof map === 'object' ? map : {};
      if (this.onCharactersChanged) this.onCharactersChanged();
    }
    characterPrice(id) { const p = (this.characterPrices || {})[id]; return typeof p === 'number' && p > 0 ? p : null; }

    /** The host says which characters are open now (a list of ids, or 'all'); locked ones show their padlock again if they are left out. */
    setUnlocked(ids) {
      const asked = this.askedUnlock('character'), was = asked ? (this.themes || []).find(t => t.id === asked) : null, wasLocked = !!(was && was.locked);
      this.options.unlocked = [].concat(ids || []).map(String);
      applyAccess(this.themes || [], this.options.unlocked);
      if (this.onCharactersChanged) this.onCharactersChanged();
      if (wasLocked && !was.locked) { this._unlockAsk = null; if (this.onUnlocked) this.onUnlocked({ kind: 'character', id: asked }); }
    }

    /** A home-screen tap the host may want to handle itself. Returns true if the host handled it. */
    action(name, data) {
      if ((name === 'unlock-theme' || name === 'unlock-character') && data && data.id) this._unlockAsk = { kind: name === 'unlock-theme' ? 'theme' : 'character', id: String(data.id), at: Date.now() };
      if (typeof this.onAction === 'function') this.onAction(name, data || {});   // an iframe host is told about the tap (it cannot answer in time to cancel it)
      if (typeof this.options.onAction !== 'function') return false;
      try { return this.options.onAction(name, data || {}) === true; } catch (err) { console.error('giddys-blinko: onAction handler failed', err); return false; }
    }

    addCard(id) { (typeof this.storage.addCard === 'function' ? this.storage : this.local).addCard(id); this.local.addUnseenCard(id); }
    /** What was collected since the collection was last opened ({ cardId: how many }); asking for it marks it as seen. */
    takeUnseenCards() { const u = this.local.getUnseenCards(); this.local.clearUnseenCards(); return u; }

    on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

    /** eventId is unique per event, so a host that retries a send can tell the server to ignore duplicates. */
    emit(type, tick, data) {
      if (!this.roundId) return;
      const evt = {
        schema: EVENT_SCHEMA,
        eventId: `${this.roundId}:${this.seq}`,
        roundId: this.roundId,
        seq: this.seq++,
        type,
        tick,
        at: Date.now(),
        game: { name: 'giddys-blinko', version: GB.VERSION, levelId: this.level.id, levelVersion: this.level.version, themeId: this.theme.id },
        data: data || {},
      };
      this.listeners.forEach(fn => { try { fn(evt); } catch (err) { console.error('giddys-blinko: onEvent handler failed', err); } });
      if (this.element && typeof this.element.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        this.element.dispatchEvent(new CustomEvent('giddys-blinko', { detail: evt }));
      }
    }
  }

  function validRound(r) { return !!r && typeof r.roundId === 'string' && r.roundId !== '' && Number.isFinite(+r.seed) && r.seed !== null && r.seed !== ''; }

  function resolve(registry, ref, kind) {
    const found = typeof ref === 'string' ? registry[ref] : ref;
    if (!found) throw new Error(`giddys-blinko: unknown ${kind} "${ref}"`);
    return found;
  }

  /** True on the live game sites, where ?unlock= in the address must not open anything. */
  function onProductionHost() {
    const host = String((globalThis.location && globalThis.location.hostname) || '').toLowerCase();
    return GB.CONFIG.access.productionHosts.includes(host);
  }

  /**
   * Lock or open each character: a character starts locked if its theme says `locked: true` or CONFIG.access.lockedCharacters names it, and stays
   * locked unless `open` names it (or 'all'). Calling it again with a new list locks or opens characters while the game is running.
   */
  function applyAccess(themes, open) {
    const listed = GB.CONFIG.access.lockedCharacters;
    themes.forEach(t => {
      if (t.lockedInFile === undefined) t.lockedInFile = !!t.locked;
      const locked = (t.lockedInFile || listed.includes(t.id)) && !open.includes(t.id) && !open.includes('all');
      if (locked) t.locked = true; else delete t.locked;
    });
  }

  /** The themes (characters for the select screen), the theme to start on and the level, looked up by name and checked. */
  function resolveSetup(options) {
    const themes = (options.themes || [options.theme === undefined ? 'default' : options.theme]).map(ref => resolve(GB.themes, ref, 'theme'));
    const theme = options.theme === undefined ? themes[0] : resolve(GB.themes, options.theme, 'theme');
    if (!themes.includes(theme)) themes.unshift(theme);
    // Which characters are open. The host decides (mount option `unlocked`, later game.setUnlocked or the iframe 'unlocked' message). The address trick
    // ?unlock=rex / ?unlock=all is for testing only: it is ignored on the live sites (CONFIG.access.productionHosts).
    const search = globalThis.location ? globalThis.location.search : '';
    const fromAddress = onProductionHost() ? [] : (new URLSearchParams(search).get('unlock') || '').split(',');
    applyAccess(themes, [].concat(options.unlocked || [], fromAddress).filter(Boolean));
    const look = onProductionHost() ? '' : new URLSearchParams(search).get('menu');   // ?menu=legacy tries Blinko Legacy on a test address
    if (look === 'legacy' && options.menuTheme === undefined) options.menuTheme = 'legacy';
    const level = resolve(GB.levels, options.level === undefined ? 'level1' : options.level, 'level');
    const problems = themes.reduce((list, t) => list.concat(GB.validate.theme(t)), GB.validate.level(level));
    if (problems.length) throw new Error('giddys-blinko: invalid theme or level:\n- ' + problems.join('\n- '));
    return { themes, theme, level };
  }

  /** How far the phone's notch / status bar ('top') or home indicator ('bottom') reaches in px (0 where there is none). */
  function notchPx(side = 'top') {
    try {
      const probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;left:0;top:0;width:0;visibility:hidden;padding-top:env(safe-area-inset-' + side + ',0px)';
      document.body.appendChild(probe);
      const px = parseFloat(getComputedStyle(probe).paddingTop) || 0;
      probe.remove();
      return px;
    } catch (e) { return 0; }
  }

  /** True when the game runs as an installed app / home-screen shortcut (iPhone or Android). */
  function standalone() {
    try { return !!(globalThis.navigator && globalThis.navigator.standalone) || !!(globalThis.matchMedia && globalThis.matchMedia('(display-mode: standalone)').matches); } catch (e) { return false; }
  }

  /** Fit the picture to the container's shape (a taller screen gets more height above the playfield, see src/core/view.js). True when it changed. */
  function measure(element) {
    const w = element.clientWidth || globalThis.innerWidth || 0;
    const fitted = GB.View.fit(w, element.clientHeight || globalThis.innerHeight || 0), inset = GB.View.setInset(notchPx('top'), w);
    const below = GB.View.setInsetBottom(notchPx('bottom'), w);
    return fitted || inset || below;
  }

  /**
   * Keep the picture the right size after rotating or an address bar moving, and hold the game when a touch screen is sideways (portrait only).
   * The host's pause() and the rotation hold have their own flags so neither undoes the other. Returns { pause, resume, destroy }.
   */
  function watchScreen(game, element, look) {
    let hostPaused = false, turnHeld = false;
    const sync = () => { if (!game.loop) return; const stop = hostPaused || turnHeld; if (stop && game.loop.sleep) game.loop.sleep(); else if (!stop && game.loop.wake) game.loop.wake(); };
    // Re-measure and, when the shape changed, resize the picture (the scene re-centres its camera on the resize). Before Phaser has booted there is
    // no canvas yet, so it waits for the 'ready' event instead.
    const refit = () => {
      if (!game.scale || !game.isBooted || !game.scale.canvas) return;
      try { if (globalThis.scrollX || globalThis.scrollY) globalThis.scrollTo(0, 0); } catch (e) { /* not allowed */ }   // a turned phone can leave the page scrolled a little
      if (standalone() && globalThis.innerHeight) { element.style.width = globalThis.innerWidth + 'px'; element.style.height = globalThis.innerHeight + 'px'; }   // an iPhone shortcut app can keep the old 100dvh for a while after a turn
      if (measure(element) && game.scale.setGameSize) game.scale.setGameSize(GB.CONFIG.width * GB.RES, GB.View.height * GB.RES);
      if (game.scale.refresh) game.scale.refresh();
      if (game.scale.updateBounds) game.scale.updateBounds();
    };
    // Touches are mapped using the canvas's position, which Phaser only re-reads on a resize. If the picture moved without one (a notch or title bar changing
    // size, a window nudged, a late rotation report) taps would land away from what is drawn. So the first touch after anything changes re-measures, and
    // every touch starts from fresh bounds.
    let dirty = false;
    const heal = () => { if (!game.scale || !game.isBooted || !game.scale.canvas) return; if (dirty) { dirty = false; refit(); } else if (game.scale.updateBounds) game.scale.updateBounds(); };
    ['touchstart', 'pointerdown', 'mousedown'].forEach(n => { if (typeof addEventListener === 'function') addEventListener(n, heal, true); });
    if (game.events && game.events.once) game.events.once('ready', refit);
    const viewport = GB.Viewport.watch(element, {
      refresh: () => refit(),
      changed: () => { dirty = true; },
      look,
      pause: () => { turnHeld = true; sync(); },
      resume: () => { turnHeld = false; sync(); },
    });
    return {
      pause: () => { hostPaused = true; sync(); },
      resume: () => { hostPaused = false; sync(); },
      destroy: () => { viewport.destroy(); ['touchstart', 'pointerdown', 'mousedown'].forEach(n => { if (typeof removeEventListener === 'function') removeEventListener(n, heal, true); }); },
    };
  }

  function mount(element, options = {}) {
    if (!element) throw new Error('giddys-blinko: mount needs an element');
    options = { ...options };   // never change the caller's object
    let bridge;
    const frame = GB.FrameBridge.connect(globalThis, caps => { if (caps.leaderboard) options.leaderboard = query => frame.leaderboard(query); },
      m => { if (bridge) bridge.setThemes(m); else { options.unlockedThemes = m.unlocked; options.cardBackTheme = m.selected; } },
      { unlocked: ids => { if (bridge) bridge.setUnlocked(ids); else options.unlocked = [].concat(options.unlocked || [], ids || []); },
        round: r => { if (bridge) bridge.setNextRound(r); else options.nextRound = () => r; } });   // null unless the page is in an iframe
    if (frame || /[?&](id|name)=/.test(globalThis.location ? globalThis.location.search : '')) {   // who is playing may come from the address: ?id=..&name=..
      options = { profile: GB.FrameBridge.profileFromUrl(globalThis.location && globalThis.location.search), ...options };
    }
    const { themes, theme, level } = resolveSetup(options);
    bridge = new HostBridge(options, level, theme, element);
    bridge.themes = themes;   // so setUnlocked can lock and open them later
    if (frame) {
      bridge.on(event => frame.send('event', { event }));
      bridge.onAction = (name, data) => frame.send('action', { name, data });
      frame.send('ready');
    }

    // Draw the canvas at the screen's pixel density (up to 3x) so art and text are crisp, not upscaled.
    // Lite mode (a plug-in, core/liteMode.js) may cap it and choose which characters preload; without it, as before.
    GB.RES = GB.LiteMode ? GB.LiteMode.boot(bridge.getSettings(), globalThis.devicePixelRatio) : GB.clamp(Math.ceil(globalThis.devicePixelRatio || 1), 1, 3);
    measure(element);
    // On a computer (a plug-in, src/desktopPlay.js): draw at the size the game is really shown, not the monitor's density of about 1, which
    // stretched a 360-pixel picture to fill the window (Tokin, Dec 26: "looks a bit shit"). Lite mode's Sharpness still caps it. Phones: as above.
    if (GB.DesktopPlay && GB.DesktopPlay.boot(globalThis, element)) {
      const desk = GB.DesktopPlay.res(element, globalThis.devicePixelRatio || 1);
      if (desk > GB.RES) GB.RES = GB.LiteMode ? GB.LiteMode.boot(bridge.getSettings(), desk) : GB.clamp(desk, 1, 3);
    }
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: element,
      width: GB.CONFIG.width * GB.RES,
      height: GB.View.height * GB.RES,
      backgroundColor: theme.colors.background,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      input: { activePointers: 3 },   // a second finger for the card viewer's pinch
      scene: new GB.GameScene({ themes, theme, level, bridge }),
    });

    // Intro over the game: Liquidity UX Games, then sponsors. Phaser keeps loading underneath.
    const settings = bridge.getSettings();
    const splash = GB.Splash.play(element, GB.Splash.plan(options, GB.CONFIG.splash), null, { motion: GB.Motion.enabled(settings), brand: GB.CONFIG.splash.brand, waitFor: bridge.whenReady });
    const screen = watchScreen(game, element, () => bridge.menuLook());

    // If the game cannot finish loading (no signal, too slow, pieces missing) show a clean message with TRY AGAIN instead of a half-built screen.
    // A host can take this over with the onLoadFail option (return true).
    let loadError = null;
    const reload = () => bridge.reloadGame();
    const watcher = GB.LoadError.watch(bridge, { show: info => {
      let handled = false;
      if (typeof options.onLoadFail === 'function') { try { handled = options.onLoadFail(info) === true; } catch (err) { console.error('giddys-blinko: onLoadFail handler failed', err); } }
      if (!handled) loadError = GB.LoadError.show(element, info, reload);
    } });
    watcher.retryWhenOnline(() => setTimeout(reload, 800));   // the signal came back: try again by itself

    // A newer build is out: the drawers' footer card says so and its arrows load it (never during a round), so nobody has to remove and re-add the shortcut.
    const roundBusy = () => { const sc = game.scene && game.scene.getScene && game.scene.getScene('Game'); return !!(sc && (sc.state === GB.STATE.PLAY || sc.state === GB.STATE.OUTRO)); };
    const updates =
      options.updateCheck === false
        ? null
        : GB.UpdateCheck.watch({
            base: bridge.assetBase,
            isBusy: roundBusy,
            show: latest => {
              bridge.setUpdateReady(latest);
              return { remove() {} };
            },
          });

    // Saves that could not reach the host are retried when the phone comes back online.
    const retrySaves = () => { bridge.setOnline(true); bridge.local.flush(); };
    const wentOffline = () => bridge.setOnline(false);
    if (typeof addEventListener === 'function') { addEventListener('online', retrySaves); addEventListener('offline', wentOffline); }

    return {
      game,
      on: fn => bridge.on(fn),
      /** For a host that shows the game in a slide: stop it while the slide is off screen, and carry on when it returns. */
      /** Tell the game which card back colour themes the player owns and which is in use: { unlocked: ['trip-sheet/ocean'], selected: 'trip-sheet/ocean' }. */
      setThemes: state => bridge.setThemes(state),
      /** Who is playing now: { id, name, avatarUrl, level, points, stats, cards, canLink, canDelete, nudge } (null = a guest). Call again any time. */
      setProfile: profile => bridge.setProfile(profile),
      /** true while the host is fetching the account's numbers (cards included), false once they are in: the CARDS button spins instead of showing a count. */
      setSyncing: on => bridge.setSyncing(on),
      /** The card series' states from the admin panel's switch (the points engine's GET /v1/series): { <series id>: 'preview' | 'live' | 'hidden' }. */
      setSeries: states => bridge.setSeries(states),
      /** The characters that are open now: a list of ids ('buster', 'rex'; 'giddy' is always free) or 'all'. Call again any time (for example after the player's points unlock one). */
      setUnlocked: ids => bridge.setUnlocked(ids),
      /** What each locked character costs in points: { buster: 15000 }. Call again any time (the home screen prints it above LOCKED). */
      setCharacterPrices: map => bridge.setCharacterPrices(map),
      /** The menu colours in use now (the card back theme and menu look the player chose), for a host that draws its own dialogs: { bg, card, ink, mut, line, acc, gz, ... }. */
      tokens: () => { const sc = game.scene && game.scene.getScene && game.scene.getScene('Game'); return sc ? Object.assign({}, GB.Tokens.current(sc), { look: GB.Tokens.menuTheme(sc) }) : null; },
      /** Run fn on the home screen: at once when it is showing, otherwise once the round and its results are over (a host's dialog never covers a round). */
      whenHome: fn => { const sc = game.scene && game.scene.getScene && game.scene.getScene('Game'); if (sc && sc.whenHome) sc.whenHome(fn); else fn(); },
      /** A round the server issued: { roundId, seed }, used for the next START only. Rounds without one are practice rounds. */
      setNextRound: round => bridge.setNextRound(round),
      /** Report your own server (the points engine) to the Pulse box: 'online' | 'offline' (anything else clears it back to "Not connected yet"). */
      setServerStatus: status => bridge.setServerStatus(status),
      pause: screen.pause,
      resume: screen.resume,
      /** Shuts everything down: the game, the intro, and the online listener. Safe to call twice. */
      destroy: () => {
        if (typeof removeEventListener === 'function') { removeEventListener('online', retrySaves); removeEventListener('offline', wentOffline); }
        screen.destroy();
        if (frame) frame.detach();
        watcher.stop();
        if (updates) updates.stop();
        if (loadError) loadError.remove();
        if (splash) splash.remove();
        game.destroy(true);
      },
    };
  }

  HostBridge.prototype.setOnline = function (on) { this.online = !!on; this.pulse.refresh(this.online); if (this.onStatusChanged) this.onStatusChanged(); };
  HostBridge.prototype.setServerStatus = function (status) { this.pulse.set('server', status === 'online' ? 'ok' : status === 'offline' ? 'down' : null); };

  GB.HostBridge = HostBridge;
  GB.resolveSetup = resolveSetup;   // exposed for the tests
  GB.mount = mount;

  globalThis.GiddysBlinko = {
    version: GB.VERSION,
    mount,
    themes: GB.themes,
    levels: GB.levels,
    validate: GB.validate,
    Replay: GB.Replay,
    HostPlatform: GB.HostPlatform,
    Storage: GB.Storage,
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
