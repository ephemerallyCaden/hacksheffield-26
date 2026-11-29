# Running the demo

From a fresh terminal to the phone talking to the server in under 5 minutes. The demo's release APK is built with `EXPO_PUBLIC_SERVER_URL=https://off-the-grid-xi.vercel.app`, so it talks to the deployed server over mobile data (`docs/deploy.md`), since `adb reverse` keeps working in airplane mode and would break the offline beat. The fallback is a fixtures server on a laptop with the phone on USB, over `adb reverse` (SPEC.md → Architecture).

## What you need
- **The demo laptop**: the one at the demo table, plugged in, with Node 22.13+ and `adb`. Building the APK also needs Java 17 and the Android SDK (`mobile/README.md`).
- **The demo phone** (Android) with USB debugging on, connected by USB.
- **The release APK** (#61). It embeds the JavaScript, so it needs no Metro. (A development client would also need `npx expo start --dev-client --localhost` from `mobile/` and `adb reverse tcp:8081 tcp:8081`.)
- **Two env files**, both gitignored. Never paste a value into chat or commit it.

| File | Key | Needed for |
|---|---|---|
| `.env` (copy `.env.example`) | `APP_SHARED_SECRET` | every write; finds get 401 without it. Make one: `openssl rand -hex 32` |
| | `DATABASE_URL` | the real Postgres (Tiger Cloud). Demo laptop only |
| | `GEMINI_API_KEY`, `GROQ_API_KEY` | real AI. The account owner types them into this `.env` themselves |
| | `DEMO_MODE` | `fixtures`: AI answers from recordings, no keys or network needed |
| | `SNAPSHOT_DIR` | optional; default `data/snapshots/` |
| `mobile/.env` (copy `mobile/.env.example`) | `EXPO_PUBLIC_APP_SECRET` | must equal the server's `APP_SHARED_SECRET` |
| | `EXPO_PUBLIC_SERVER_URL` | `https://off-the-grid-xi.vercel.app` for the demo build; `http://127.0.0.1:3000` (the code's and the example file's default) for the laptop fallback |

The `EXPO_PUBLIC_*` values are baked into the APK when it is built, so rebuild it after changing them.

## 1. Build and install the app (once, and after the secret changes)
```sh
cd mobile
npm ci
npx expo prebuild -p android --clean
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
cd ../..
```
If Gradle can't find the SDK: `export ANDROID_HOME="$HOME/Library/Android/sdk"`. If the install waits, look at the phone: accept the Play Protect / install-over-USB prompt.

## 2. Start the server (repo root)
On the deployed server there's nothing to start: `curl -s https://off-the-grid-xi.vercel.app/api/ping` returns `{"ok":"pong"}`, then skip to the in-app check in step 3. The rest of steps 2 and 3 are the laptop fallback.
```sh
npm install                       # first time only
```
**Fixtures** (no keys, no database; the safe demo):
```sh
DEMO_MODE=fixtures npm run dev    # binds 127.0.0.1:3000
```
With no `DATABASE_URL` it uses an in-memory database, wiped on restart. The log shows `[demo] DEMO_MODE=fixtures: serving recorded fixtures`, then `using in-memory database` on the first request and `[hexes] using fixture data: fixtures/rarity/sample.v1.json` once; a detector-placed "!" never asks the AI (#307), so a find reads no AI fixture. If `.env` has a `DATABASE_URL`, fixtures mode uses that database; `DATABASE_URL= DEMO_MODE=fixtures npm run dev` forces the in-memory one.

**Real AI** (real database; `DEMO_MODE` unset, also in `.env`):
```sh
npm run db:migrate                # after every git pull: prints "applied …" or "database is up to date"
npm run dev
```
Identify calls Gemini (free tier), then Groq on a 429, from this laptop, but only for a marker that isn't a species or family, which the app no longer sends (#19), so no find reaches Gemini and there's no notice for it. Without `DEMO_MODE`, `DATABASE_URL` is required.

Another port: `PORT=3001 DEMO_MODE=fixtures npm run dev`. Check from the laptop: `curl http://127.0.0.1:3000/api/ping` returns `{"ok":"pong"}` (use your port).

## 3. Connect the phone
```sh
adb devices                       # the phone is listed as "device"
adb reverse tcp:3000 tcp:3000     # phone's port, then the laptop's: tcp:3000 tcp:3001 for PORT=3001
```
Built with `EXPO_PUBLIC_SERVER_URL=http://127.0.0.1:3000`, the app calls that address on the phone; `adb reverse` points it at the laptop. Repeat it after the phone is unplugged or the laptop sleeps.

Check: in the app, **Map → Debug → Check server** says "Server responded."

## Before you go on stage
- **Fresh app process:** force-stop and relaunch Locals right before the demo (`adb shell am force-stop com.locals.mobile`, then open it), and clear background apps. On the S24, repeated AR opens in one process can tip ARCore into a sudden out-of-memory abort (#365). If AR ever closes by itself, just relaunch.
- Stop any `adb`/`uiautomator` polling on the phone while presenting.

## Reset between runs
A second Interact on the same Local pops it out again with "Met ×2" (#305); it drops no new badge and pays no Waypoints.
- **Fixtures, in-memory database**: stop the server (Ctrl-C) and start it again.
- **Real database** (the deployed server, or a laptop with `DATABASE_URL`): restarting doesn't clear it. Clear the app's data (Settings → Apps → Locals → Storage → Clear storage, or `adb shell pm clear com.locals.mobile`); the phone gets a new device id, so a new player.
- **The map**: **Map → Debug → Forget revealed hexes**, so **Simulate walk** reveals the demo walk again. Clearing the app's data does this too.

## Troubleshooting
- **Port busy** (`EADDRINUSE: address already in use 127.0.0.1:3000`): `lsof -nP -iTCP:3000 -sTCP:LISTEN` shows who has it. Stop it, or run on another port and map it (`adb reverse tcp:3000 tcp:3001`).
- **`adb devices` is empty or says `unauthorized`**: set the phone's USB mode to File transfer (not charging only), check Developer options → USB debugging, unlock the phone and accept "Allow USB debugging?". Still nothing: another cable or port, then `adb kill-server && adb devices`.
- **`adb install` hangs**: the phone is waiting on a prompt (Play Protect, or "install via USB" on some phones). Unlock it and accept.
- **"Could not reach the server. Check that it is running and that ADB reverse is active."**: `curl` `/api/ping` on the laptop; `adb reverse --list` should show `tcp:3000 tcp:<your port>`; run `adb reverse` again.
- **Finds fail and the server log shows `POST /api/finds 401`**: `APP_SHARED_SECRET` differs from the `EXPO_PUBLIC_APP_SECRET` the APK was built with. Fix `.env` and restart the server, or fix `mobile/.env` and rebuild the APK.
- **`DATABASE_URL is not set`**: add it to `.env`, or run with `DEMO_MODE=fixtures`.
- **`Refusing to start: DEMO_MODE=fixtures needs the server bound to 127.0.0.1`**: start it with `npm run dev`, not `next dev`.
- **Finds never develop** (the server answers `{"status":"developing"}`): the AI call failed (quota or keys). Check the server log, or switch to fixtures.
