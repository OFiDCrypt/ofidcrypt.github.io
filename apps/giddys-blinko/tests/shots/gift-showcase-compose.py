# Pictures only (never merged): before | after side by side for each phone and moment, labelled. python3 compose.py <shots dir>
import sys, os
from PIL import Image, ImageDraw, ImageFont
d = sys.argv[1]
font = ImageFont.load_default(size=28) if hasattr(ImageFont, 'load_default') else None
def pair(name, out, h=900):
    ims = []
    for side in ('before', 'after'):
        p = os.path.join(d, side, name)
        im = Image.open(p).convert('RGB') if os.path.exists(p) else Image.new('RGB', (400, 900), (60, 0, 0))
        im = im.resize((round(im.width * h / im.height), h))
        ims.append((side, im))
    W = sum(im.width for _, im in ims) + 30
    c = Image.new('RGB', (W, h + 50), (245, 245, 245)); g = ImageDraw.Draw(c); x = 0
    for side, im in ims:
        c.paste(im, (x, 50)); g.text((x + 10, 10), side.upper(), fill=(20, 20, 20), font=font); x += im.width + 30
    c.save(os.path.join(d, out))
names = sorted(set(os.listdir(os.path.join(d, 'after'))) | set(os.listdir(os.path.join(d, 'before'))))
for n in names:
    if n.endswith('.png') and '-live-' not in n: pair(n, 'pair-' + n)
# the live run as a strip per side
for side in ('before', 'after'):
    frames = sorted(f for f in os.listdir(os.path.join(d, side)) if '-live-' in f)
    if not frames: continue
    ims = [Image.open(os.path.join(d, side, f)).convert('RGB') for f in frames]
    ims = [im.resize((round(im.width * 520 / im.height), 520)) for im in ims]
    cols = 6; rows = (len(ims) + cols - 1) // cols; w = ims[0].width
    c = Image.new('RGB', (cols * (w + 8), rows * 528), (245, 245, 245))
    for i, im in enumerate(ims): c.paste(im, ((i % cols) * (w + 8), (i // cols) * 528))
    c.save(os.path.join(d, f'live-strip-{side}.png'))
