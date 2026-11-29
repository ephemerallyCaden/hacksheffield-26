# Locals Android development client

Use Node 22.13 or later, Java 17, Android SDK 37.0, Build Tools 37.0.0, and NDK 27.1.12297006. Enable USB debugging on the Android device.

From this directory:

```sh
npm ci
npx expo export -p android
npx expo run:android --no-bundler
```

Start the repository's Next.js server with `npm run dev` from the repository root. Forward its port and Metro's port over USB, then start Metro from this directory:

```sh
adb reverse tcp:3000 tcp:3000
adb reverse tcp:8081 tcp:8081
npx expo start --dev-client --localhost
```

Open the installed dev client. It opens on the map screen; select **Debug** to open the debug panel, then **Check server** to check `GET /api/ping`. The dev client defaults to `http://127.0.0.1:3000`. Set `EXPO_PUBLIC_SERVER_URL` before starting Metro to use a different public server URL.

The map screen (#16) draws the demo area as a hand-drawn hex board with `@shopify/react-native-skia`, a native module, so rebuild the development client after pulling it in. Drag to pan, and select **Simulate walk** to walk the demo track from Weston Park to the Diamond: the adventurer runs from hex to hex, each hex is revealed the first time it's entered, and at each new hex after the first the walk pauses while "Something stirs here" offers AR; the next tap carries on (#291). Metro's log shows "simulated position" for each step. Revealed hexes are saved on the phone and survive a restart. Hint and dead-zone hexes from `GET /api/map` lie over the board as faint washes (the dead zones hatched), cached for when there's no signal. The board's art (`assets/map/`) comes from `npm run map:demo` at the repository root, and the adventurer's sprite sheet (`assets/sprites/player-sprites.*`) from `npm run creatures:sprites -- player` with `design/creatures/src/player.mjs` (#10). Each clip is framed at its own scale and anchor; the map draws every clip at the idle clip's scale, its anchor on the player's point, so the adventurer keeps its size and its feet stay on the hex.

Select **Check device permissions** to request camera and location access. **Forget revealed hexes** clears the saved reveal, so **Simulate walk** reveals the demo walk's hexes again. Use **Open Google Play Services for AR** to install or update ARCore on a supported device.

## Release APK

A release build embeds the JS bundle, map, creature models and detector. Expo SDK 58 enables R8 for release builds. Prebuild copies the detector model from `android-assets/` to the native assets directory (`plugins/with-android-assets.js`).

Run `npm ci` from `mobile/` first. Set `ANDROID_HOME` to your Android SDK directory. To build an ARM64 release APK:

```sh
EXPO_PUBLIC_SERVER_URL=http://127.0.0.1:3000 sh -c 'npx expo prebuild -p android --clean --no-install && cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a'
```

On Windows, install CMake 3.31.6 through the Android SDK tools. Use PowerShell with shorter CMake object paths to accommodate Skia's native build:

```powershell
$env:EXPO_PUBLIC_SERVER_URL = 'http://127.0.0.1:3000'
cmd.exe /d /c 'npx expo prebuild -p android --clean --no-install && cd android && gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a -Pandroid.cmakeVersion=3.31.6 -Pexpo.android.cmakeObjectPathMax=200'
```

Use the deployed HTTPS URL instead for a build that talks to the hosted server. For a local fixture server, set `EXPO_PUBLIC_APP_SECRET` before building to the same value as the server's `APP_SHARED_SECRET`. Both `EXPO_PUBLIC_` values are embedded in the APK.

The APK is at `android/app/build/outputs/apk/release/app-release.apk`. A successful R8 run writes `android/app/build/outputs/mapping/release/mapping.txt`. The Viro ONNX package contributes its JNI and ONNX Runtime keep rules through its Android consumer rules.

1. Install with `adb install -r android/app/build/outputs/apk/release/app-release.apk`. The phone may ask to confirm the USB install.
2. With camera permission granted and Google Play Services for AR installed, force-stop Locals. Enable airplane mode, disconnect USB and open Locals. On the demo phone, check that the map loads, AR opens, a known object gets a `!`, and a bundled creature model renders. Check when the map's **Off-grid ready** chip appears. Logcat can show `ONNX Runtime inference provider registered` when the detector initializes.
3. Reconnect USB. With the laptop fixture server running and the loopback APK installed, use `adb reverse tcp:3000 tcp:3000`. Interact with a known marker and verify that the server returns a `local` result.
