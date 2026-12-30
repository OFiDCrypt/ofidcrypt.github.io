#!/usr/bin/env bash
# The Daily Wheel sheet on a real Android emulator, from the branch's own debug APK (branch-only check, shop-daily-wheel-shots.yml;
# left out at merge). Dark mode; opens the app on the shop, checks nothing opens with no account, opens the preview sheet (practice
# wheel), films a practice spin and cuts it into frames.   bash android-wheel.sh <apk> <out folder>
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
  echo "app not in front (try $try)"
done
sleep 5
adb exec-out screencap -p > "$OUT/a0-shop.png"
PID="$(adb shell pidof ca.giddys.shop | tr -d '\r')"
[ -z "$PID" ] && { echo "FAIL android: app not running"; exit 0; }
adb forward tcp:9333 "localabstract:webview_devtools_remote_$PID"
C() { node "$HERE/wheel-cdp.js" 9333 "$1" | tee -a "$OUT/cdp.txt"; }
C before
C control
adb exec-out screencap -p > "$OUT/a0b-control-cart.png"
C parts
adb exec-out screencap -p > "$OUT/a0c-parts.png"
adb logcat -d -t 200 > "$OUT/logcat-before-wheel.txt" 2>/dev/null
C flat
adb exec-out screencap -p > "$OUT/a1-sheet-flat.png"
adb shell screenrecord --time-limit 14 --bit-rate 8000000 /sdcard/rec.mp4 &
REC=$!
sleep 1
C spin
wait $REC
adb exec-out screencap -p > "$OUT/a2-result.png"
C after
adb exec-out screencap -p > "$OUT/a2b-flat-done.png"
C unflat
sleep 3
adb exec-out screencap -p > "$OUT/a4-full-look.png"
C after
adb pull /sdcard/rec.mp4 "$OUT/rec.mp4" >/dev/null 2>&1 || true
if [ -s "$OUT/rec.mp4" ]; then
  mkdir -p "$OUT/frames"
  ffmpeg -loglevel error -i "$OUT/rec.mp4" -vf "fps=8,scale=360:-1" "$OUT/frames/f%03d.png"
  ffmpeg -loglevel error -i "$OUT/rec.mp4" -vf "fps=3,scale=240:-1,tile=7x6" -frames:v 1 "$OUT/a3-sheet.png"
fi
adb logcat -d -t 300 > "$OUT/logcat-end.txt" 2>/dev/null
ls -la "$OUT" | head -20
