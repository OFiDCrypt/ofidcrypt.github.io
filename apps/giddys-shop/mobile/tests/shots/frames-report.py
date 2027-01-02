# Frame-by-frame look at a film of the opening: mean brightness of each frame, the change from the frame before, possible
# flashes, and a contact sheet of the frames up to the point where the screen settles on the shop. Branch-only check.
#   python3 -I frames-report.py <frames folder> <label> <out png>
import os
import sys
from PIL import Image, ImageStat, ImageChops

d, label, out = sys.argv[1:4]
fs = sorted(f for f in os.listdir(d) if f.endswith('.png'))
ims = [Image.open(os.path.join(d, f)).convert('RGB') for f in fs]
small = [im.convert('L').resize((60, 130)) for im in ims]
lum = [round(ImageStat.Stat(s).mean[0], 1) for s in small]
diff = [0] + [round(ImageStat.Stat(ImageChops.difference(small[i], small[i - 1])).mean[0], 1) for i in range(1, len(small))]
print(label, 'frames', len(fs))
print(label, 'brightness', lum)
print(label, 'change from the frame before', diff)
# a flash: brightness turns back by a lot from one frame to the next
flashes = [i for i in range(2, len(lum) - 1)
           if (lum[i] - lum[i - 1]) * (lum[i + 1] - lum[i]) < 0 and min(abs(lum[i] - lum[i - 1]), abs(lum[i + 1] - lum[i])) > 12]
print(label, 'possible flashes at frames', flashes)
last = small[-1]
settled = next(i for i in range(len(small))
               if all(ImageStat.Stat(ImageChops.difference(small[j], last)).mean[0] < 3 for j in range(i, len(small))))
start = max(0, settled - 24)
pick = ims[start:settled + 3]
w, h = 137, 305
sheet = Image.new('RGB', (w * min(9, max(1, len(pick))), h * ((len(pick) + 8) // 9 or 1)), (0, 0, 0))
for k, im in enumerate(pick):
    sheet.paste(im.resize((w, h)), ((k % 9) * w, (k // 9) * h))
sheet.save(out)
print(label, 'steady shop from frame', settled, '; sheet frames', start, '-', settled + 2)
