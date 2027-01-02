#!/usr/bin/env bash
# The Shop app's opening (bag, burst, squares) on an Android emulator from the branch's own debug APK, dark mode: filmed, and
# measured three times through DevTools (cdp-intro.js). Branch-only check (shop-intro-smooth-shots.yml); left out at merge.
#   bash android-intro.sh <apk> <out folder>
set -u
APK="$1"; OUT="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"
adb shell cmd uimode night yes
adb install -r "$APK"
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard 2>/dev/null || true
adb shell screenrecord --time-limit 20 --bit-rate 12000000 /sdcard/first.mp4 &
REC=$!
adb shell am start -W -n ca.giddys.shop/.MainActivity
wait $REC
adb pull /sdcard/first.mp4 "$OUT/first.mp4" >/dev/null 2>&1 || true
sleep 5
PID="$(adb shell pidof ca.giddys.shop | tr -d '\r')"
echo "pid: $PID"
if [ -n "$PID" ]; then
  adb forward tcp:9333 "localabstract:webview_devtools_remote_$PID"
  for n in 1 2 3; do
    if [ "$n" = 2 ]; then adb shell screenrecord --time-limit 14 --bit-rate 12000000 /sdcard/replay.mp4 & REC=$!; sleep 1; fi
    node "$HERE/cdp-intro.js" 9333 "run$n" | tee -a "$OUT/cdp.txt"
    [ "$n" = 2 ] && { wait $REC; adb pull /sdcard/replay.mp4 "$OUT/replay.mp4" >/dev/null 2>&1 || true; }
  done
fi
for v in first replay; do
  if [ -s "$OUT/$v.mp4" ]; then
    mkdir -p "$OUT/$v-frames"
    ffmpeg -loglevel error -i "$OUT/$v.mp4" -vf "fps=30,scale=240:-1" "$OUT/$v-frames/f%03d.png"
  fi
done
ls -la "$OUT" | head -20
