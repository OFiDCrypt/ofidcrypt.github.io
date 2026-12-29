# Gives the Originals' card fronts (Golden Giddy, and any Original added later) the same rounded outline as every other Blinko card.
#
# Why (Madden, Dec 29: "Golden giddy ... is the only one that doesn't have rounded corners"): every game card front is a 750 x 1050 picture whose
# four corners are see-through, so the card itself is round-cornered wherever the game draws it. Golden Giddy's picture was made on Dec 25 by
# recolouring the hero frame, and that step lost the see-through corners (its corners are solid gold), and its half-size copy in assets/cards/small/
# had no see-through part at all. The card book draws the half-size copy, so that is where the square corners showed most; the card viewer and the
# end-of-round showcase draw the full one. (The gift reveal draws the card in HTML with its own rounded clip, so it already looked right there.)
#
# What it does, for each front in ORIGINALS:
#   1. The full front keeps every pixel's colour; its alpha becomes the lower of its own alpha and the shared outline's (the hero Giddy master's alpha,
#      assets/cards/heroes/giddy.png, which every game card shares).
#   Both sizes are saved the way Golden Giddy's pictures already were: lossy colour (quality QUALITY) with exact, lossless alpha, so the file sizes
#   stay about the same (lossless would be about 4x bigger, and the half-size copy loads at every game start).
#   2. Its half-size copy is made again from that, with the exact filter tools/card-fronts-small.py uses (Lanczos on premultiplied colour), so the
#      small outline lands on the same pixels as every other card's small copy.
#   3. Checks: the corners of both sizes match the shared outline (full and small) after saving.
# The printed panel under the peelable strip (golden-giddy-under.webp) is not changed: it only ever shows through the strip, never at a corner.
# Safe to run again (the result is the same). Run from apps/giddys-blinko. Needs Pillow and numpy.
import os, sys
from PIL import Image
import numpy as np

ORIGINALS = ['originals/golden-giddy']          # card fronts under assets/cards/, without .webp (config.js sharedImages)
OUTLINE_MASTER = 'assets/cards/heroes/giddy.png'  # the shared card outline (its alpha)
OUTLINE_SMALL = 'assets/cards/small/heroes/giddy.webp'
QUALITY = {'full': 90, 'small': 95}               # WebP colour quality per size (alpha is always exact)
CORNER = 24                                       # corner boxes checked, full-size px (the outline's curve is about 20 px)

def save(im, out, quality):
    im.save(out, 'WEBP', quality=quality, method=6, alpha_quality=100, exact=True)
    back = np.array(Image.open(out).convert('RGBA'))
    assert (back[..., 3] == np.array(im)[..., 3]).all(), out + ' did not keep its alpha exactly'
    return back

def corners(a, c):
    return np.concatenate([a[:c, :c], a[:c, -c:], a[-c:, :c], a[-c:, -c:]]).ravel()

outline = np.array(Image.open(OUTLINE_MASTER).convert('RGBA'))[..., 3]
outline_small = np.array(Image.open(OUTLINE_SMALL).convert('RGBA'))[..., 3]
ok = True
for name in ORIGINALS:
    full_path, small_path = f'assets/cards/{name}.webp', f'assets/cards/small/{name}.webp'
    im = np.array(Image.open(full_path).convert('RGBA'))   # (run again, this re-saves the full front once more: harmless at quality 90, but it is a second pass)
    assert im.shape[:2] == outline.shape, (full_path, im.shape)
    im[..., 3] = np.minimum(im[..., 3], outline)  # see-through wherever the shared outline is; the picture's own see-through bits stay
    full = Image.fromarray(im, 'RGBA')
    full_back = save(full, full_path, QUALITY['full'])
    small = full.convert('RGBa').resize((375, 525), Image.LANCZOS).convert('RGBA')   # same filter as tools/card-fronts-small.py
    os.makedirs(os.path.dirname(small_path), exist_ok=True)
    small_back = save(small, small_path, QUALITY['small'])
    full_ok = (corners(full_back[..., 3], CORNER) == corners(outline, CORNER)).all()
    small_ok = (corners(small_back[..., 3], CORNER // 2) == corners(outline_small, CORNER // 2)).all()
    ok = ok and full_ok and small_ok
    print(f'{full_path} {os.path.getsize(full_path):>8} bytes, corners match the outline: {full_ok}')
    print(f'{small_path} {os.path.getsize(small_path):>8} bytes, corners match the outline: {small_ok}')
sys.exit(0 if ok else 1)
