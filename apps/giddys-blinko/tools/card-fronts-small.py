# Slim-down step 3 (Dec 23): a half-size copy (375 x 525) of every card front, from the same 750 x 1050 master PNG, for the card book, the
# round's reveal and the results. Lossless WebP, in assets/cards/small/ with the same file names. Exactly half, with one filter (Lanczos on
# premultiplied colour), so every card's frame lands on the same pixels. Then it checks that: the card's outline, the same in all eight
# masters, is the same in all eight small copies. Run from apps/giddys-blinko. Needs Pillow and numpy.
import os, sys
from PIL import Image
import numpy as np
FRONTS = ['bahbreh', 'armoured', 'laine', 'heroes/giddy', 'heroes/buster', 'heroes/rex', 'heroes/grampa', 'heroes/tokin']
masters, smalls = [], []
for name in FRONTS:
    src = f'assets/cards/{name}.png'
    im = Image.open(src).convert('RGBA')
    assert im.size == (750, 1050), (src, im.size)
    small = im.convert('RGBa').resize((375, 525), Image.LANCZOS).convert('RGBA')
    out = f'assets/cards/small/{name}.webp'
    os.makedirs(os.path.dirname(out), exist_ok=True)
    small.save(out, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    back = np.array(Image.open(out).convert('RGBA'))
    assert (back == np.array(small)).all(), out + ' did not save losslessly'
    masters.append(np.array(im)); smalls.append(back)
    print(f'{out}  {os.path.getsize(out):>8} bytes  (full {os.path.getsize(src.replace(".png", ".webp")):>8})')
M = np.stack(masters); S = np.stack(smalls)
# The card's outline (its alpha: rounded corners, edge) is the same in all eight masters, so it must be the same in all eight small copies.
outline_master = bool((M[..., 3] == M[0, ..., 3]).all()); outline_small = bool((S[..., 3] == S[0, ..., 3]).all())
print(f'outline the same in all eight: masters {outline_master}, small copies {outline_small}')
sys.exit(0 if outline_small or not outline_master else 1)
