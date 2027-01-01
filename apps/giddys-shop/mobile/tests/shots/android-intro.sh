#!/usr/bin/env bash
# The opening (bag still, squares video, squares reveal) on a real Android emulator in dark mode, from the branch's own debug APK
# never merged). Films a cold start, then a return from the background (no replay expected), then a cold start after closing
# the app (plays again).   bash android-intro.sh <apk> <out folder>
set -u
APK="$1"; OUT="$2"
mkdir -p "$OUT"
adb shell cmd uimode night yes
adb install -r "$APK"
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard 2>/dev/null || true
adb logcat -c
shot() { adb exec-out screencap -p > "$OUT/$1.png"; }
# 1. Cold start, filmed
adb shell screenrecord --time-limit 20 --bit-rate 8000000 /sdcard/cold.mp4 &
sleep 1
adb shell am start -n ca.giddys.shop/.MainActivity
sleep 19
wait
adb pull /sdcard/cold.mp4 "$OUT/cold.mp4" >/dev/null
PID=$(adb shell pidof ca.giddys.shop | tr -d '\r')
adb forward tcp:9222 localabstract:webview_devtools_remote_$PID && node "$(dirname "$0")/intro-cdp.js" 9222 | tee "$OUT/cdp.txt"
# 2. Home, then back: the intro must not play again
adb shell input keyevent KEYCODE_HOME; sleep 3
adb shell am start -n ca.giddys.shop/.MainActivity; sleep 2; shot "b-back-2s"; sleep 3; shot "b-back-5s"
# 3. Close the app, open it again: the intro plays again
adb shell am force-stop ca.giddys.shop; sleep 2
adb shell am start -n ca.giddys.shop/.MainActivity; sleep 4; shot "c-reopen-4s"; sleep 7; shot "c-reopen-11s"
adb logcat -d > "$OUT/logcat-all.txt"
grep -n -A30 -E "E Capacitor|AndroidRuntime" "$OUT/logcat-all.txt" | head -300 > "$OUT/logcat-capacitor.txt"
grep -iE "Capacitor/Console|intro" "$OUT/logcat-all.txt" | tail -100 > "$OUT/logcat.txt"
adb shell run-as ca.giddys.shop ls -R files 2>/dev/null | head -5 > "$OUT/files.txt"; adb shell pm path ca.giddys.shop >> "$OUT/files.txt"
ffmpeg -loglevel error -i "$OUT/cold.mp4" -vf "fps=8,scale=150:-1,tile=20x8" -frames:v 1 "$OUT/cold-sheet.png"
mkdir -p "$OUT/frames" && ffmpeg -loglevel error -i "$OUT/cold.mp4" -vf "fps=12" "$OUT/frames/f%03d.png"
ls -la "$OUT"
