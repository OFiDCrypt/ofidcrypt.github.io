#!/usr/bin/env bash
# The Shop app's opening on an Android emulator from the branch's own debug APK, dark mode: two cold starts, each filmed from
# before the app is opened to the shop. Branch-only check (shop-opening-fade-shots.yml). The emulator draws with a software
# GPU, so its timing is not a phone's; this shows what is drawn, in order (no flash, no blank gap).
#   bash android-opening.sh <apk> <out folder>
set -u
APK="$1"; OUT="$2"
mkdir -p "$OUT"
adb shell cmd uimode night yes
adb install -r "$APK"
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard 2>/dev/null || true
adb shell am start -W -n ca.giddys.shop/.MainActivity; sleep 20; adb shell am force-stop ca.giddys.shop; sleep 3   # first run sets up the web view
for n in 1 2; do
  adb shell screenrecord --time-limit 16 --bit-rate 16000000 "/sdcard/open$n.mp4" &
  REC=$!
  sleep 1
  adb shell am start -n ca.giddys.shop/.MainActivity
  wait $REC
  adb pull "/sdcard/open$n.mp4" "$OUT/open$n.mp4" >/dev/null 2>&1 || true
  adb shell am force-stop ca.giddys.shop; sleep 3
done
ls -la "$OUT"
