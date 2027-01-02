/* ================================================================
   liquidity/seller/photos.js
   A product photo in the two sizes Commerce keeps (commerce/media.js), made in the browser so a phone never uploads a
   20 MB original:
     large  up to 1600 px on its long side, JPEG at high quality (kept sharp for the product page), at most 1.5 MB
     small  480 px, WebP (JPEG where the browser can't make WebP), for lists and cards
   Only the picture is redrawn into the new files: the camera's location and other details in the original never leave
   the phone. A see-through PNG gets a white backing first, since JPEG has no see-through.

     makeSizes(file) -> { large: { type, data }, small: { type, data }, width, height }   data is base64
   ================================================================ */

const LARGE = { edge: 1600, type: 'image/jpeg', qualities: [0.9, 0.82, 0.74], maxBytes: 1.5 * 1024 * 1024 };
const SMALL = { edge: 480, types: ['image/webp', 'image/jpeg'], quality: 0.82, maxBytes: 200 * 1024 };

function open(file) {
  return new Promise((ok, no) => {
    if (!/^image\//.test(file.type)) return no({ message: `${file.name} is not a picture.` });
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); no({ message: 'One picture could not be opened. Try a JPEG or PNG.' }); };
    img.src = url;
  });
}

/** The picture redrawn with its long side at most `edge`, on white */
function draw(img, edge) {
  const k = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** base64 of the canvas as `type`, or null when the browser made another type instead (no WebP maker) */
function encode(canvas, type, quality) {
  const url = canvas.toDataURL(type, quality);
  return url.startsWith(`data:${type};`) ? url.split(',')[1] : null;
}
const bytesOf = (b64) => Math.floor((b64.length * 3) / 4);

export async function makeSizes(file) {
  const img = await open(file);
  const big = draw(img, LARGE.edge);
  let large = null;
  for (const q of LARGE.qualities) {
    large = encode(big, LARGE.type, q);
    if (large && bytesOf(large) <= LARGE.maxBytes) break;
  }
  const small = draw(img, SMALL.edge);
  let smallType = null, smallData = null;
  for (const type of SMALL.types) {
    smallData = encode(small, type, SMALL.quality);
    if (smallData) { smallType = type; break; }
  }
  if (!large || !smallData || bytesOf(large) > LARGE.maxBytes || bytesOf(smallData) > SMALL.maxBytes)
    throw { message: 'That picture could not be made small enough. Try another.' };
  return { large: { type: LARGE.type, data: large }, small: { type: smallType, data: smallData }, width: big.width, height: big.height };
}

/* ================================================================
   End of liquidity/seller/photos.js
   ================================================================ */
