#!/usr/bin/env bash
# The Points tab on a real Android emulator, from the branch's own debug APK (branch-only check, app-signin-shots.yml; left out at
# merge). Dark mode; opens the app, goes to the Points tab, films it, and asks the page through DevTools how many sign-in calls
# reached the engine and what the sign-in button says.   bash android-points.sh <apk> <out folder>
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
read -r W H < <(adb shell wm size | sed -n 's/.*: \([0-9]*\)x\([0-9]*\).*/\1 \2/p' | tail -1)
find_xy() {
  adb shell rm -f /sdcard/ui.xml; adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1
  python3 -I "$HERE/find-node.py" "$OUT/ui.xml" "$1"
}
adb exec-out screencap -p > "$OUT/a0-start.png"
adb shell screenrecord --time-limit 25 --bit-rate 8000000 /sdcard/rec.mp4 &
REC=$!
sleep 1
P="$(find_xy "Points")"; [ -z "$P" ] && P="$(find_xy "Leaderboard")"
echo "points tab: ${P:-none}"; [ -n "$P" ] && adb shell input tap $P
sleep 12
adb exec-out screencap -p > "$OUT/a1-points.png"
PID="$(adb shell pidof ca.giddys.shop | tr -d '\r')"
if [ -n "$PID" ]; then
  adb forward tcp:9333 "localabstract:webview_devtools_remote_$PID" && node "$HERE/cdp-points.js" 9333 | tee "$OUT/cdp.txt"
  adb exec-out screencap -p > "$OUT/a2-after-checks.png"
fi
wait $REC
adb pull /sdcard/rec.mp4 "$OUT/rec.mp4" >/dev/null 2>&1 || true
if [ -s "$OUT/rec.mp4" ]; then
  mkdir -p "$OUT/frames"
  ffmpeg -loglevel error -i "$OUT/rec.mp4" -vf "fps=8,scale=360:-1" "$OUT/frames/f%03d.png"
  ffmpeg -loglevel error -i "$OUT/rec.mp4" -vf "fps=2,scale=200:-1,tile=8x4" -frames:v 1 "$OUT/a3-sheet.png"
fi
ls -la "$OUT" | head -20
