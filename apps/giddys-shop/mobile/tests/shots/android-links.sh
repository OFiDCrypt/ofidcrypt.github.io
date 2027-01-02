#!/usr/bin/env bash
# The Points tab's Leaderboard and the side panel's Link another app on a real Android emulator, from the branch's own debug APK
# (branch-only check, shop-linked-apps-shots.yml; left out at merge). Dark mode, filmed; test data for the account (cdp-links.js).
#   bash android-links.sh <apk> <out folder>
set -u
APK="$1"; OUT="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"
adb shell cmd uimode night yes
adb install -r "$APK"
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard 2>/dev/null || true
for try in 1 2 3; do
  adb shell am start -W -n ca.giddys.shop/.MainActivity
  sleep 25
  adb shell dumpsys activity activities | grep -q "topResumedActivity.*ca.giddys.shop" && break
  echo "app not in front (try $try)"
done
find_xy() {
  adb shell rm -f /sdcard/ui.xml; adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1
  python3 -I "$HERE/find-node.py" "$OUT/ui.xml" "$1"
}
adb exec-out screencap -p > "$OUT/a0-start.png"
adb shell screenrecord --time-limit 60 --bit-rate 8000000 /sdcard/rec.mp4 &
REC=$!
sleep 1
read -r W H < <(adb shell wm size | sed -n 's/.*: \([0-9]*\)x\([0-9]*\).*/\1 \2/p' | tail -1)
P="$(find_xy "Points")"; [ -z "$P" ] && P="$(find_xy "Leaderboard")"
[ -z "$P" ] && P="$(( W * 88 / 100 )) $(( H * 943 / 1000 ))"   # the lower nav's last button (the trophy): icons only, no words
echo "points tab: ${P:-none}"; [ -n "$P" ] && adb shell input tap $P
sleep 14
adb exec-out screencap -p > "$OUT/a1-leaderboard.png"
adb shell input touchscreen swipe $((W/2)) $((H*7/10)) $((W/2)) $((H*3/10)) 600; sleep 2
adb exec-out screencap -p > "$OUT/a2-leaderboard-lower.png"
PID="$(adb shell pidof ca.giddys.shop | tr -d '\r')"
if [ -n "$PID" ]; then
  adb forward tcp:9333 "localabstract:webview_devtools_remote_$PID"
  node "$HERE/cdp-links.js" 9333 board | tee "$OUT/cdp.txt"
  node "$HERE/cdp-links.js" 9333 links | tee -a "$OUT/cdp.txt"
  sleep 2
  adb exec-out screencap -p > "$OUT/a3-link-another-app.png"
fi
wait $REC
adb pull /sdcard/rec.mp4 "$OUT/rec.mp4" >/dev/null 2>&1 || true
if [ -s "$OUT/rec.mp4" ]; then
  mkdir -p "$OUT/frames"
  ffmpeg -loglevel error -i "$OUT/rec.mp4" -vf "fps=6,scale=360:-1" "$OUT/frames/f%03d.png"
  ffmpeg -loglevel error -i "$OUT/rec.mp4" -vf "fps=1,scale=200:-1,tile=10x6" -frames:v 1 "$OUT/a4-sheet.png"
fi
ls -la "$OUT" | head -20
