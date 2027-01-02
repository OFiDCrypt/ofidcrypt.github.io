/**
 * The one Phaser scene. It runs the fixed-step loop, turns taps into world
 * drops, and moves between menu, play and end screens. The rules themselves
 * live in the World (src/sim/), the drawing in WorldView (src/view/).
 */
(function (GB) {
  'use strict';

  const { STATE } = GB;
  const HOME_QUEUE_MS = 450;   // what waited for the home screen (a host's sync summary) shows this long after the menu is back, once it has faded in

  class GameScene extends Phaser.Scene {
    /** themes = every character theme (the select screen cycles them); theme = the one to start on. */
    constructor({ themes, theme, level, bridge }) {
      super({ key: 'Game' });
      this.themes = themes && themes.length ? themes : [theme];
      this.theme = theme || this.themes[0];
      this.level = level;
      this.bridge = bridge;
      this.res = GB.RES || 1;   // the canvas is drawn at this multiple of the game's own units, so art stays sharp
    }

    // ---- setup ---------------------------------------------------------

    preload() {
      if (this.bridge.assetBase) this.load.setBaseURL(this.bridge.assetBase);
      this.loadFailures = [];
      this.load.on('loaderror', file => this.loadFailures.push(String((file && (file.src || file.key)) || 'a file')));   // any picture that does not arrive is reported, not ignored
      const queued = new Set(GB.CardArt.preload(this));   // card fronts: the half-size copies now, the full ones when a card is shown large
      GB.CardArt.bind(this);
      queued.add(GB.CONFIG.art.shadow.path);
      this.load.image(GB.CONFIG.art.shadow.path, GB.CONFIG.art.shadow.path);   // shared by every character
      GB.CONFIG.themeStore.collections.forEach(c => c.items.forEach(it => this.load.image('store/' + c.id + '/' + it.id, 'assets/cards/' + it.thumb)));   // theme store tiles
      GB.CardBack.preload(this, this.bridge.selectedTheme ? this.bridge.selectedTheme() : null);   // the card back's three layers (base, hexagons, logo)
      this.load.image(GB.CONFIG.art.titleLogo.path, GB.CONFIG.art.titleLogo.path);   // the home screen logo
      this.load.image(GB.CONFIG.player.avatar, GB.CONFIG.player.avatar);       // the player's picture on the home screen
      // Every character's small pictures (the home screen shows them all). With preload 'all' (normal) every character's heavy ones too; otherwise
      // only the chosen character's sheet, background and set piece (GB.ThemeAssets), and another character's load later (idle, or when picked).
      const all = GB.ThemeAssets.policy() === 'all';
      const later = new Set(all ? [] : this.themes.filter(t => t !== this.theme).flatMap(t => GB.ThemeAssets.heavy(t).map(h => h.path)));
      GB.ThemeAssets.heavy(this.theme).forEach(h => later.delete(h.path));   // a file the chosen character shares is loaded now
      this.themes.forEach(theme => {
        Object.values(theme.images).forEach(path => {
          if (path && !queued.has(path) && !later.has(path)) { queued.add(path); this.load.image(path, path); }
        });
      });
      (all ? this.themes : [this.theme]).forEach(t => GB.ThemeAssets.queue(this, t));
    }

    /** Build everything: textures and animations, sound, the round's views, the home screen and its overlay screens, then show the menu. */
    create() {
      if (this.loadFailures && this.loadFailures.length) {   // pieces are missing: do not build a half-drawn game; the load error screen offers TRY AGAIN
        this.failed = true;
        if (this.bridge.markFailed) this.bridge.markFailed({ files: this.loadFailures.slice() });
        return;
      }
      // The colour theme the player chose in the theme store. `change` (not `apply`) because the host may have named a theme after preload began (the account's choice arrives while the
      // game is still loading): its pictures are not here yet, so they are fetched now, and the card backs switch when they arrive instead of staying Blinko Original.
      if (this.bridge.selectedTheme) GB.CardBack.change(this, this.bridge.selectedTheme());
      this.bridge.onThemeApplied = id => GB.CardBack.change(this, id);
      this.bridge.onMenuLookChanged = () => { if (this.drawers) this.drawers.recolour(); };   // Blinko Legacy on or off: the drawers repaint
      // Appearance AUTO: the phone switching between light and dark repaints the drawers too
      try {
        const mq = globalThis.matchMedia && globalThis.matchMedia('(prefers-color-scheme: dark)');
        if (mq)
          mq.addEventListener
            ? mq.addEventListener('change', () => this.followAppearance(true))
            : mq.addListener(() => this.followAppearance(true));
      } catch (e) {
        /* no media queries: the choice still applies */
      }
      this.followScreenShape();
      this.buildArt();
      this.buildSound();
      this.buildRound();
      this.buildScreens();

      this.startedAt = -1000;
      this.endedAt = 0;
      this.autoSummaryAt = null;   // when the zoomed game-over moves on by itself
      this.autoMenuAt = null;      // when the results return to the menu by themselves
      this.input.on('pointerdown', pointer => this.onPointerDown(pointer));
      this.input.on('pointerup', pointer => this.onPointerUp(pointer));
      this.input.on('pointermove', pointer => this.onPointerMove(pointer));
      this.input.on('wheel', (_p, _o, _dx, dy) => this.drawers.wheel(dy));   // a mouse wheel scrolls the open drawer
      if (this.input.keyboard && this.input.keyboard.on) this.input.keyboard.on('keydown-ESC', () => this.drawers.escape());
      if (GB.DesktopPlay) GB.DesktopPlay.attach(this);   // on a computer: Space or Enter, and the arrow keys (src/desktopPlay.js)

      this.world.reset(this.bridge.peekSeed());   // scenery is visible behind the menu
      this.showMenu();
      this.warmLater();   // preload "idle": the other characters load once the home screen is still
      if (GB.testShot) GB.testShot(this);
      this.bridge.markReady();   // the intro may lift now: the pictures are loaded and the home screen is drawn
    }

    /** Frame the camera now, and again whenever the screen changes shape (rotation, address bar). */
    followScreenShape() {
      this.layoutCamera();
      if (this.scale && this.scale.on) {
        this.scale.on('resize', this.layoutCamera, this);
        this.events.once('shutdown', () => this.scale.off('resize', this.layoutCamera, this));
      }
    }

    /** The shared interface textures, every character's textures, and each character's hero animations. */
    buildArt() {
      GB.ui.ensureTextures(this);
      this.themes.forEach(theme => GB.TextureFactory.ensure(this, theme));
      this.themes.forEach(theme => GB.ThemeAssets.animate(this, theme));   // the characters whose sheets are here (the chosen one at start)
    }

    /** Sound starts on the first touch (phones keep audio locked until then) and follows the live settings. */
    buildSound() {
      this.sfx = new GB.Sound(() => this.settings || {});
      if (this.input && this.input.on) this.input.on('pointerdown', () => this.sfx.unlock());
      if (this.events && this.events.once) this.events.once('shutdown', () => this.sfx.destroy());
    }

    /** The simulation and the views that draw a round (HUD, banners, end-of-round animations, themed scenery). */
    buildRound() {
      this.world = new GB.World(this.level, evt => this.onWorldEvent(evt));
      this.stepper = new GB.FixedStepper();
      this.hud = new GB.Hud(this, this.theme);
      this.exit = new GB.ExitButton(this, { onLeave: () => { this.hud.stopGlow(); this.hud.hideHint(); this.testCrate.setVisible(false); this.fadeToMenu(); } });   // the way out of a round (view/exitButton.js)
      this.testCrate = new GB.TestCrate(this);   // temporary: a crate that gives a test card on each tap (view/testCrate.js)
      this.cardChips = new GB.CardChips(this);   // the cards caught this round, by the timer (view/cardChips.js)
      this.originalDrop = GB.OriginalDrop ? new GB.OriginalDrop(this) : null;   // an Original the engine put on this round's ticket, dropped like a rare card (view/originalDrop.js)
      this.banner = new GB.Banner(this);
      this.showcase = new GB.CardShowcase(this);   // the end-of-game card animation (view/cardShowcase.js)
      this.outro = new GB.LoseOutro(this);
      this.gameOver = new GB.GameOverOverlay(this);
      this.applyTheme(this.theme, true);
    }

    /** The home screen and the screens it opens (cards, settings, notice, help, leaderboard). Each returns to the menu when closed. */
    buildScreens() {
      this.menu = new GB.MenuOverlay(this, {
        themes: this.themes,
        index: Math.max(0, this.themes.indexOf(this.theme)),
        onStart: () => this.startRound(),
        onChange: theme => this.chooseTheme(theme),
        onCards: () => this.openCards(),
        profile: this.bridge.profile,
        onProfile: () => this.openHomeAction('profile'),
        onLeaderboard: () => this.openHomeAction('leaderboard'),
        onSettings: () => this.openHomeAction('settings'),
        onHelp: () => this.openHomeAction('help'),
        onThemes: () => this.openHomeAction('themes'),
        onBuilder: this.builderLink() ? () => this.openBuilder() : null,   // the crane under the trophy (web only)
        onSyncInfo: note => this.openSyncInfo(note),
      });
      this.watchBuilder();
      this.bridge.onProfileChanged = profile => {   // sign-in, link, payout, delete, a round sent or confirmed, offline
        if (GB.GameFeatures) GB.GameFeatures.refresh();   // a sign-in can change which switches are on (testers)
        if (this.menu && this.menu.topBar && this.menu.topBar.setProfile) this.menu.topBar.setProfile(profile);
        if (this.account && this.account.isOpen) this.account.render();
        if (this.settingsScreen && this.settingsScreen.isOpen) this.settingsScreen.render();   // the account line
        if (this.state === STATE.MENU && this.menu) { const h = this.paintHomeStats(); this.menu.setBest(h.bestTime, h.bestScore); this.paintCardCount(); }   // the account's cards may have arrived
        this.refreshOpenCards();   // a finished card swap, a gift or a paid round: an open collection shows the new counts at once
      };
      this.bridge.onSeriesChanged = () => { const b = this.cardBook; if (b && b.isOpen && !b.viewer) b.show(this.theme, b.owned, b.unseen); };   // a card series went live (or back): an open collection redraws
      this.bridge.onSyncingChanged = () => this.paintCardCount();   // the account's numbers started or finished loading: spinner or count
      this.bridge.onCharactersChanged = () => { if (this.menu && this.menu.refreshText) this.menu.refreshText(); };   // the host unlocked (or locked) a character while the game is open
      // An unlock the player asked for has come through: it plays where they are looking (the theme store, the profile drawer or the home portrait), GB.UnlockFx.
      this.bridge.onUnlocked = ({ kind, id }) => {
        if (kind === 'theme') { if (this.themeStore && this.themeStore.celebrate) this.themeStore.celebrate(id); return; }
        if (this.account && this.account.isOpen && this.account.celebrate(id)) return;
        if (this.state === STATE.MENU && this.menu && this.menu.celebrate) this.menu.celebrate(id);
      };
      this.drawers = new GB.Drawers(this);   // the left and right side windows every menu opens in (settings on the right, the rest on the left)
      this.lightMenus = GB.Tokens.isLight(this, GB.Tokens.menuTheme(this));   // light or dark menus now (Settings > Appearance)
      this.bridge.onUpdateChanged = build => this.drawers.list.forEach(d => d.card.setUpdate(build));   // a newer build is out: every drawer's footer card says so
      const back = { onClose: () => {} };   // the home screen never went away (it sits under the shade), so there is nothing to bring back
      this.cardBook = new GB.CardBook(this, { onClose: finish => {
        const knob = this.menu.cardsButtonUi, motion = GB.Motion.on(this);
        this.showMenu();
        if (motion) knob.lock();   // still locked at the right, as in the door's picture, until the door has closed; then it slides back
        this.menu.swingShut(this.doorKey, () => { finish(); knob.unlock(); });
      } });   // the exact reverse of openCards: the home screen swings shut over the collection, which goes once it is closed
      this.settings = this.bridge.getSettings();
      GB.Motion.apply(this, this.settings);
      if (GB.LiteMode) { GB.LiteMode.apply(this); this.onLiteSuggest = () => this.suggestLite(); }   // Lite mode (a plug-in): frame rate now, one suggestion if the phone struggles
      this.settingsScreen = new GB.SettingsScreen(this, {
        settings: this.settings,
        save: s => {
          this.bridge.setSettings(s);
          GB.Motion.apply(this, s);
          if (GB.LiteMode) GB.LiteMode.apply(this);
          this.applySky(s.skyZone);
          this.followAppearance();
        },
        ...back,
      });
      GB.View.sky = this.settings.skyZone > 0 ? this.settings.skyZone : 0;
      this.notice = new GB.NoticeScreen(this, back);
      this.account = new GB.AccountScreen(this, back);   // the profile button: who is playing, their record, cards and characters
      this.bridge.onStatusChanged = () => { if (this.account.isOpen) this.account.render(); };   // connection or server status changed: redraw the status card
      this.helpScreen = new GB.HelpScreen(this, back);   // the ? guide
      this.themeStore = new GB.ThemeStoreScreen(this, back);   // the easel: card back colour themes
      this.leaderboard = new GB.LeaderboardScreen(this, { fetch: q => this.bridge.fetchLeaderboard(q), ...back });
    }

    /**
     * Frame the playfield: the camera centres so the 360 x 640 playfield sits at the bottom and any extra height of a tall screen shows above it
     * (GB.View). Left alone during the zoomed game-over, which moves the camera itself.
     */
    layoutCamera() {
      if (this.state === STATE.OUTRO || (this.state === STATE.END && this.outro && this.outro.focus)) { this.layoutLate = true; return; }   // the close-up owns the camera: frame it again afterwards
      this.layoutLate = false;
      this.cameras.main.setZoom(this.res).centerOn(GB.CONFIG.width / 2, GB.View.centerY());
      if (this.hud && this.hud.place) this.hud.place();
      if (this.backdrop) this.backdrop.fitSky();   // a different screen shape means a different tap-area height
      const lift = GB.View.shift();   // screens built for the 640-high playfield sit in the middle of a taller picture
      if (this.menu && this.menu.fit) this.menu.fit();
      if (this.cardBook && this.cardBook.fit) this.cardBook.fit(); else if (this.cardBook && this.cardBook.layer && this.cardBook.layer.setY) this.cardBook.layer.setY(lift);   // the collection is laid out for the screen's shape (view/cardBookLook.js)
      if (this.drawers) this.drawers.relayout();   // the drawers cover the whole height of this screen
    }

    /**
     * The player picked another character on the home screen. Its heavy pictures may not be here yet (GB.ThemeAssets): then the world on screen stays
     * as the placeholder while they load, and the new one fades in over it. START waits for them. The character that is no longer in play lets its
     * heavy pictures go.
     */
    chooseTheme(theme) {
      const TA = GB.ThemeAssets, before = this.theme;
      // with preload 'picked' (Lite) the characters no longer in play let their heavy pictures go once the old world is off the screen
      const after = () => { if (TA.policy() === 'picked') this.themes.filter(t => t !== this.theme).forEach(t => TA.drop(this, t, [this.theme])); this.warmLater(); };
      if (TA.ready(this, theme)) {   // already here: the instant full-resolution switch, as before build 77
        this.pendingTheme = null;
        TA.animate(this, theme);
        TA.dim(this, false);
        if (before !== theme) this.applyTheme(theme, false, { after });
        return;
      }
      this.pendingTheme = theme;
      TA.dim(this, true);   // still loading: the old world dims under the home screen so the wait reads as a transition, not a frozen old world
      TA.ensure(this, theme, ok => {
        if (this.pendingTheme !== theme) return;   // another pick since: that one wins
        this.pendingTheme = null;
        TA.dim(this, false);
        if (!ok) { this.themeLoadFailed = theme; return; }   // could not load (offline and not saved): stay as it is; picking it again tries again
        this.applyTheme(theme, false, { fade: before !== theme, after });
        if (this.startWhenReady) { this.startWhenReady = false; this.startRound(); }
      });
    }

    /**
     * Preload 'idle': once the home screen has been still for CONFIG.themeAssets.idleMs, load the next character that is not here yet, then the
     * next, one at a time, so a later pick is usually instant. Only on the home screen (never during a round), and never while a pick is loading.
     */
    warmLater() {
      const TA = GB.ThemeAssets, cfg = GB.CONFIG.themeAssets || {};
      if (TA.policy() !== 'idle' || !this.time || !this.time.delayedCall) return;
      if (this.warmTimer && this.warmTimer.remove) this.warmTimer.remove(false);
      this.warmTimer = this.time.delayedCall(cfg.idleMs || 1200, () => {
        this.warmTimer = null;
        if (this.state !== 'menu' || this.pendingTheme || this.warming) { this.warmLater(); return; }
        const next = TA.nextCold(this, this.themes, this.theme);
        if (!next) return;
        this.warming = true;
        TA.ensure(this, next, () => { this.warming = false; this.warmLater(); });
      });
    }

    /** Switch every themed visual to another character. Only allowed from the menu. o.fade: the new world fades in over the old, then the old goes. */
    applyTheme(theme, first, o = {}) {
      const old = this.worldView ? { world: this.worldView, back: this.backdrop } : null;
      if (old) {
        old.world.clearDynamic();
        if (!o.fade) { old.world.destroy(); old.back.destroy(); }
      }
      this.theme = theme;
      this.bridge.theme = theme;
      if (GB.DesktopPlay) GB.DesktopPlay.theme(theme);   // on a computer the sides show this character's scene
      this.backdrop = new GB.Backdrop(this, theme);
      this.backdrop.fitSky();
      this.worldView = new GB.WorldView(this, this.world, theme);
      this.hud.setTheme(theme);
      if (!first) this.world.reset(this.bridge.peekSeed());
      if (old && o.fade) {   // a crossfade at full resolution: the new world fades in while the old one fades out, then the old one goes (nothing pops in)
        const parts = (back, wv) => [...back.objects, ...wv.statics, ...(wv.hero && wv.hero.parts ? wv.hero.parts() : [])];
        const ms = (GB.CONFIG.themeAssets && GB.CONFIG.themeAssets.switchMs) || GB.ThemeAssets.FADE_MS;
        GB.ThemeAssets.fadeIn(this, parts(this.backdrop, this.worldView), ms);
        GB.ThemeAssets.fadeOut(this, parts(old.back, old.world), ms, () => { old.world.destroy(); old.back.destroy(); if (o.after) o.after(); });
      } else if (o.after) o.after();
    }

    // ---- round state ---------------------------------------------------

    /**
     * The home screen swings open on its left hinge and uncovers the collection, which waits underneath. The knob stays locked at the end (the latch has clicked),
     * a picture of the home screen is taken and becomes the door (instant when Motion effects are off or there is no picture).
     */
    openCards() {
      const show = () => this.cardBook.show(this.theme, this.bridge.getCards(), this.bridge.takeUnseenCards());
      if (GB.CardBookLook) GB.CardBookLook.load(this);   // the Giddy's Cards space picture and logo, on their way while the door opens
      if (!GB.Motion.on(this) || !(this.renderer && this.renderer.snapshot)) { show(); this.menu.hide(); return; }
      this.cardsOpening = true;
      this.menu.cardsButtonUi.lock();   // the knob has clicked: it stays at the right end while the door opens, and is still there when it closes
      this.time.delayedCall(160, () => {
        this.menu.captureDoor(key => {
          this.cardsOpening = false;
          this.doorKey = key;
          show();
          this.menu.swingOpen(key, () => this.menu.hide());
          if (!key) this.menu.hide();
        });
      });
    }

    /** True while any screen opened from the home screen is covering it. */
    /**
     * An open collection redraws when the account's card counts changed (Madden, Jan 2: after a card swap the collection must show the
     * new card sooner). Cards that went up get the NEW mark, as on opening. Left alone while one card is open large (the viewer), and when
     * nothing changed, so a page never jumps for nothing.
     */
    refreshOpenCards() {
      const b = this.cardBook;
      if (!b || !b.isOpen || b.viewer || !this.bridge || typeof this.bridge.getCards !== 'function') return;
      const now = this.bridge.getCards() || {}, was = b.owned || {};
      const ids = new Set(Object.keys(now).concat(Object.keys(was)));
      let changed = false;
      const unseen = Object.assign({}, b.unseen || {});
      ids.forEach(id => {
        const a = +now[id] || 0, w = +was[id] || 0;
        if (a !== w) changed = true;
        if (a > w) unseen[id] = (+unseen[id] || 0) + (a - w);
      });
      if (changed) b.show(this.theme, now, unseen);
    }

    get overlayOpen() { return this.cardsOpening || this.cardBook.isOpen || this.drawers.engaged; }

    /**
     * A tap on the profile picture, leaderboard or settings. The host app may handle it (return true
     * from onAction); otherwise the game shows its own screen.
     */
    openHomeAction(name) {
      if (this.state !== STATE.MENU || this.overlayOpen) return;
      if (name !== 'settings' && name !== 'help' && name !== 'themes' && this.bridge.action(name)) return;
      this.openDrawerScreen(name);
    }

    // ---- the world builder button (Dec 29, Madden: "make sure the build preview button is there as well ... enable that for testers cause we
    // have the switch already"). The admin panel's 'builder' switch (src/gameFeatures.js) lights it; it opens builder/ in a new tab. ----

    /**
     * Where the builder opens: builder/ beside the game on the web; in the store apps the website's builder (CONFIG.builder.appUrl) in the phone's
     * browser, since the app doesn't carry builder/ (Madden, Dec 29: "The builder and Plinko can also go in the app"). Null: no button
     * (also in the family version, which never leads to the full website).
     */
    builderLink() {
      const C = globalThis.Capacitor, app = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform()), b = GB.CONFIG.builder || {};
      if (!b.enabled || typeof globalThis.open !== 'function') return null;
      // The family version (src/familyMode.js, Jan 1 2027) has no crane: it would open the full website, wallets and all, in the browser.
      if (GB.Family && GB.Family.on()) return null;
      return app ? (b.appUrl || null) : 'builder/';
    }

    /** Light the crane button when the switch is on for this player, grey when it is off (or not read yet), and again whenever it changes. */
    watchBuilder() {
      const paint = () => { if (this.menu && this.menu.topBar) this.menu.topBar.setBuilder(!!(GB.GameFeatures && GB.GameFeatures.on('builder'))); };
      paint();
      if (GB.GameFeatures) GB.GameFeatures.onChange(paint);
    }

    openBuilder() {
      if (this.state !== STATE.MENU || this.overlayOpen) return;
      if (GB.GameFeatures && GB.GameFeatures.on('builder')) { globalThis.open(this.builderLink(), '_blank', 'noopener'); return; }
      this.notice.show(this.theme, { title: 'World builder', icon: 'ui/icon-crane', headline: 'Testers only', message: 'The world builder is switched on for testers for now.' });
    }

    /** Open one of the game's own screens in its drawer: settings on the right, everything else on the left. `slide` false = wait at the edge for a finger to pull it. */
    openDrawerScreen(name, opts) {
      if (name === 'settings') return this.settingsScreen.open(this.theme, opts);
      this.drawers.left.setReturn(opts && opts.from);   // a screen opened from another screen of this drawer (Account > Leaderboard) gets an arrow back to it
      this.lastLeft = name === 'themes' || name === 'help' || name === 'leaderboard' ? name : this.lastLeft;
      if (name === 'help') this.helpScreen.open(this.theme, opts);
      else if (name === 'themes') this.themeStore.open(this.theme, opts);
      else if (name === 'profile') this.account.show(this.theme, opts);
      else if (name === 'chat' && this.chatPanel())
        this.chat.open(this.theme, opts); // Ask Giddy, in this same drawer
      else if (name === 'leaderboard' && (!GB.CONFIG.player.comingSoon || this.bridge.hasLeaderboard))
        this.leaderboard.show(this.theme, opts);
      else
        this.notice.show(
          this.theme,
          {
            title: name === 'leaderboard' ? 'Leaderboards' : 'Accounts',
            icon: name === 'leaderboard' ? 'ui/icon-trophy' : '',
            message: GB.CONFIG.player.message,
            headline: 'Coming soon',
            ...(name === 'leaderboard'
              ? {
                  level: 1,
                  lead: 'Points that carry over',
                  entries: [{ icon: 'friends', lead: 'Challenge friends', body: 'Send a friend your best round and see who beats it.' }],
                  stats: this.lifetimeStats(),
                }
              : {}),
          },
          opts
        );
    }

    /** The lifetime record for the Leaderboards notice: balls caught, coins collected (every kind) and cards collected, as ready-to-show numbers. */
    lifetimeStats() {
      const fmt = n => Number(n || 0).toLocaleString('en-US'), t = (this.bridge.getLifetime && this.bridge.getLifetime()) || { balls: 0, coins: {} };
      const cards = this.bridge.getCards ? Object.values(this.bridge.getCards() || {}).reduce((sum, n) => sum + (+n || 0), 0) : 0;
      return [
        { icon: 'ball', value: fmt(t.balls), label: 'Balls caught' },
        { icon: 'coin', value: fmt(Object.values(t.coins || {}).reduce((sum, n) => sum + (+n || 0), 0)), label: 'Coins collected' },
        { icon: 'card', value: fmt(cards), label: 'Cards collected' },
      ];
    }

    /** What a pull tab opens: Settings on the right; on the left the guide you used last (the Help guide the first time). */
    beginDrawer(side) {
      if (this.state !== STATE.MENU || this.overlayOpen) return false;
      this.openDrawerScreen(side === 'right' ? 'settings' : this.lastLeft || 'help', { slide: false });
      return true;
    }

    showMenu() {
      this.state = STATE.MENU;
      this.leaveGameOver();
      if (this.layoutLate) this.layoutCamera();   // the screen changed shape while a close-up held the camera
      this.hud.setVisible(false);
      this.cardChips.reset();
      this.cardChips.setVisible(false);
      if (this.originalDrop) this.originalDrop.reset();
      if (this.testCrate) this.testCrate.setVisible(false);
      this.paintCardCount();
      const h = this.paintHomeStats();
      this.menu.show(h.bestTime, h.bestScore);
      const gain = this.cardGain; this.cardGain = null;
      if (gain) this.menu.flashCards(gain);
      if (this.plinkoPending) {   // the Plinko bonus this game won (src/plinkoBonus.js): opens once the home screen is up
        this.plinkoPending = false;
        const s = this.roundSeed, roundId = this.plinkoRoundId;
        if (this.time && this.time.delayedCall) this.time.delayedCall(600, () => GB.PlinkoBonus.show({ seed: s, roundId }));
      }
      if (this.liteSuggestPending && this.time && this.time.delayedCall) this.time.delayedCall(700, () => this.showLiteSuggestion());
      this.runHomeQueue();
    }

    /** Run fn on the home screen (the host's whenHome): now when it is up, else once showMenu puts it back after a round. */
    whenHome(fn) {
      if (typeof fn !== 'function') return;
      if (this.state === STATE.MENU) { fn(); return; }
      (this.homeQueue = this.homeQueue || []).push(fn);
    }

    /** What waited for the home screen runs once the menu has faded in (HOME_QUEUE_MS), each once, in the order it came. */
    runHomeQueue() {
      if (!this.homeQueue || !this.homeQueue.length) return;
      const list = this.homeQueue; this.homeQueue = [];
      const run = () => {
        if (this.state !== STATE.MENU) { this.homeQueue = list.concat(this.homeQueue); return; }   // a new round started meanwhile: wait for the next home screen
        list.forEach(fn => { try { fn(); } catch (err) { console.error('giddys-blinko: whenHome handler failed', err); } });
      };
      if (this.time && this.time.delayedCall) this.time.delayedCall(HOME_QUEUE_MS, run); else run();
    }

    /**
     * Light or dark menus (Settings > Appearance, GB.Tokens.isLight): when the answer changes, every drawer repaints in the new colours, the open one
     * included. Also called when the phone itself switches (that matters only for AUTO and the Liquidity look).
     */
    followAppearance() {
      const light = GB.Tokens.isLight(this, GB.Tokens.menuTheme(this));
      if (light === this.lightMenus) return;
      this.lightMenus = light;
      if (this.drawers) this.drawers.recolour();
    }

    /** Lite mode's one suggestion (the phone kept missing frames in a round, Lite mode off): noted now, shown once the home screen is back. */
    suggestLite() {
      this.bridge.setSettings(this.settings);   // settings.liteHint is set: it is never suggested again
      this.liteSuggestPending = true;
    }

    /** The suggestion itself, in the notice drawer: a short bold line, then what it does, and TURN ON LITE MODE (closing it is "not now"). */
    showLiteSuggestion() {
      if (!this.liteSuggestPending || this.state !== STATE.MENU || this.overlayOpen) return;
      this.liteSuggestPending = false;
      const w = GB.CONFIG.liteMode;
      this.notice.show(this.theme, { title: w.title, message: w.message,
        action: { label: w.button, onClick: () => {
          this.settings.liteMode = true; GB.LiteMode.switched(this.settings); this.bridge.setSettings(this.settings); GB.LiteMode.apply(this); this.notice.close();
        } } });
    }

    /** The CARDS button's count, or its spinning arrows while the account's cards are still on their way (bridge.syncing). */
    paintCardCount() {
      if (!this.menu || !this.menu.setCardCount) return;
      const n = GB.cardCount(this.bridge.getCards());   // wallet cards count for a player who holds them (1/9 with Golden Giddy)
      this.menu.setCardCount(n.have, n.total, !!this.bridge.syncing);
    }

    /** The record and the sync note under the home numbers, from bridge.homeStats() (the account's when signed in, else this phone's). Returns the stats. */
    paintHomeStats() {
      const h = this.bridge.homeStats();
      this.menu.setRecord(h.record);
      this.menu.setSyncNote(h);
      return h;
    }

    /** The "?" beside the sync note: what the note means, in the notice drawer; a guest whose host offers accounts also gets the button to the Account drawer. */
    openSyncInfo(note) {
      if (this.state !== STATE.MENU || this.overlayOpen || !note) return;
      const h = note.help, sign = h.signIn, chat = this.chatPanel();
      this.notice.show(this.theme, { title: h.title, headline: h.headline, message: sign ? `${h.message} ${sign.line}` : h.message,
        action: sign ? { label: sign.button, onClick: () => this.openDrawerScreen('profile') } : null,
        actions: chat ? [{ label: GB.CONFIG.chat.button, onClick: () => this.openDrawerScreen('chat', { topic: 'sync-note' }) }] : [] });
    }

    /**
     * Ask Giddy (a plug-in): the chat in the left drawer, GB.ChatScreen on the shared core (src/chat/chatCore.js). Made the first time it is needed,
     * so the conversation stays while the game runs. The question is typed in the drawer's footer: the purple CHAT button turns into the text box
     * (GB.ChatInput). null when it is switched off in the config or its files are not loaded.
     */
    chatPanel() {
      const cfg = GB.CONFIG.chat;
      if (!cfg || !cfg.enabled || !GB.ChatScreen || !globalThis.GiddyChatCore) return null;
      if (GB.Parent && !GB.Parent.allows('ask-giddy')) return null;   // family version: off until a parent turns it on (src/parentControls.js)
      if (!this.chat) this.chat = new GB.ChatScreen(this, { url: cfg.url, place: cfg.place, enabled: true, onClose: () => {} });
      return this.chat;
    }

    startRound() {
      if (this.state !== STATE.MENU || this.theme.locked) return;   // a locked (coming soon) character cannot start
      if (this.pendingTheme) { this.startWhenReady = true; return; }   // the picked character's pictures are still on their way: it starts when they arrive

      this.leaveGameOver();
      const seed = this.bridge.newRound();
      this.roundSeed = seed;   // also rolls the Plinko bonus after the game (src/plinkoBonus.js)
      this.worldView.clearDynamic();
      this.cardChips.reset();
      this.world.reset(seed);
      if (this.originalDrop) this.originalDrop.arm(this.bridge.original);
      this.stepper.reset();
      this.refreshHud();

      this.menu.hide();
      this.banner.hide();
      this.hud.setVisible(true);
      this.ownedAtStart = Object.assign({}, this.bridge.getCards());   // which cards are new this round
      this.bestScoreAtStart = this.bridge.bestScore();
      this.hud.setBest(this.bridge.storage.getBestTime(), this.bestScoreAtStart);
      this.hud.showHint();
      this.testCrate.setVisible(true);
      this.cardChips.setVisible(true);   // the foam tray the caught cards drop into
      this.startedAt = this.time.now;
      this.state = STATE.PLAY;
      this.bridge.emit('round_started', 0, {
        seed,
        levelId: this.level.id,
        levelVersion: this.level.version,
        themeId: this.theme.id,
        ballName: this.theme.ballName || 'ball',
        practice: !!this.bridge.practice,
      });
    }

    finishRound() {
      const won = this.world.status === 'won';
      if (won) this.sfx.win(); else this.sfx.lose();

      const w = this.world;
      this.refreshHud(w.status);   // the last step ended the round before the counters were redrawn: show the final 15/15 or 30/30, both numbers in the result's colour
      this.hud.stopGlow();
      this.hud.hideHint();
      this.testCrate.setVisible(false);   // (the card tray stays, kept still on the screen through the close-up, until the results take it in)
      this.newBest = false;
      this.newBestScore = w.points() > 0 && w.points() > (this.bestScoreAtStart || 0);
      const result = this.buildResult(won);
      this.bridge.addResult({ points: w.points(), elapsed: w.elapsed, won, bestStreak: w.bestStreak, themeId: this.theme.id, at: Date.now() });
      if (this.bridge.addRecord) this.bridge.addRecord({ won, bestStreak: w.bestStreak });
      this.plinkoRoundId = this.bridge.practice ? null : this.bridge.roundId;   // the engine's round: its Plinko prizes can count (testers, plinko-every-round)
      this.plinkoPending = !!(GB.PlinkoBonus && GB.PlinkoBonus.roll(this.roundSeed, { roundId: this.plinkoRoundId }));   // build 119: a Plinko bonus round opens over the home screen
      if (this.bridge.addLifetime) this.bridge.addLifetime({ balls: w.caught, coins: w.coinsByKind });
      const claim = GB.CardClaim.build(w.summary(), this.bridge.account || 'guest');   // placeholder for the server: handed to the host, nothing is sent
      if (claim) this.bridge.emit('card_claim', w.tick, claim);
      if (this.bridge.addCharRound) this.bridge.addCharRound({ themeId: this.theme.id, won, points: w.points(), elapsed: w.elapsed });
      const text = result;
      const animated = this.settings.animatedGameOver && GB.Motion.on(this);
      if (!won && !animated) { this.showResult(text, false); return; }   // plain results screen
      if (won) {   // she holds the ball up while rainbow confetti falls
        this.showResult(text, true);
        if (this.newBest) this.hud.newBest('time');
        if (this.newBestScore) this.hud.newBest('score');
        if (GB.Motion.on(this)) GB.Effects.confetti(this);
        return;
      }
      // Losing: pause, zoom in on her facing forward, then fade the game-over panel in over her.
      this.state = STATE.OUTRO;
      this.hud.hideHint();
      this.outro.play(this.world.hero.x, focus => {
        this.state = STATE.END;
        this.endedAt = this.time.now;
        this.endPage = 'zoom';
        this.autoSummaryAt = this.time.now + GB.CONFIG.gameOver.autoSummarySeconds * 1000;
        this.pendingSummary = text;
        this.gameOver.show(focus, { points: w.points(), caught: w.caught, lost: w.lost, coins: w.coinCount, elapsed: w.elapsed });
      });
    }

    /** The results screen's content: one COINS category (gold, silver, bouncy balls), cards, bonus and the total. */
    buildResult(won) {
      const w = this.world, cfg = GB.CONFIG;
      // Line one is the time (wins only). Line two names the records set, as "New: Best time! Best score!", each in its own colour.
      let subtitle = '';
      const records = [];
      if (won) {
        const elapsed = w.elapsed;
        subtitle = `Time ${elapsed.toFixed(2)}s`;
        const best = this.bridge.storage.getBestTime();
        if (!best || elapsed < best) { this.bridge.storage.setBestTime(elapsed); records.push({ text: 'Best time!', color: '#7fe8ff' }); this.newBest = true; }
      }
      if (this.newBestScore) records.push({ text: 'Best score!', color: '#ffd34d' });
      const colors = { cadg: '#ffd34d', giddy: '#e3ebf5', balls: '#ff9ae6' };   // gold, silver, bouncy balls
      const sections = [];
      const coinRows = cfg.coin.kinds.filter(k => w.coinsByKind[k.symbol]).map(k => {
        const n = w.coinsByKind[k.symbol];
        return { label: `${n === 1 ? k.name : k.plural} × ${n}`, value: n * k.points, color: colors[k.id], icon: GB.texKey(this.theme, k.slot) };
      });
      // Every ball caught is a bouncy ball (EXPB), named after this world's item (balls, bulbs, gloves).
      if (w.caught) {
        const bp = cfg.scoring.ballPoints, plain = w.ballsByMultiplier[1] || 0;
        if (plain) coinRows.push({ label: `${this.theme.ballPlural || 'Balls'} × ${plain}`, value: plain * bp, color: colors.balls, icon: GB.texKey(this.theme, 'ball') });
      }
      if (coinRows.length) sections.push({ heading: 'COINS', rows: coinRows });
      // STREAK: the longest run, then what each step of the climbing multiple earned (balls caught at 2x, 3x ...), so it is clear what paid what.
      if (w.bestStreak >= cfg.streak.min) {
        const bp = cfg.scoring.ballPoints, rows = [];
        Object.keys(w.ballsByMultiplier).map(Number).filter(m => m > 1).sort((a, b) => a - b).forEach(m => {
          const n = w.ballsByMultiplier[m];
          // Colours mirror the game: the multiple in cyan like "2x POINTS" and a little bigger with each step (2x 17, 3x 19, 4x 21, 5x 23), the words and points in the streak's yellow, the quantity plain white, straight after the words with a normal space like the rows above.
          rows.push({
            parts: [
              { text: `${m}x`, color: cfg.hud.streakBonus.color, bold: true, size: 17 + 2 * (m - 2) },
              { text: 'streak balls', color: '#ffe36a' },
              { text: `× ${n}`, color: '#ffffff' },
            ],
            label: `${m}x streak balls × ${n}`,
            value: n * bp * m,
            color: '#ffe36a',
            icon: GB.texKey(this.theme, 'ball'),
          });
        });
        sections.push({ heading: 'STREAK', headingValue: `Best: ${w.bestStreak} in a row`, rows });
      }
      const got = this.caughtCards();   // the round's cards, and an Original caught in it
      this.cardGain = got.length ? { count: got.length, isNew: GB.CardShowcase.entries(got, this.ownedAtStart || {}).some(e => e.isNew) } : null;   // the badge the home screen shows on CARDS
      if (got.length) {   // shown as small cards; the showcase grows them (see view/cardShowcase.js)
        const entries = GB.CardShowcase.entries(got);
        sections.push({
          heading: 'CARDS',
          headingValue: `+${w.cardPoints()}`,
          thumbs: entries.map(e => ({
            key: GB.texKey(this.theme, e.kind.slot),
            backKey: GB.cardBackKey(this, e.kind),
            held: GB.cardHeld(e.kind),
            rarity: e.kind.rarity,
            kind: e.kind.id,
            count: e.count,
          })),
        });
      }
      if (w.timeBonus() > 0) sections.push({ heading: 'BONUS', rows: [{ label: 'Time bonus', value: w.timeBonus() }] });
      return { title: won ? 'You win!' : 'Game over', subtitle, records, sections, total: w.points(), prompt: 'Tap to continue' };
    }

    /** Remove every end-of-round screen and put the camera back. */
    leaveGameOver() {
      this.autoSummaryAt = this.autoMenuAt = null;
      if (this.showcase) this.showcase.cancel();
      this.gameOver.hide();
      this.banner.hide();
      this.outro.cancel();
      this.endPage = null;
    }

    /** A tap on the end screen: zoomed game-over -> (optionally) the full summary -> menu. */
    advanceEnd() {
      this.autoSummaryAt = null;
      if (this.endPage === 'zoom' && GB.CONFIG.gameOver.summaryAfterZoom) {
        // Transition: the overlay fades, the camera zooms back out, then the full results fade in.
        this.state = STATE.OUTRO;
        this.gameOver.fadeOut(300);
        this.outro.release(() => { this.endPage = 'summary'; this.showResult(this.pendingSummary, true); });
        return;
      }
      this.fadeToMenu();
    }

    /** From an end screen back to the main menu: the picture fades to the dark of the menu, the menu is put up, and it fades back in (a plain switch with motion off). */
    fadeToMenu() {
      const cam = this.cameras && this.cameras.main, ms = GB.CONFIG.gameOver.menuFadeMs;
      if (!cam || !cam.fadeOut || !this.time || !this.time.delayedCall || !GB.Motion.on(this) || this.state === STATE.MENU) { this.showMenu(); return; }
      this.state = STATE.OUTRO;   // taps are ignored while it fades
      this.autoSummaryAt = this.autoMenuAt = null;
      if (this.showcase) {
        const settled = !this.showcase.active;   // the results are showing (not the card showcase): the pile of cards pushes off to the right as they go
        if (settled) this.showcase.pileExit();
        this.showcase.cancel(settled);   // a pile still on screen is removed by showMenu below, once the picture has faded
      }
      cam.fadeOut(ms, 20, 10, 40);
      this.time.delayedCall(ms + 30, () => { this.showMenu(); cam.fadeIn(ms, 20, 10, 40); });
    }

    /** The results panel. With cards collected (and `showcase` not false) it holds for a few seconds, then the card showcase plays; a tap there brings the panel back. */
    showResult(text, fancy, { showcase = true } = {}) {
      this.state = STATE.END;
      this.endedAt = this.time.now;
      this.resultText = text; this.resultFancy = fancy;
      const dock = showcase && GB.cardSuspense() && text.sections.some(s => s.thumbs) && this.cardChips.items.length > 0;   // the first results: the card tray from the corner glides into the CARDS section
      const slamIn = !showcase && GB.cardSuspense() && GB.Motion.on(this) && text.sections.some(s => s.thumbs);   // the second results: the empty tray slams down from the top, then the cards turn over in it
      this.banner.show(text, { dim: fancy, fade: fancy, holdCards: dock || slamIn });
      if (slamIn) this.banner.slamCardsIn();
      if (dock)
        this.cardChips.dockInto(
          this.banner.tray
            ? {
                x: this.banner.tray.x,
                y: this.banner.tray.y,
                s: GB.Banner.BOARD_SCALE,
                slotOf: id => this.banner.thumbs.findIndex(t => t.kind === id),
              }
            : null,
          () => this.banner.revealCards(200)
        );
      else if (showcase) this.cardChips.dockInto(null);
      this.autoMenuAt = this.time.now + GB.CONFIG.gameOver.autoMenuSeconds * 1000;
      this.banner.setCountdown(GB.CONFIG.gameOver.autoMenuSeconds);
      if (showcase && this.showcase && text.sections.some(s => s.thumbs)) {
        this.autoMenuAt = null;   // the countdown waits while the cards are shown, and starts again when the panel comes back
        this.banner.countdown.setVisible(false);
        this.showcase.start(GB.CardShowcase.entries(this.caughtCards(), this.ownedAtStart || {}), () => {
          this.resultText.sections.forEach(s => (s.thumbs || []).forEach(t => { t.held = false; }));   // the cards have all been turned over: the results come back with every card face up
          this.showResult(this.resultText, true, { showcase: false });
        });
      }
    }

    // ---- input ---------------------------------------------------------

    /** Pointer positions arrive in canvas pixels; the game works in its own units. */
    toGame(v) { return v / this.res; }

    /** A canvas y as a world y: the canvas starts at the top of the extra height above the playfield. */
    toGameY(v) { return GB.View.toWorldY(v, this.res); }

    /** Use a new tap-area height (0 = automatic) from Settings or a drag. */
    applySky(zone) {
      GB.View.sky = zone > 0 ? zone : 0;
      if (this.backdrop) this.backdrop.fitSky();
    }

    /** True when a touch at game point (gx, gy) is on the drag handle of the tap-area line. */
    onSkyGrip(gx, gy) {
      const { grabX, grabHalfW, grabReach } = GB.CONFIG.view.sky;
      return Math.abs(gx - grabX) <= grabHalfW && Math.abs(gy - GB.View.line()) <= grabReach;
    }

    /** Dragging the handle moves the line (and so the tap area's height) as the finger moves. */
    onPointerMove(pointer) {
      if (this.cardBook && this.cardBook.isOpen) this.cardBook.pointerMove(pointer);   // a card's tap knows how far the finger went (src/liquidity/gestures.js)
      if (this.drawers.pointerMove(pointer)) return;
      if (this.exit && this.exit.pointerMove(this.toGame(pointer.x))) return;
      if (!this.dragSky) return;
      const zone = Math.round(this.toGameY(pointer.y) + GB.View.extra);
      GB.View.sky = zone;               // View.zone() keeps it between the shortest allowed and the tallest possible
      this.backdrop.fitSky();
    }

    onPointerUp(pointer) {
      if (this.drawers.pointerUp(pointer)) return;
      if (this.exit && this.exit.pointerUp()) return;
      if (this.cardBook && this.cardBook.isOpen) this.cardBook.swipeEnd(this.toGame(pointer.x));   // a sideways swipe turns the collection's page
      if (this.dragSky) {   // let go: keep this height, on this device
        this.dragSky = false;
        this.settings.skyZone = GB.View.zone();
        GB.View.sky = this.settings.skyZone;
        this.bridge.setSettings(this.settings);
        this.backdrop.fitSky();
        return;
      }
      if (this.state === STATE.MENU && !this.overlayOpen) this.menu.swipeEnd(this.toGame(pointer.x));
      if (this.state === STATE.END && this.showcase && this.showcase.active) this.showcase.pointerUp(pointer);
    }

    onPointerDown(pointer) {
      const { input } = GB.CONFIG;
      const now = this.time.now;

      if (!this.drawers.engaged && this.cardBook && this.cardBook.isOpen) this.cardBook.swipeStart(this.toGame(pointer.x));
      if (this.exit && this.state === STATE.PLAY && !this.exit.open && !this.drawers.engaged) this.exit.pointerDown(this.toGame(pointer.x), this.toGameY(pointer.y));   // a press on the exit grip is still an ordinary tap (a ball drops); only a slide leaves
      if (this.exit && this.exit.open) return;
      if (this.drawers.pointerDown(pointer) || this.overlayOpen) return;   // a drawer (or a finger on its pull tab) keeps the touch
      if (this.state === STATE.MENU) { this.menu.swipeStart(this.toGame(pointer.x), this.toGameY(pointer.y)); return; }

      if (this.state === STATE.END) {
        if (this.showcase && this.showcase.active) { this.showcase.pointerDown(pointer); return; }   // swipes and taps belong to the card showcase
        if (now - this.endedAt > input.endGuardMs) this.advanceEnd();
        return;
      }
      // The guard stops the Start tap from also dropping a ball.
      if (this.state !== STATE.PLAY || now - this.startedAt < input.startGuardMs) return;

      if (this.testCrate && this.testCrate.hit(this.toGame(pointer.x), this.toGameY(pointer.y))) return;   // the test crate takes the tap
      if (this.onSkyGrip(this.toGame(pointer.x), this.toGameY(pointer.y))) { this.dragSky = true; return; }   // the handle on the line, not a drop
      const gx = this.toGame(pointer.x), gy = Math.max(GB.CONFIG.layout.dropMargin - GB.View.extra, this.toGameY(pointer.y));   // the sky reaches up into the extra height of a tall screen; keep the ball on screen
      if (gy <= GB.View.line() && this.world.drop(gx, gy)) { this.hud.hideHint(); this.sfx.tap(); }
      else this.worldView.touchSheep(gx, gy);   // a tap on a sheep makes it bleat
    }

    // ---- frame loop ----------------------------------------------------

    update(_time, delta) {
      if (this.failed) return;
      if (GB.LiteMode) GB.LiteMode.tick(this, delta, this.time && typeof this.time.now === 'number' ? this.time.now : Date.now());
      if (this.cardChips) this.cardChips.pin();
      if (this.drawers) this.drawers.update(delta);
      if (this.backdrop) this.backdrop.showGrip(this.state === STATE.PLAY);
      if (this.exit) this.exit.setShown(this.state === STATE.PLAY);
      if (this.hud && this.state === STATE.PLAY) this.hud.fitHint();
      this.stepper.advance(delta / 1000, dt => {
        this.worldView.capture();
        if (this.state === STATE.PLAY) {
          if (this.exit && this.exit.open) return true;   // paused behind the "Leave this round?" box (the only pause)
          this.world.step(dt);
          if (this.originalDrop && this.world.status === 'playing') this.originalDrop.step(dt);
          if (this.world.status !== 'playing') { this.finishRound(); return false; }
        } else if (this.state !== STATE.OUTRO && !this.drawers.engaged) {   // the action stays paused during the zoom, and while a drawer is open
          this.world.stepScenery(dt);
        }
        return true;
      });

      if (this.state === STATE.END) this.tickEndTimers(this.time.now);

      this.worldView.sync(this.stepper.alpha());
      if (this.originalDrop) this.originalDrop.sync(this.stepper.alpha());
      if (this.state === STATE.PLAY) this.refreshHud();
    }

    /** Hands-off timing for the end screens: zoomed overlay -> results -> menu, with a visible countdown. */
    tickEndTimers(now) {
      if (this.autoSummaryAt !== null && now >= this.autoSummaryAt) { this.advanceEnd(); return; }
      if (this.showcase && this.showcase.active) { this.showcase.tick(now); return; }   // the card showcase has the screen (and its own countdown)
      if (this.autoMenuAt !== null) {
        const left = Math.ceil((this.autoMenuAt - now) / 1000);
        if (left <= 0) this.fadeToMenu();
        else this.banner.setCountdown(left);
      }
    }

    onWorldEvent(evt) {
      if (evt.type === 'card_collected') {
        evt.isNew = !!(GB.testNewOn && GB.testNewOn()) || !(this.bridge.getCards()[evt.data.card] > 0);   // a first copy: the view cheers for it (kept off evt.data, so the event the host gets is unchanged)
        this.bridge.addCard(evt.data.card);
      }   // kept straight away, even if the round is lost
      this.worldView.onEvent(evt);
      if (this.originalDrop) this.originalDrop.onEvent(evt);
      const original = evt.type === 'round_ended' && this.originalDrop ? this.originalDrop.report() : null;   // the engine hears whether its Original was caught
      this.bridge.emit(evt.type, evt.tick, original ? Object.assign({}, evt.data, { original }) : evt.data);
    }

    /** The cards caught this round for the end screens: the world's own, then an Original (never part of the simulation or its points). */
    caughtCards() { return this.world.cardsCollected.concat(this.originalDrop ? this.originalDrop.caughtIds() : []); }

    /** The points of the cards kept face down this round (suspense reveal). The live points left them out; the end screen adds them with the reveal. */
    heldCardPoints() {
      if (!GB.cardSuspense() || this.state === STATE.END) return 0;
      const byId = {}; GB.CONFIG.card.kinds.forEach(k => { byId[k.id] = k; });
      return this.world.cardsCollected.reduce((sum, id) => sum + (GB.cardHeld(byId[id]) ? byId[id].points : 0), 0);
    }

    /** `end` is 'won' or 'lost' for the final display after the round, otherwise nothing. */
    refreshHud(end = null) {
      const w = this.world;
      this.hud.update({ caught: w.caught, lost: w.lost, elapsed: w.elapsed, points: w.points() - this.heldCardPoints(), ballsToWin: w.ballsToWin, maxLost: w.maxLost, end });
    }
  }

  GB.GameScene = GameScene;
})(globalThis.GBlinko = globalThis.GBlinko || {});
