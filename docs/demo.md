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
| | `DEMO_MODE` | `fixtures`: recorded fixtures, and an in-memory database without `DATABASE_URL`; no keys or network needed |
| | `DEMO_DEVICE_ID` | optional, fixtures mode only: the demo phone's device id, so it starts mid-game (step 4) |
| | `DEMO_RESET_ENABLED` | `1` for the demo window: turns on Debug → Reset to demo start, which puts the phone back with the Cathedral undiscovered for "Walk to the Cathedral". It's off when unset, so unset it after the demo (Turning Reset to demo start on) |
| | `DEMO_RESET_DEVICES` | with it: the device ids allowed to reset, comma-separated |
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

**Real database** (`DEMO_MODE` unset, also in `.env`):
```sh
npm run db:migrate                # after every git pull: prints "applied …" or "database is up to date"
npm run dev
```
No find reaches an AI: the server resolves the species or family a detector-placed "!" names (#307, #310), and any other marker is a miss (#347). Without `DEMO_MODE`, `DATABASE_URL` is required.

Another port: `PORT=3001 DEMO_MODE=fixtures npm run dev`. Check from the laptop: `curl http://127.0.0.1:3000/api/ping` returns `{"ok":"pong"}` (use your port).

## 3. Connect the phone
```sh
adb devices                       # the phone is listed as "device"
adb reverse tcp:3000 tcp:3000     # phone's port, then the laptop's: tcp:3000 tcp:3001 for PORT=3001
```
Built with `EXPO_PUBLIC_SERVER_URL=http://127.0.0.1:3000`, the app calls that address on the phone; `adb reverse` points it at the laptop. Repeat it after the phone is unplugged or the laptop sleeps.

Check: in the app, tap the map's ⓘ key (**Demo controls**) to open Debug; **Check server** says "Server responded."

## 4. Start the demo phone mid-game
The demo phone's player can start with a history (#398): 15 past finds of 13 Locals, 12 badges and 135 Waypoints. Every other device starts fresh. `<phone-device-id>` is the `X-Device-Id` the phone sends, a UUID the app makes on first launch and keeps until its data is cleared. On Postgres, the phone's row in `players` appears when the app first opens; after a Clear storage, it's the newest row with `demo` false.

**Real database** (the Postgres at `DATABASE_URL` in `.env`, the deployed server's or the laptop's):
```sh
npm run db:seed-demo -- --device <phone-device-id>   # migrates, then seeds the phone's history and the ~30 leaderboard players
npm run db:seed-demo -- --remove                     # deletes both again; the finds the phone made itself stay
```
A re-run replaces the phone's seeded history rather than adding to it. With the phone on USB, `npm run demo:reset` does it in one step, finding the device id itself (Reset between runs).

**Fixtures, in-memory database:**
```sh
DEMO_DEVICE_ID=<phone-device-id> DEMO_MODE=fixtures npm run dev
```
It seeds that device at startup and logs `[demo] DEMO_DEVICE_ID starts mid-game: …`. It seeds only the in-memory database: with a `DATABASE_URL` in `.env`, use the command above. The leaderboard there shows the 8 recorded players, not the seeded ones.

None of the seeded Locals is the cone, the duck, the plant or one of their families, and none was met in the demo board's res-7 areas, so the demo find still drops its family and place badges. **But if the phone's player already has a real cone, duck or plant find, the demo find won't drop that family's badge.** Reset first (below).

## Before you go on stage
- **Fresh app process:** force-stop and relaunch Locals right before the demo (`adb shell am force-stop com.locals.mobile`, then open it), and clear background apps. On the S24, repeated AR opens in one process can tip ARCore into a sudden out-of-memory abort (#365).
- **If AR closes by itself:** relaunch the app, then Demo controls (the map's ⓘ key) → **Go to Bartolomé House** (#466). The player is back on the stage hex and AR opens there, so the find still carries Bartolomé House's hex and its place line. A relaunch starts the player back at Weston Park; without Debug, **Walk** stops at Bartolomé House again too, even though it's revealed.
- Stop any `adb`/`uiautomator` polling on the phone while presenting.

## Reset between runs
A second Interact on the same Local pops it out again with "Met ×2" (#305); it drops no new badge and pays no Waypoints. To run the demo again, put the phone back at its seeded start (#510): the 15 past finds, 12 badges and 135 Waypoints of step 4 (815 XP, level 6), with the last run's live finds gone, so the cone drops its badge again. Restarting the server doesn't clear a real database; either of these does, in one step:
- **Debug → Reset to demo start** (the server must allow it: below): open the demo controls (the info key on the map), press **Reset to demo start**, then **Reset**. The server deletes this phone's player's finds, badges, cosmetics, what it wears and its Waypoints, then seeds the demo history again; the phone clears its saved prints, puts the map back to the explored seed and drops its cached profile, and the map reloads at the seeded level. The device id stays, and so does the player. If the server refuses, the sheet says why and nothing changes.
- **`npm run demo:reset`** (the laptop, with the phone on USB and the server's `DATABASE_URL` in `.env`): migrates, clears the app (`adb shell pm clear com.locals.mobile`), opens it so it registers a new player, finds that player in the database (the newest non-demo one created since the clear, waiting up to 60 s), seeds it, then force-stops and reopens the app. It needs no server setting, but the phone gets a **new device id**: to use the button afterwards, put the new id in `DEMO_RESET_DEVICES`. The old player stays on the leaderboard as a Walker. It prints a waiting line and a summary, never the device id, and stops with a message if no phone is connected or no new player appears (Troubleshooting).
- **Fixtures, in-memory database**: stop the server (Ctrl-C) and start it again. With `DEMO_DEVICE_ID`, the restart seeds the phone again.
- **The map**: a fresh install starts with about 22% of Sheffield explored (#396, #484), with the demo walk's hexes still in fog. Demo controls (the map's ⓘ key) → **Forget revealed hexes** puts the map back to that seed (#466), and **Walk** reveals the demo walk again, stopping at Bartolomé House.
- **Saved prints**: rehearsal finds saved off the grid, and ones that couldn't develop, wait on the phone: the "N prints ready to develop" sheet and the journal's "Saved off the grid" section show them. Demo controls (the map's ⓘ key) → **Clear saved prints** removes them and their snapshots (#466); the device id (so the seeded history) and the revealed hexes stay. **Later** on that sheet is remembered across a relaunch, until another print is ready.

### Turning Reset to demo start on for the demo, and off after
The button is a destructive write on a public server, so it's off unless a human turns it on for the demo window (AGENTS.md C6). Off, `POST /api/demo/reset` answers 404. On, it still needs the app's shared secret like every write, resets only a phone whose device id is listed, and only that phone's own player.

**On**, from the repo folder (each `env add` asks for the value; never paste it into chat or git). Read the phone's id in Debug → Device id first:
```sh
npx vercel env add DEMO_RESET_ENABLED production    # type 1
npx vercel env add DEMO_RESET_DEVICES production    # the phone's device id; several phones: comma-separated
```
Then redeploy `main` (`docs/deploy.md` → Redeploy `main`, or Redeploy in the dashboard): a variable reaches new deployments only. Check: `curl -s -o /dev/null -w "%{http_code}\n" -X POST https://off-the-grid-xi.vercel.app/api/demo/reset` prints 401 (on, and this request has no secret); 404 means it's still off.

**Off**, as soon as the demo is over:
```sh
npx vercel env rm DEMO_RESET_ENABLED production
npx vercel env rm DEMO_RESET_DEVICES production
```
Redeploy again, and the same `curl` prints 404. The dashboard does the same (Project → Settings → Environment Variables). To list a different phone, such as after `npm run demo:reset` gave it a new id, `env rm` and `env add` `DEMO_RESET_DEVICES`, then redeploy. On a laptop server, put `DEMO_RESET_ENABLED=1` and `DEMO_RESET_DEVICES=<phone-device-id>` in `.env` and restart it; remove both after.

## Troubleshooting
- **Port busy** (`EADDRINUSE: address already in use 127.0.0.1:3000`): `lsof -nP -iTCP:3000 -sTCP:LISTEN` shows who has it. Stop it, or run on another port and map it (`adb reverse tcp:3000 tcp:3001`).
- **`adb devices` is empty or says `unauthorized`**: set the phone's USB mode to File transfer (not charging only), check Developer options → USB debugging, unlock the phone and accept "Allow USB debugging?". Still nothing: another cable or port, then `adb kill-server && adb devices`.
- **`adb install` hangs**: the phone is waiting on a prompt (Play Protect, or "install via USB" on some phones). Unlock it and accept.
- **"Could not reach the server. Check that it is running and that ADB reverse is active."**: `curl` `/api/ping` on the laptop; `adb reverse --list` should show `tcp:3000 tcp:<your port>`; run `adb reverse` again.
- **Finds fail and the server log shows `POST /api/finds 401`**: `APP_SHARED_SECRET` differs from the `EXPO_PUBLIC_APP_SECRET` the APK was built with. Fix `.env` and restart the server, or fix `mobile/.env` and rebuild the APK.
- **`DATABASE_URL is not set`**: add it to `.env`, or run with `DEMO_MODE=fixtures`.
- **`Refusing to start: DEMO_MODE=fixtures needs the server bound to 127.0.0.1`**: start it with `npm run dev`, not `next dev`.
- **Reset to demo start says "Reset is off on the server"**: `DEMO_RESET_ENABLED` isn't `1` there, or the server wasn't redeployed after it was set (Turning Reset to demo start on). **"The server doesn't let this phone reset"**: this phone's id (Debug → Device id) isn't in `DEMO_RESET_DEVICES`; after `npm run demo:reset` it has a new one.
- **`npm run demo:reset` says "No phone connected"**: as for `adb devices` above; with several devices attached, pick the phone with `ANDROID_SERIAL=<serial> npm run demo:reset`. **"No new player appeared within 60 s"**: the app couldn't register, because it can't reach the server (Debug → Check server) or because `.env`'s `DATABASE_URL` isn't the database that server uses. Nothing was seeded; run it again.
- **Finds stay undeveloped** ("Still developing…", then under "Saved off the grid" in the journal): the phone couldn't reach the server, so the find waits on the phone and develops once `/api/ping` answers (#60). Check the server as in step 3. A 401 stops those uploads until the app restarts: fix the secret, then relaunch. Rehearsal leftovers you don't want on stage: **Clear saved prints** (Reset between runs).
