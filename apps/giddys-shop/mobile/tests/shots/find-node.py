# Prints "x y", the centre of the smallest on-screen node in a uiautomator dump whose text or content-desc is the given words
# (case ignored); nothing if none.
import re, sys, xml.etree.ElementTree as ET
path, want = sys.argv[1], sys.argv[2].strip().lower()
try:
    nodes = ET.parse(path).getroot().iter('node')
except Exception:
    sys.exit(0)
best = None
for n in nodes:
    if want in ((n.get('text') or '').strip().lower(), (n.get('content-desc') or '').strip().lower()):
        m = re.findall(r'-?\d+', n.get('bounds') or '')
        if len(m) == 4:
            x1, y1, x2, y2 = map(int, m)
            area = (x2 - x1) * (y2 - y1)
            if area > 0 and (best is None or area < best[0]):
                best = (area, (x1 + x2) // 2, (y1 + y2) // 2)
if best:
    print(best[1], best[2])
