#!/usr/bin/env bash
# Fingerprint or face confirm on a real Android emulator, from the branch's own debug APK (pictures-only branch shop-app-lock-shots).
# Dark mode. The emulator has a PIN (1234) and no fingerprint, so the phone's prompt asks for the PIN; with a fingerprint or face
# set up, the same prompt takes those.   bash android-lock.sh <apk> <out folder>
set -u
APK="$1"; OUT="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"
adb shell cmd uimode night yes
adb shell locksettings set-pin 1234 || true
adb install -r "$APK"
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard 2>/dev/null || true
for try in 1 2 3; do
  adb shell am start -W -n ca.giddys.shop/.MainActivity
  sleep 25
  adb shell dumpsys activity activities | grep -q "topResumedActivity.*ca.giddys.shop" && break
  echo "app not in front (try $try)"
done
shot() { adb exec-out screencap -p > "$OUT/$1.png"; }
PID="$(adb shell pidof ca.giddys.shop | tr -d '\r')"
[ -z "$PID" ] && { echo "no app"; exit 0; }
adb forward tcp:9333 "localabstract:webview_devtools_remote_$PID"
C() { node "$HERE/cdp-lock.js" 9333 "$1" | tee -a "$OUT/cdp.txt"; }
C settings; sleep 1; shot b1-settings-off
sleep 2; C state
C tap; sleep 3; shot b2-turn-on-asks-pin
adb shell input text 1234; adb shell input keyevent 66; sleep 3
C state; shot b3-settings-on
C close; sleep 2   # closes Settings (never Back here: on the shop page Back leaves the app)
C send; sleep 3; shot b4-send-asks
adb shell input keyevent 4; sleep 3   # Cancel on the phone's prompt: nothing is sent
C state; shot b5-send-cancelled
C away; sleep 6; shot b6-wallet-after-away-asks
C state
adb shell input keyevent 4; sleep 4   # Cancel: back to the shop, the wallet never showed
C state; shot b7-wallet-cancel-back
C away; sleep 6
adb shell input text 1234; adb shell input keyevent 66; sleep 5
C state; shot b8-wallet-after-pin
ls -la "$OUT"
