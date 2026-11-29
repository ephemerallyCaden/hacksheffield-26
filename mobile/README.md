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

Select **Check device permissions** to request camera and location access. **Forget revealed hexes** clears the saved reveal, so **Simulate walk** reveals the demo walk's hexes again. Use **Open Google Play Services for AR** to install or update ARCore on a supported device.

## Release APK

A release build embeds the JS bundle, so it needs no Metro server. Prebuild copies the detector model from `android-assets/` into the APK (`plugins/with-android-assets.js`).

```sh
export ANDROID_HOME="$HOME/Library/Android/sdk"
npx expo prebuild -p android --clean
(cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a)
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb reverse tcp:3000 tcp:3000
```

The phone may ask to confirm the USB install (Play Protect). On launch, logcat shows `ONNX Runtime inference provider registered`.
