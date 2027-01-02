/**
 * The "Share my rank" picture: 1200 x 630 (the size link previews use), in the colours in use, laid out like Trip Sheet's (app-source/points.js,
 * art()): the profile's level ribbon on the left; GIDDY'S POINTS, the rank (or the level when there is no rank), the board and period, the
 * leaderboard name and points on the right, and the site in the corner. It draws only what the engine's share card gives
 * ({ name, rank, level, points, board, period }), nothing about rounds or the phone.
 *
 *   GB.ShareArt.png(it, tokens) -> Promise<Blob>   it: { name, rank|null, level, points, board, period: 'week'|'all', site }
 *   tokens: the menu colours (the host's tokens(): GB.Tokens with look), or none for Blinko's own gold on purple.
 * Needs a canvas (a browser); elsewhere the promise rejects and the host shares the line on its own.
 */
(function (GB) {
  'use strict';

  const W = 1200, H = 630, X = 590;
  const RIBBON_TAILS = 'M15.6 15.6 17 22.6l-5-2.8-5 2.8 1.4-7';   // Trip Sheet's ribbon (24-unit box): the tails, then a circle at 12,9 r 7.6
  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

  /** The picture's colours from the menu tokens; Blinko Legacy uses its gold for the accent, as the dialogs do (GB.Tokens.dialog). */
  function colours(t) {
    t = t || (GB.Tokens && GB.Tokens.legacy ? Object.assign(GB.Tokens.legacy(), { look: 'legacy' }) : null);
    if (!t) return { bg: '#120a24', card: '#1a0f33', line: '#f5c542', tan: '#3a1f6e', acc: '#f5c542', ink: '#ffffff', mut: '#d8d0ee' };
    const legacy = t.look === 'legacy' || t.legacy === true;
    return { bg: t.bg, card: t.card, line: t.line, tan: t.tan, acc: legacy ? t.gz : t.acc, ink: t.ink, mut: t.mut };
  }

  const num = n => Number(n || 0).toLocaleString('en-US');

  /** Draw onto a 2D context (also used by the tests with a stand-in context). */
  function draw(ctx, it, tokens) {
    const C = colours(tokens), rank = typeof it.rank === 'number' && it.rank > 0 ? it.rank : null;
    const big = rank ? '#' + rank : 'Level ' + it.level;
    const round = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };
    const text = (s, x, y, size, weight, colour, align) => { ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = colour; ctx.textAlign = align || 'left'; ctx.fillText(String(s), x, y); };

    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    round(36, 36, W - 72, H - 72, 40); ctx.fillStyle = C.card; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = C.line; ctx.stroke();
    ctx.beginPath(); ctx.arc(320, 300, 205, 0, Math.PI * 2); ctx.fillStyle = C.tan; ctx.fill();

    // the level ribbon: Trip Sheet's 24-unit drawing, 15 times bigger, at 140, 110
    ctx.save(); ctx.translate(140, 110); ctx.scale(15, 15);
    ctx.strokeStyle = C.acc; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (typeof Path2D === 'function') ctx.stroke(new Path2D(RIBBON_TAILS));
    ctx.beginPath(); ctx.arc(12, 9, 7.6, 0, Math.PI * 2); ctx.stroke();
    text(it.level, 12, String(it.level).length > 2 ? 11.3 : 11.9, String(it.level).length > 2 ? 6.6 : 8.6, 800, C.acc, 'center');   // the number only (Madden, Jan 2)
    ctx.restore();

    text('GIDDY\u2019S POINTS', X, 130, 28, 800, C.mut);
    text(big, X - 6, rank ? 296 : 270, rank ? 170 : big.length > 8 ? 96 : 116, 800, C.acc);
    text(rank ? `${it.board} board` : 'In Giddy\u2019s apps', X, 356, 36, 700, C.ink);
    if (rank) text(it.period === 'week' ? 'This week' : 'All time', X, 400, 30, 600, C.mut);
    text(it.name, X, 478, 46, 800, C.ink);
    text(`${num(it.points)} points`, X, 526, 32, 600, C.mut);
    if (it.site) text(it.site, W - 80, H - 62, 24, 700, C.mut, 'right');
  }

  function png(it, tokens) {
    const doc = globalThis.document;
    if (!doc || !doc.createElement) return Promise.reject(new Error('no canvas'));
    const canvas = doc.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx || !canvas.toBlob) return Promise.reject(new Error('no canvas'));
    draw(ctx, it, tokens);
    return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('no picture'))), 'image/png'));
  }

  GB.ShareArt = { png, draw, colours, W, H };
})(globalThis.GBlinko = globalThis.GBlinko || {});
