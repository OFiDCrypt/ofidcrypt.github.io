#!/usr/bin/env bash
# Branch-only (never merge): the Blinko store app (debug APK, family build) on an emulator, dark mode. Opens the right drawer, pictures the
# footer card, taps the version arrows and records what opened.   bash run.sh <apk> <out folder> <label>
set -u
APK="$1"; OUT="$2"; L="$3"; HERE="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$OUT"
adb shell cmd uimode night yes
adb uninstall ca.giddys.blinko >/dev/null 2>&1; adb install -r "$APK"
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard 2>/dev/null || true
adb logcat -c; adb shell am start -W -n ca.giddys.blinko/.MainActivity; sleep 20
adb exec-out screencap -p > "$OUT/$L-1-home.png"
PID="$(adb shell pidof ca.giddys.blinko | tr -d '\r')"
adb forward tcp:9333 "localabstract:webview_devtools_remote_$PID"
for i in $(seq 1 18); do R="$(node "$HERE/cdp.js" 9333 open)"; echo "$R" | grep -q arrowsVisible && break; sleep 5; done; echo "$L $R" | tee -a "$OUT/result.txt"; sleep 3
adb exec-out screencap -p > "$OUT/$L-2-settings-drawer.png"
node "$HERE/cdp.js" 9333 tap | tee -a "$OUT/result.txt"; sleep 8
echo "$L top activity: $(adb shell dumpsys activity activities | grep -m1 topResumedActivity)" | tee -a "$OUT/result.txt"
adb exec-out screencap -p > "$OUT/$L-3-after-arrows.png"
adb logcat -d | grep -i -E "Capacitor/Console|chromium|Uncaught" | tail -60 > "$OUT/$L-console.txt"
adb shell am force-stop ca.giddys.blinko
