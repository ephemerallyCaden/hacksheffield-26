# Running the phase-1 demo

Brings up the server the demo phone talks to, with a real Postgres, from a fresh terminal in under 5 minutes. Phase 1 runs on a laptop over USB (SPEC.md → Architecture). From phase 2 the phone talks to the deployed server over mobile data instead (`docs/deploy.md`, added with #65); `adb reverse` would keep working in airplane mode and break the offline beat.

## What you need
- **The demo laptop**: the one at the demo table, plugged in, with Node 22.13+ and `adb` installed.
- **The demo phone** (Android), USB debugging on, connected by USB. `adb devices` must list it.
- **The app**: in phase 1 this is the development-client APK, built and installed by the Android build owner straight onto the demo phone with `npx expo run:android` (see `mobile/README.md`). Nobody passes an APK file around. From phase 2 the demo uses the release APK (#61), installed with `adb install -r <file>.apk`.
- **A `.env`** in the repo root (copy `.env.example`; it is gitignored). Never paste a key into chat or commit it.

## One-time setup (per laptop)
1. Create the demo Postgres (Tiger Cloud, per SPEC.md → Architecture): a new service, then copy its connection string.
2. Put it in `.env` as `DATABASE_URL` (only on the demo laptop's `.env`).
3. Apply the migrations: `npm run db:migrate`. It prints `applied …` the first time and `database is up to date` after. **Run it again after every `git pull`**: new migrations arrive with the code, and the server fails on a database that is behind.
4. Set the other keys in `.env` (names only here):

| Key | Needed for | Whose |
|---|---|---|
| `DATABASE_URL` | the real database | demo laptop only |
| `APP_SHARED_SECRET` | every write; without it every find returns 401. Generate one: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` | the same value goes in `mobile/.env` as `EXPO_PUBLIC_APP_SECRET` (see `mobile/.env.example`); never in chat |
| `GEMINI_API_KEY`, `GROQ_API_KEY` | real AI identify (cloud, free tiers) | the account owner puts them in this `.env` themselves |
| `SNAPSHOT_DIR` | where snapshots are stored (optional; default `data/snapshots/`) | |
| `DEMO_MODE` | `fixtures` answers AI from recordings (see below) | |

## Start the server
```sh
npm install        # first time only
npm run dev        # binds 127.0.0.1:3000
adb reverse tcp:3000 tcp:3000
adb reverse tcp:8081 tcp:8081   # Metro, for the development client
```
The app's JavaScript is served by Metro in phase 1: from `mobile/`, run `npx expo start --dev-client --localhost`. `adb reverse` has to be repeated after the phone is unplugged or the laptop sleeps. The app's base URL is `http://127.0.0.1:3000`, which now points at the laptop.

Check it: `curl -H "X-Device-Id: 00000000-0000-4000-8000-000000000000" http://127.0.0.1:3000/api/me` returns a profile with empty `locals` and `loot`.

## Real AI or fixtures
- **Real AI** (default): leave `DEMO_MODE` unset. Identify calls Google's Gemini (free tier), then Groq on a 429, from the demo laptop, using `GEMINI_API_KEY` and `GROQ_API_KEY` in its `.env`. The server always runs on the demo laptop, never on another teammate's machine, and nothing runs AI on the phone. The Gemini free tier may use snapshots to improve Google's products (the app tells players before their first Interact).
- **Fixtures**: set `DEMO_MODE=fixtures` in `.env` (or `DEMO_MODE=fixtures npm run dev`) and restart. Identify answers from `fixtures/ai/` keyed by the marker's label, so the cone, duck and plant work with no network and no keys. The server logs `[demo] using fixture data` for each answer.
- The server refuses to start with `DEMO_MODE` unless it is bound to 127.0.0.1, which `npm run dev` does. With `DEMO_MODE=fixtures` **and** `DATABASE_URL` set it still uses the real database; with `DATABASE_URL` unset it falls back to an in-memory database that is wiped on restart.

## If something is off
- Phone shows "can't reach server": `adb devices`, then `adb reverse tcp:3000 tcp:3000` again.
- `401` on a find: `APP_SHARED_SECRET` in `.env` differs from the one in the APK, or the server wasn't restarted after changing it.
- `DATABASE_URL is not set`: add it to `.env`, or run with `DEMO_MODE=fixtures` for the in-memory database.
- A find stays "still developing": the AI call failed (quota or keys). Check the server log, or switch to fixtures.
