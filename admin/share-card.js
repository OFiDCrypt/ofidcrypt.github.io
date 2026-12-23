// The share card for a new blog post: the picture people see when the post's link is shared (X, Facebook,
// LinkedIn, WhatsApp, iMessage and the rest). 1200 x 630 JPEG, made in the browser from the 16:9 cover the
// editor just cropped: the cover fills the card and the OFiDCrypt Blog name sits on a dark pill at the bottom left.
// The older posts' cards (blog/media/share/) were made once in the same layout, or with the title beside the
// picture when the picture isn't wide. Colours and type come from the brand pack (brands/ofidcrypt/brand.css).

export const SHARE_W = 1200;
export const SHARE_H = 630;
const LOGO = '/brands/ofidcrypt/media/ofidcrypt-logo.webp';

const cssVar = (name, fallback) => {
  try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch { return fallback; }
};
async function loadLogo() {
  const img = new Image();
  img.src = LOGO;
  try { await img.decode(); return img; } catch { return null; }
}

// source: an ImageBitmap (or any drawable); r: the part of it chosen in the cropper ({ x, y, sw, sh }, about 16:9).
// Gives a JPEG Blob, or null when the browser can't make one.
export async function shareCard(source, r) {
  const c = document.createElement('canvas');
  c.width = SHARE_W; c.height = SHARE_H;
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.fillStyle = cssVar('--bg', '#0b0616');
  x.fillRect(0, 0, SHARE_W, SHARE_H);
  // Same middle as the cover, trimmed top and bottom from 16:9 to the card's 1.91:1.
  const want = SHARE_W / SHARE_H;
  let { x: sx, y: sy, sw, sh } = r;
  if (sw / sh < want) { const h2 = sw / want; sy += (sh - h2) / 2; sh = h2; } else { const w2 = sh * want; sx += (sw - w2) / 2; sw = w2; }
  x.drawImage(source, sx, sy, sw, sh, 0, 0, SHARE_W, SHARE_H);

  // The brand pill
  const font = cssVar('--font', 'system-ui, sans-serif');
  x.font = `700 30px ${font}`;
  const nameW = x.measureText('OFiDCrypt ').width;
  x.font = `600 30px ${font}`;
  const blogW = x.measureText('Blog').width;
  const left = 28, top = SHARE_H - 100, logo = 48, pad = 18;
  const pillW = pad + logo + 16 + nameW + blogW + 26;
  x.beginPath();
  x.roundRect ? x.roundRect(left, top, pillW, 72, 36) : x.rect(left, top, pillW, 72);
  x.fillStyle = 'rgba(11, 6, 22, 0.84)';
  x.fill();
  x.lineWidth = 2;
  x.strokeStyle = cssVar('--line', 'rgba(190, 160, 255, 0.16)');
  x.stroke();
  const img = await loadLogo();
  const lx = left + pad, ly = top + 12;
  if (img) {
    x.save();
    x.beginPath(); x.arc(lx + logo / 2, ly + logo / 2, logo / 2, 0, Math.PI * 2); x.clip();
    x.drawImage(img, lx, ly, logo, logo);
    x.restore();
  }
  const tx = lx + logo + 16, ty = top + 36;
  x.textBaseline = 'middle';
  x.font = `700 30px ${font}`;
  x.fillStyle = cssVar('--ink', '#f3eeff');
  x.fillText('OFiDCrypt', tx, ty);
  x.font = `600 30px ${font}`;
  x.fillStyle = cssVar('--brand-strong', '#a78bfa');
  x.fillText('Blog', tx + nameW, ty);

  return new Promise((resolve) => c.toBlob((b) => resolve(b && b.type === 'image/jpeg' ? b : null), 'image/jpeg', 0.86));
}
