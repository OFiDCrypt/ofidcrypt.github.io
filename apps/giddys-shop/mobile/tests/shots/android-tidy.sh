#!/usr/bin/env bash
# The Jan 2 tidy on a real Android emulator, dark mode: the wallet tab (ONE KIN and Kinnected rows, a saved wallet) and the shop,
# for one debug APK. A run of frames 250 ms apart as each list opens. Pictures-only branch shop-app-tidy-shots.
#   bash android-tidy.sh <apk> <out folder> <tag>
set -u
APK="$1"; OUT="$2"; TAG="$3"; HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"
adb shell cmd uimode night yes
adb uninstall ca.giddys.shop >/dev/null 2>&1 || true
adb install -r "$APK"
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard 2>/dev/null || true
for try in 1 2 3; do
  adb shell am start -W -n ca.giddys.shop/.MainActivity
  sleep 25
  adb shell dumpsys activity activities | grep -q "topResumedActivity.*ca.giddys.shop" && break
  echo "app not in front (try $try)"
done
shot() { adb exec-out screencap -p > "$OUT/$TAG-$1.png"; }
frames() { for n in 1 2 3 4 5 6; do shot "$1-f$n"; sleep 0.25; done; }
PID="$(adb shell pidof ca.giddys.shop | tr -d '\r')"
[ -z "$PID" ] && { echo "no app"; exit 0; }
adb forward tcp:9333 "localabstract:webview_devtools_remote_$PID"
C() { node "$HERE/cdp-tidy.js" 9333 "$1" | sed "s/^/$TAG /" | tee -a "$OUT/cdp.txt"; }
shot a0-shop-start
C wallet; sleep 8; shot a1-wallet
C onekin & sleep 0.1; frames a2-onekin-opening; wait; sleep 1; shot a2-onekin
C kinnected & sleep 0.1; frames a3-kinnected-opening; wait; sleep 3; shot a3-kinnected
C rows
C saved; sleep 8; shot a4-saved-wallet
C rows
C shop; sleep 8; shot a5-shop
ls "$OUT" | wc -l
