/** Score line, points and the "tap the sky" hint. */
(function (GB) {
  'use strict';

  class Hud {
    constructor(scene, theme) {
      const { width } = GB.CONFIG;
      this.ballName = theme.ballName || 'ball';
      this.text = GB.ui.text(scene, 12, 10, '', { fontFamily: 'sans-serif', fontSize: '17px', color: theme.colors.hudText, fontStyle: 'bold', stroke: '#00000066', strokeThickness: 3 }).setDepth(6);
      this.hint = GB.ui.text(scene, width / 2, 90, `Tap the sky to drop a ${this.ballName}`, { fontFamily: 'sans-serif', fontSize: '18px', color: theme.colors.hintText }).setOrigin(0.5).setDepth(6);
    }

    /** Recolour for another character. */
    setTheme(theme) {
      this.ballName = theme.ballName || 'ball';
      this.last = null;
      this.hint.setText(`Tap the sky to drop a ${this.ballName}`);
      this.text.setColor(theme.colors.hudText);
      this.hint.setColor(theme.colors.hintText);
    }

    update({ caught, lost, elapsed, points }) {
      const { ballsToWin, maxLost } = GB.CONFIG.rules;
      const label = this.ballName.charAt(0).toUpperCase() + this.ballName.slice(1) + 's';
      const line = `${label} ${caught}/${ballsToWin} · Lost ${lost}/${maxLost} · ${elapsed.toFixed(1)}s\nPoints: ${points}`;
      if (line !== this.last) { this.text.setText(line); this.last = line; }
    }

    /** Show or hide the whole HUD (hidden on the home screen so last round's numbers don't linger). */
    setVisible(on) { this.text.setVisible(on); if (!on) this.hint.setVisible(false); }

    showHint() { this.hint.setVisible(true); }
    hideHint() { this.hint.setVisible(false); }
  }

  GB.Hud = Hud;
})(globalThis.GB = globalThis.GB || {});
