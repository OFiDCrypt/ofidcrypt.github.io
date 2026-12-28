#!/usr/bin/env bash
# The Shop tab's cart bar on a real Android emulator, from the branch's own debug APK (branch-only check, shop-cart-bar-shots.yml;
# left out at merge). Dark mode; opens the app on the Shop tab, films the screen while it adds an item (the bar slides up), opens
# the cart from the bar (the bar goes down behind the sheet), takes the item out, closes the sheet (no bar with an empty cart),
# then cuts the film into frames.   bash android-cart.sh <apk> <out folder>
set -u
APK="$1"; OUT="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"
adb shell cmd uimode night yes
adb install -r "$APK"
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard 2>/dev/null || true
for try in 1 2 3; do
  adb shell am start -W -n ca.giddys.shop/.MainActivity
  sleep 20
  adb shell dumpsys activity activities | grep -q "topResumedActivity.*ca.giddys.shop" && break
  echo "app not in front (try $try)"; adb logcat -d -s AndroidRuntime:E | tail -20
done
read -r W H < <(adb shell wm size | sed -n 's/.*: \([0-9]*\)x\([0-9]*\).*/\1 \2/p' | tail -1)
echo "screen $W x $H"
find_xy() {
  adb shell rm -f /sdcard/ui.xml; adb shell uiautomator dump /sdcard/ui.xml 2>&1 | tail -1 >&2
  adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1
  python3 -I "$HERE/find-node.py" "$OUT/ui.xml" "$1"
}
shot() { adb exec-out screencap -p > "$OUT/$1.png"; echo "shot $1"; }
shot a0-shop-empty
# scroll until an "Add to cart" button shows
A=""; for i in 1 2 3 4 5 6; do A="$(find_xy "Add to cart")"; [ -n "$A" ] && break; adb shell input touchscreen swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/3)) 500; sleep 2; done
echo "add button: ${A:-none}"
adb shell screenrecord --time-limit 40 --bit-rate 8000000 /sdcard/rec.mp4 &
REC=$!
sleep 2
[ -n "$A" ] && adb shell input tap $A && echo "tap Add to cart at $A"
sleep 3
shot a1-bar-on
B="$(find_xy "My cart")"; echo "bar button: ${B:-none}"
[ -n "$B" ] && adb shell input tap $B
sleep 3
shot a2-cart-open
L=""; L="$(adb shell rm -f /sdcard/ui.xml; adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1; python3 -I -c "
import re,sys,xml.etree.ElementTree as ET
for n in ET.parse(sys.argv[1]).getroot().iter('node'):
    d=(n.get('content-desc') or n.get('text') or '')
    if d.lower().startswith('one less'):
        m=list(map(int,re.findall(r'-?\d+',n.get('bounds'))));print((m[0]+m[2])//2,(m[1]+m[3])//2);break
" "$OUT/ui.xml")"
echo "one less: ${L:-none}"
[ -n "$L" ] && adb shell input tap $L
sleep 2
shot a3-cart-empty
adb shell input keyevent KEYCODE_BACK
sleep 3
shot a4-closed-empty
# add again, so the last frames show the bar sliding up once more
A="$(find_xy "Add to cart")"; [ -n "$A" ] && adb shell input tap $A
sleep 3
shot a5-bar-again
wait $REC
PID="$(adb shell pidof ca.giddys.shop | tr -d '\r')"
if [ -n "$PID" ]; then
  adb forward tcp:9333 "localabstract:webview_devtools_remote_$PID" && node "$HERE/cdp-cart.js" 9333 | tee "$OUT/cdp.txt"
fi
adb pull /sdcard/rec.mp4 "$OUT/rec.mp4" >/dev/null 2>&1 || true
if [ -s "$OUT/rec.mp4" ]; then
  mkdir -p "$OUT/frames"
  ffmpeg -loglevel error -i "$OUT/rec.mp4" -vf "fps=12,scale=360:-1" "$OUT/frames/f%03d.png"
  ffmpeg -loglevel error -i "$OUT/rec.mp4" -vf "fps=4,scale=200:-1,tile=8x5" -frames:v 1 "$OUT/a6-sheet.png"
fi
ls -la "$OUT" | head -30
