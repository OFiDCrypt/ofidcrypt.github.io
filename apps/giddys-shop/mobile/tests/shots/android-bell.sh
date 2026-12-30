#!/usr/bin/env bash
# The bell on a real Android emulator, from the branch's own debug APK (branch-only, shop-bell-shots.yml; left out at merge). Dark.
#   bash android-bell.sh <apk> <out folder>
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
done
PID="$(adb shell pidof ca.giddys.shop | tr -d '\r')"
[ -z "$PID" ] && { echo "FAIL android: app not running"; exit 0; }
adb forward tcp:9333 "localabstract:webview_devtools_remote_$PID"
C() { node "$HERE/bell-cdp.js" 9333 "$1" | tee -a "$OUT/cdp.txt"; }
C add
adb exec-out screencap -p > "$OUT/a1-header.png"
C open
adb exec-out screencap -p > "$OUT/a2-bell-open.png"
ls -la "$OUT"
