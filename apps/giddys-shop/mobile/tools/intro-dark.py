# Dark version of the shop's opening video: keeps the coloured bag, ball and cubes, turns the white room dark.
#   python3 -I darken.py <frames in> <frames out>
import sys, os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
for i, n in enumerate(sorted(os.listdir(src)), 1):
    im = Image.open(os.path.join(src, n)).convert('RGB')
    rgb = np.asarray(im).astype(np.float32) / 255
    mx, mn = rgb.max(2), rgb.min(2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    colored = (sat > 0.06) & (mx > 0.12)
    m = Image.fromarray((colored * 255).astype(np.uint8))
    m = m.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.MinFilter(15))      # close small gaps between cubes
    # fill holes (the white G inside the bag): flood the outside from the borders, whatever isn't reached is inside
    w, h = m.size
    fl = Image.new('L', (w + 2, h + 2), 0); fl.paste(m, (1, 1))
    ImageDraw.floodfill(fl, (0, 0), 128)
    fl = np.asarray(fl)[1:-1, 1:-1]
    obj = (fl != 128)
    whole = np.asarray(Image.fromarray((obj * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32) / 255
    # Once the bag has broken into cubes, the gaps between cubes are room: colour pixel by pixel instead (the G's white cubes go dark).
    pix = smooth(0.035, 0.11, sat) * smooth(0.05, 0.12, mx)
    a = float(np.clip((i - 9) / 5, 0, 1))     # frames 1-9 the whole bag, 10-14 a blend, then pixel by pixel
    mask = (1 - a) * whole + a * pix
    L = 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]
    dark = 0.2 * L ** 1.6 + 0.55 * smooth(0.92, 1.0, L) * L                      # walls dark grey, ceiling lights still bright
    tint = np.array([0.93, 0.9, 1.06], np.float32)                                  # a touch of the app's purple-black
    room = np.clip(dark[..., None] * tint, 0, 1)
    res = mask[..., None] * rgb + (1 - mask[..., None]) * room
    Image.fromarray((res * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, n))
print('done')
