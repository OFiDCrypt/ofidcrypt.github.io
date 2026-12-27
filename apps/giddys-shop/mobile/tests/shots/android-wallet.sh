#!/usr/bin/env bash
# The Wallet tab on a real Android emulator, from the branch's own debug APK (branch-only check, shop-wallet-shots.yml; left out at merge).
# Dark mode; opens the app, goes to the Wallet tab, films the screen while it swipes the money boxes and switches currency
# (NGN, then back to CAD), then cuts the film into frames.   bash android-wallet.sh <apk> <out folder>
set -u
APK="$1"; OUT="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"
adb shell cmd uimode night yes
adb install -r "$APK"
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard 2>/dev/null || true
for try in 1 2 3; do   # open the app, and again if it isn't in front yet (the emulator can be slow on a cold start)
  adb shell am start -W -n ca.giddys.shop/.MainActivity
  sleep 20
  adb shell dumpsys activity activities | grep -q "topResumedActivity.*ca.giddys.shop" && break
  echo "app not in front (try $try)"; adb logcat -d -s AndroidRuntime:E | tail -20
done
adb exec-out screencap -p > "$OUT/a0-start.png"
read -r W H < <(adb shell wm size | sed -n 's/.*: \([0-9]*\)x\([0-9]*\).*/\1 \2/p' | tail -1)
echo "screen $W x $H"
find_xy() {   # centre of the smallest node whose text or content-desc is $1, from a uiautomator dump; nothing if none
  adb shell rm -f /sdcard/ui.xml; adb shell uiautomator dump /sdcard/ui.xml 2>&1 | tail -1 >&2
  adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1
  python3 -I "$HERE/find-node.py" "$OUT/ui.xml" "$1"
}
tap() {   # tap a node by its words, or the fallback point
  local xy; xy="$(find_xy "$1")"; [ -z "$xy" ] && xy="$2" && echo "fallback for $1: $xy"
  adb shell input tap $xy; echo "tap $1 at $xy"
}
tap "Wallet" "$((W / 2)) $((H - H / 22))"
sleep 12
adb exec-out screencap -p > "$OUT/a1-wallet.png"
adb shell screenrecord --time-limit 30 --bit-rate 8000000 /sdcard/rec.mp4 &
REC=$!
sleep 2
G="$(find_xy "Bouncy")"   # a line inside the Giddy money box (the dots carry the box names too)
if [ -n "$G" ]; then set -- $G; adb shell input touchscreen swipe "$(( W * 3 / 4 ))" "$2" "$(( W / 6 ))" "$2" 800; echo "swipe at $G"; else echo "no money box found"; fi
sleep 2
adb exec-out screencap -p > "$OUT/a2-swiped.png"
tap "Other money" "$((W / 2 + 40)) $((H * 2 / 5))"
sleep 2
adb exec-out screencap -p > "$OUT/a2b-dot-other-money.png"
tap "Giddy money" "$((W / 2 - 40)) $((H * 2 / 5))"
sleep 2
tap "NGN" "$((W / 3)) $((H / 2))"
sleep 2
adb exec-out screencap -p > "$OUT/a3-ngn.png"
tap "CAD" "$((W / 5)) $((H / 2))"
sleep 2
adb exec-out screencap -p > "$OUT/a4-cad.png"
wait $REC
# The same swipe through the WebView's own DevTools (the debug build allows it): where the row stands, and a real touch gesture
PID="$(adb shell pidof ca.giddys.shop | tr -d '\r')"
if [ -n "$PID" ]; then
  adb forward tcp:9333 "localabstract:webview_devtools_remote_$PID" && node "$HERE/cdp-check.js" 9333 | tee "$OUT/cdp.txt"
  adb exec-out screencap -p > "$OUT/a6-after-cdp.png"
fi
adb pull /sdcard/rec.mp4 "$OUT/rec.mp4" >/dev/null 2>&1 || true
if [ -s "$OUT/rec.mp4" ]; then
  mkdir -p "$OUT/frames"
  ffmpeg -loglevel error -i "$OUT/rec.mp4" -vf "fps=12,scale=360:-1" "$OUT/frames/f%03d.png"
  ffmpeg -loglevel error -i "$OUT/rec.mp4" -vf "fps=6,scale=270:-1,tile=6x6" -frames:v 1 "$OUT/a5-sheet.png"
fi
ls -la "$OUT" | head -30
