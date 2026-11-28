# Android scaffold acceptance checks

1. From a fresh checkout, run `npm ci` in `mobile/`, then run `npx expo export -p android`. Expect exit 0 and an Android bundle in `dist/`.
2. Run `npx expo export -p android --no-bytecode` and inspect the exported Android JavaScript for `heritage-building`, a value defined by the repo's shared `ItemCategory` schema. The placeholder must import that schema from `contracts/` and parse an item category at launch.
3. Install the Android development client and open the placeholder. Confirm the app requests camera and location access, and Google Play Services for AR can be enabled on a supported phone.
4. Start the repository server on `127.0.0.1:3000` and run `adb reverse tcp:3000 tcp:3000`. Open the development client and confirm its connection check reports that the server responded.
