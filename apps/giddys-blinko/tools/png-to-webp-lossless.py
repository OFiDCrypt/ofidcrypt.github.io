# Slim-down step 2 (Dec 23): every game PNG named in src/ becomes a lossless WebP beside it, kept only if every pixel decodes the same and the file is smaller.
# Icons and share pictures stay PNG. The PNGs stay in the repo (other pages may link them). Needs Pillow and numpy. Prints one line per file.
import re, os, sys, glob
from PIL import Image
import numpy as np
root='.'  # run from apps/giddys-blinko
src=[f for f in glob.glob('src/**/*.js', recursive=True)]
paths=set()
for f in src:
    for m in re.finditer(r"'(assets/[^']+\.png)'", open(f).read()):
        p=m.group(1)
        if p.startswith('assets/icons/') or p.startswith('assets/share/'): continue
        if os.path.exists(p): paths.add(p)
res=[]
for p in sorted(paths):
    out=p[:-4]+'.webp'
    im=Image.open(p); im.load()
    a=np.array(im.convert('RGBA'))
    im.convert('RGBA' if ('A' in im.getbands() or im.info.get('transparency') is not None) else 'RGB').save(out,'WEBP',lossless=True,quality=100,method=6,exact=True)
    b=np.array(Image.open(out).convert('RGBA'))
    same=a.shape==b.shape and (a==b).all()
    ps,ws=os.path.getsize(p),os.path.getsize(out)
    keep = same and ws < ps
    if not keep: os.remove(out)
    res.append((p,ps,ws,same,keep))
    print(f"{'OK ' if keep else 'SKIP'} {'same' if same else 'DIFF'} {ps:>9} -> {ws:>9} {p}")
tot_p=sum(r[1] for r in res if r[4]); tot_w=sum(r[2] for r in res if r[4])
print('converted', sum(r[4] for r in res), 'of', len(res), 'bytes', tot_p, '->', tot_w)
open('/tmp/webp_ok.txt','w').write('\n'.join(r[0] for r in res if r[4]))
