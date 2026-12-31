# Android extras kept out of the app

Files here are **not** part of the Android build (Gradle only compiles `android/app/src/main/`).

- `CabinBlePlugin.java`: the CabinBle Bluetooth plug-in for card swaps nearby (Dec 30, Blinko 141). Taken out of the Play app on
  Dec 30 for the family version: Google Play's Families policy asks apps that use Bluetooth to pair through Companion Device Manager,
  and apps for children not to ask for location (this plug-in scans directly, and Android 11 and older need location to scan).
  To bring it back: move it to `android/app/src/main/java/ca/giddys/blinko/`, register it in `MainActivity.java` before
  `super.onCreate`, and add the Bluetooth permissions (git history of `AndroidManifest.xml` at Blinko 141 has them). For the family
  version, rework the scan to go through `CompanionDeviceManager` first.
