/**
 * The top of the home screen: who is playing on the left (their picture, and their name beside it wherever it fits before the logo); down the right edge, top to bottom, help (?), settings (gear), the theme store (easel), the
 * leaderboard (trophy) and the world builder (crane, Dec 29: lit when the admin panel's builder switch is on for this player, grey when off; in the store apps it opens the website's builder).
 * Kept small so the character stays the focus.
 */
(function (GB) {
  'use strict';

  const NAME_ROOM = 48;   // the least room (game units) the name needs beside the picture; with less (the logo comes up into the picture's row) it is left out

  class MenuTopBar {
    /** profile = { id, name, avatarUrl } or null for a guest. avoid = the logo, which the name must not run into. */
    constructor(scene, { profile, onProfile, onLeaderboard, onSettings, onHelp, onThemes, onBuilder, avoid }) {
      this.scene = scene;
      this.avoid = avoid || null;
      const { width } = GB.CONFIG,
        y = 26;
      const pic = GB.CONFIG.player.avatar; // the OFiDCrypt picture (falls back to the plain guest figure if it did not load)
      this.portrait = scene.add
        .image(26, y, scene.textures.exists(pic) ? pic : 'ui/avatar-guest')
        .setDisplaySize(32, 32)
        .setInteractive({ useHandCursor: true });
      this.ring = scene.add.image(26, y, 'ui/ring').setDisplaySize(36, 36).setTint(0xf5c542);
      const openProfile = () => {
        if (scene.sfx && scene.sfx.click) scene.sfx.click();
        if (onProfile) onProfile();
      }; // the same tap sound as every other button
      this.portrait.on('pointerdown', openProfile);
      // Beside the picture, as before build 57, in the same type; a tap on it opens the Account drawer like the picture. paintName() shows it only where it fits.
      this.name = GB.ui
        .text(scene, 48, y, '', { fontSize: '14px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 3 })
        .setOrigin(0, 0.5)
        .setVisible(false)
        .setInteractive({ useHandCursor: true });
      this.name.on('pointerdown', openProfile);
      // The four round buttons stand in a column down the right edge, top to bottom: help, settings, theme store, leaderboard.
      const x = width - 22,
        step = 48;
      this.help = new GB.IconButton(scene, { x, y, icon: 'ui/icon-help', onClick: onHelp }); // ? : how to play
      this.settings = new GB.IconButton(scene, { x, y: y + step, icon: 'ui/icon-gear', onClick: onSettings });
      this.themes = new GB.IconButton(scene, { x, y: y + step * 2, icon: 'ui/icon-easel', onClick: onThemes }); // easel: the theme store
      this.leaderboard = new GB.IconButton(scene, { x, y: y + step * 3, icon: 'ui/icon-trophy', onClick: onLeaderboard });
      // The world builder, the same size and step as the four above (gameScene.builderLink says where it opens); setBuilder() lights it.
      this.builder = onBuilder
        ? new GB.IconButton(scene, { x, y: y + step * 4, icon: 'ui/icon-crane', onClick: onBuilder, onRelease: true })
        : null; // opens on release: iPhone allows a new tab only from a finished tap
      this.setBuilder(false);
      this.setProfile(profile);
    }

    /**
     * The pop on the four round buttons (?, easel, trophy, gear), played when Blinko Legacy is switched on: a flash fills each button and a ring of gold and
     * white sparks flies outward, stopping inside the button's own edge and fading out there. `into` is the container the buttons live in (so the sparks
     * move with them); `scene` supplies tweens and the Motion setting. Nothing plays with Motion effects off.
     */
    pop(scene, into) {
      if (!GB.Motion.enabled(scene.settings)) return;
      const R = 18,
        REACH = 14,
        N = 10,
        ms = 460,
        colours = [0xffd34d, 0xffffff];
      [this.help, this.settings, this.themes, this.leaderboard, this.builderOn ? this.builder : null].filter(Boolean).forEach(btn => {
        const x = btn.bg.x,
          y = btn.bg.y;
        const flash = scene.add.circle(x, y, R - 1, 0xffffff, 0.5);
        if (into) into.add(flash);
        scene.tweens.add({ targets: flash, alpha: 0, duration: 280, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
        for (let i = 0; i < N; i++) {
          const a = (i / N) * Math.PI * 2 + (i % 2 ? 0.15 : 0),
            reach = i % 2 ? REACH * 0.7 : REACH;
          const dot = scene.add.circle(x, y, i % 2 ? 1.8 : 2.6, colours[i % 3 === 0 ? 0 : 1]);
          if (into) into.add(dot);
          scene.tweens.add({
            targets: dot,
            x: x + Math.cos(a) * reach,
            y: y + Math.sin(a) * reach,
            scale: 0.4,
            duration: ms,
            ease: 'Cubic.easeOut',
            onComplete: () => dot.destroy(),
          });
          scene.tweens.add({ targets: dot, alpha: 0, delay: ms * 0.45, duration: ms * 0.55 });
        }
      });
    }

    /** The world builder's switch for this player: on = lit like the others, off = greyed out (still tappable: it says who it is for). */
    setBuilder(on) {
      this.builderOn = !!on;
      if (!this.builder) return;
      this.builder.parts.forEach(o => {
        o.setAlpha(on ? 1 : 0.42);
        if (o.setTint) {
          if (on) o.clearTint();
          else o.setTint(0x9a94ab);
        }
      });
    }

    /** Who is playing changed. */
    setProfile(profile) {
      this.profile = profile || null;
      this.paintName();
    }

    /**
     * The name beside the picture, decided by the room there is, on any screen and however the game is opened (browser, installed web app, phone app):
     * it may run to the help button, or only to the logo's left edge where the logo comes up into the picture's row. It shrinks, then is cut, to fit,
     * and is left out where even that leaves less than NAME_ROOM (the Account drawer always has it). Called again whenever the home screen is laid out.
     */
    paintName() {
      const scene = this.scene,
        p = this.profile,
        logo = this.avoid,
        n = this.name,
        y = this.portrait.y,
        f = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d),
        w = o => f(o.displayWidth, 0),
        h = o => f(o.displayHeight, 0);
      const name = p && p.name ? String(p.name) : p && p.id ? GB.CONFIG.player.name : 'Guest'; // the same words as the Account drawer
      n.setText(name).setScale(1).setY(y);
      let edge = this.help.bg.x - w(this.help.bg) / 2;
      if (logo && logo.scene) {
        const top = logo.y - h(logo) * f(logo.originY, 0.5),
          half = h(n) / 2 + 2;
        if (top < y + half && top + h(logo) > y - half) edge = Math.min(edge, logo.x - w(logo) * f(logo.originX, 0.5));
      }
      const room = edge - n.x - 8,
        show = !!name && room >= NAME_ROOM;
      n.setVisible(show);
      if (show) GB.ui.fit(scene, n, room);
    }

    /** The top row only: the picture, ring and name, and the help button beside the first of the right-hand column (what the logo is centred under). */
    get rowParts() {
      return [this.portrait, this.ring, this.name, ...this.help.parts];
    }

    get parts() {
      return [
        this.portrait,
        this.ring,
        this.name,
        ...this.help.parts,
        ...this.settings.parts,
        ...this.themes.parts,
        ...this.leaderboard.parts,
        ...(this.builder ? this.builder.parts : []),
      ];
    }
  }

  GB.MenuTopBar = MenuTopBar;
})(globalThis.GBlinko = globalThis.GBlinko || {});
