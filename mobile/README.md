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

Open the installed dev client and select **Check server** to check `GET /api/ping`. The dev client defaults to `http://127.0.0.1:3000`. Set `EXPO_PUBLIC_SERVER_URL` before starting Metro to use a different public server URL.

Select **Open map** for the map of the demo area (#16): drag to pan, and select **Simulate walk** to walk the demo track from Weston Park to the Diamond, revealing each hex as the adventurer enters it. Metro's log shows "simulated position" for each step. Revealed hexes are saved in the app's documents and survive a restart. The map draws with `@shopify/react-native-skia`, a native module, so rebuild the development client after pulling it in. Its art (`assets/map/`) comes from `npm run map:demo` at the repository root, and the adventurer's sprite sheet (`assets/sprites/player-sprites.*`) from `npm run creatures:sprites -- player` with `design/creatures/src/player.mjs` (#10). Each clip is framed at its own scale and anchor; the map draws every clip at the idle clip's scale, its anchor on the player's point, so the adventurer keeps its size and its feet stay on the hex.

Select **Check device permissions** to request camera and location access. Use **Open Google Play Services for AR** to install or update ARCore on a supported device.
