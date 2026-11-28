# [Name TBD]: an RPG map of the paths less trodden

> Status: **draft for team review** (2026-11-28; Locals, AR and the native Android app added). Devpost closes **2026-11-29 12:00 GMT**.

## One-liner
For anyone who only knows the popular paths, whether locals in a rut or newcomers to a city: a pixel-art RPG map of the real world where only the hexes you've walked are drawn in, and the rarest finds hide in the places the internet barely knows about. Walk into a place and its items drop into your pack. Photograph anything there, and when the photo develops the thing itself comes alive as a **Local** and climbs out onto the table in AR.

**"Off the Grid", three ways:**
1. **Off the popular grid:** the map shows where other players walk. The rewards sit off those paths.
2. **Off your personal grid:** every new hex you walk into is revealed from the fog and grows your map.
3. **Off the network:** a photo taken, or a hex entered, with no signal earns an "Off the Grid" bonus. It stays sealed until you're back on the grid, then opens.

**Locals.** Every overlooked thing has a Local living in it: the thing itself, come alive. A traffic cone with legs and opinions, a post box that hoards gossip. The less the internet knows about a place, the stranger its Locals. Why this isn't Pokémon: nothing spawns in the wild and nothing is thrown or caught. You photograph a real thing and its Local develops out of the photo. There are no battles, evolutions or trades, and every Local is a one-off card stamped with the real place you met it. Rarity is priced by how undocumented a place is, not by a spawn table.

## Demo path (P0)
The judge plays on **Caden's Android phone**, where the app is installed. A QR code on the table opens the read-only **live web map** on the judge's own phone.
1. **Hand the judge the phone.** The app is signed in (Auth0, Google). The judge sees a pixel-art map of Sheffield: fog everywhere, popular paths glowing, a faint hidden-gem area, and an **offline-ready** badge.
2. **Tap "Simulate walk".** The character walks the demo track, and hexes reveal as it goes. Each new hex **drops an item** into the pack ("+ Brook Water, uncommon") and XP ticks up. Just before the hidden-gem hex, the judge **switches on airplane mode**. Entering it drops a **sealed** item. The judge photographs the real object on the table (a mini traffic cone, a rubber duck or a potted plant; each has its own Local model). The photo saves as **undeveloped**.
3. **The judge turns signal back on.** The sealed drop opens and the photo **develops**. The camera view opens and the **Local climbs out of the real object on the table** in AR, pixel-rendered, with its rarity glow, its name and a line of lore about the place. The XP bar fills, a level-up screen fires, "+1 Engineer" shows and the title changes. The find appears on the **live web map** on the judge's own phone.

## Game rules
- **Hexes:** H3 resolution 9 (~200 m edge). A whole hex is revealed when you enter it.
- **Location items:** each hex has 2–6 candidate items taken from open data (near a brook: water, bridge, tree, wildlife). Hexes with sparse data get generic items (tree, street furniture, oddity).
- **Item drops (the RPG loot):** the first time you enter a hex, one item drops from its candidates, weighted towards the most likely first. Items give XP and class progress. Each item has a pixel icon and a place stamp (place name and date). A hex entered offline drops a **sealed** item that opens, +1 tier, once you're back online.
- **Locals (one per photo):** the AI says what the object in the photo is, and the server matches it against the **Local catalogue** in this order:
  1. **Unique:** a one-of-a-kind Local tied to one place, either a landmark or a hidden gem. It matches when the photo shows that thing in its hex or a neighbouring one (GPS drifts 20–50 m). Its lore is hand-written from real history. Each player can meet each Unique once.
  2. **Species:** a specific pre-made Local for a common kind of object (traffic cone, post box, bench, pigeon…). It has fixed species lore, plus one line the AI writes from the place's facts.
  3. **Family:** if the object has no species model, it gets the fallback Local of its item category: 22 families, one model each. So anything recognisable becomes something, and things that fit nowhere become the **oddity** family.
  - **Gentle miss** only when the photo shows nothing (a blank wall), a screen, people as the main subject, or unsafe content. There's no Local, no XP, and the message "Nothing stirs here… try something stranger."
  - **AI error or timeout:** the family Local of the hex's most likely item is awarded as a **fallback** (logged on the server; no UI marker, per C2).
- **Place lore:** the pipeline gives each hex up to 3 short documented facts (Wikipedia, Geograph captions, OSM names). The AI writes the Local's place line from those facts only. A hex with no facts gets a line saying nobody has written its story yet, which is the point.
- **The pull:** until a photo develops you don't know whether it holds a species, a family Local or a Unique, what tier it rolls, or what it will say about the place.
- **Rarity tier:** rolled on the server from odds set mostly by how undocumented the hex is (an undocumented hex has much better odds), nudged by how uncommon the category is (a ghost sign beats a bench). Anything earned offline gets +1 tier, capped at legendary. Every roll uses an injected seed (T2), and the demo seed is fixed. The odds are shown in the app.
  - Tiers: common = white/grey, uncommon = blue, rare = purple, legendary = orange/yellow.
  - Shown by the border colour, plus effects that grow with rarity (the glow in AR).
  - **Landmark Uniques are unique but not rare:** tier still comes from documentation, so a famous landmark gives a "common Unique". The legendary Uniques live at hidden gems.
- **Finishes (P1, assumption):** a rare cosmetic finish on the same model, rendered by the pixel pass: Sepia 1/10, Negative 1/50, Double Exposure 1/200.
- **XP and levels:** items and Locals both earn XP, scaled by tier. Each item category drops once per hex per player, and each Local species is met once per hex per player. The same category or species in a new hex earns less each time, and new categories, species and areas earn the most. Classic levels and titles.
- **Classes:** 5 explorer roles: Architect, Artist, Naturalist, Engineer, Wanderer. An item's role comes from its category, and a Local's from its family. Your title combines your two strongest roles (e.g. "Naturalist-Architect").
- **Collection (field journal):** two pages. **Pack** has 22 item slots. **Locals** shows the whole catalogue (families, species and Uniques). Anything not yet found shows as a dark silhouette.
- **Social:** a hackathon-wide live map from hour one, in the app and on the web. Other players see each find's Local, tier, hex and finder. Photos are stored on the server and **shared by default with other players who also find that hex**; one tap on "Keep private" hides yours. They're shared through short-lived links, never public URLs.
- **Safety:** a notice says the app can lead you to places without signal. Offline gems are allowed anywhere. **Completely undocumented areas get a stronger danger warning**, shown when you head into a hidden-gem or dead-zone hint area, so no extra rarity data reaches the phone.
- **Offline maps:** the Sheffield map ships inside the app, so it works with no signal from the first launch.

### Item categories and Local families (locked draft; changing them is its own issue)
Each category is also a Local family with one fallback model.

| Role | Categories |
|---|---|
| Architect | buildings, heritage building, church/chapel, statue/monument, signposts, plaque |
| Artist | street art/mural, public sculpture/mosaic, ornate door/window, independent shopfront, street piano |
| Naturalist | tree, flower/plant (with differentiating specific plants too!), wildlife (like animals), water (river, pond, fountain) |
| Engineer | bridge, industrial relic, old transport, street furniture (post box, lamp, bench) |
| Wanderer | viewpoint, hidden path/steps/alley, oddity |

### Local catalogue (content; the art curator owns it)
| Kind | P0 (the demo) | P1 target | Lore |
|---|---|---|---|
| Family | the demo objects' families: street furniture, flower/plant, oddity | all 22 | one line per family |
| Species | traffic cone, rubber duck, potted plant | about 10 more: post box, bench, lamp post, pigeon, phone box, bollard, bin, bike, drain cover, a Henderson's Relish bottle | fixed species lore, plus the AI's line from the place |
| Unique | one, at the demo hidden-gem hex | 5–8: Sheffield landmarks (candidates: the Cutting Edge sculpture at Sheaf Square, the Winter Garden, Park Hill, the Cathedral, the Botanical Gardens pavilions) and hidden gems | hand-written from real history, with sources in `ATTRIBUTION.md` |

**Models:** made beforehand (by hand or with image-to-3D, curated by a human), never generated at runtime. Each is a GLB with an `emerge` clip and an `idle` clip, shown 15–30 cm tall in AR. The catalogue shipped in the app has names, lore and models but **no locations**. Where each Unique lives is server-only, in `HexInfo`.

## AR and the pixel renderer
- **AR reveal:** when a photo develops, the camera opens with ARCore. The Local appears on the detected surface where the photo's object stands (tap to place if no plane is found), plays `emerge` and then idles.
- **Pixel renderer:** every 3D model renders through a pixelation pass (low-resolution render, nearest-neighbour upscale, limited palette, outline), so the models in AR match the pixel map. Card and journal sprites are pre-rendered from the same models through the same pass.
  - With ViroReact: the built-in `"pixelated"` effect through the `postProcessEffects` prop, GLSL `shaderModifiers` (fragment) for the palette, and `magnificationFilter: "Nearest"`.
  - Unknown: whether the effect also pixelates the camera feed, and whether its pixel size can be set.
  - Fallback: bake the look into the assets (low-resolution textures, Nearest filtering, `Constant` lighting).
- **Fallback (C2):** no ARCore, camera access denied, or no plane after a few seconds → the flat pop-out sequence with the same model. Logged, with no UI marker.

## Screens / surfaces
- **Map** (app): pixel map, fog, hidden-gem hints, popular hexes, the live finds of other players, the player sprite, item-drop pops, the offline-ready badge, and a camera button.
- **Develop / reveal** (app): undeveloped photos and sealed drops, a "Develop now" button, the AR reveal (or the flat pop-out), then XP, level-up and class progress.
- **Field journal** (app): the Pack and Locals pages, and each card with its model, tier, lore and place stamp.
- **Profile header** (app): level, XP bar, dual title.
- **Credits** (app): attribution for every data source and the tier odds.
- **Login** (app): Auth0 (Google; email one-time code as backup).
- **Live web map** (`/live`, read-only, no login): everyone's finds, for the judges' own phones and the projector.

## Architecture
Two parts in one repo:
- **App** (`mobile/`): a native Android app, sideloaded as an APK. The judges play on Caden's phone. **Stack (decided from the scout report, pending the hour-1 spike in #2): Expo + ViroReact + MapLibre React Native, in TypeScript.** It imports the repo's Zod `contracts/` and `h3-js` directly, and its pure logic runs under the existing Vitest gate. **Fallback** if the spike fails: Kotlin/Compose + SceneView + MapLibre Android. Unity was rejected (no map stack, a poor fit with the gate), and so was Godot (no maintained ARCore plugin). It lives in `mobile/`, not `app/`, because a root `app/` folder would take over from Next.js's `src/app`.
- **Server:** the Next.js 16 app (App Router, TypeScript ~6.0; the scaffold in PR #4) is the API backend and serves the `/live` web map. It runs on a Vultr VM behind Caddy (HTTPS) on a .tech domain.
```
app (pixel map, H3 fog, ARCore, on-device queue, bundled Sheffield tiles + Local models) → Next.js route handlers (Auth0 bearer token) → Tiger Cloud Postgres
app → GET  /api/ping                      → { ok: "pong" } (never cached; the online check)
app → GET  /api/map?bbox                  → hint hexes, popular hexes (≥3 distinct players), dead-zone hints; never rarity, items, Uniques or gem flags
app → POST /api/visits { h3 }             → hex_visits (day, h3, daily-salted player hash): no lat/lng ever
app → POST /api/drops  { clientId, h3, enteredAt, offline } → auth → hex lookup → roll an item from the hex's candidates + tier → XP, level, title → drops table (no h3)
app → POST /api/finds  { clientId, h3, takenAt, offline, photo } → auth → hex lookup (precomputed table / cache)
        → AI identifies the object against the catalogue + the hex's Uniques + place facts (DEMO_MODE: fixtures)
        → resolve Unique > species > family → roll tier → XP, level, title → finds table, photo saved (shared with that hex's other finders unless kept private) → SSE broadcast
app → GET  /api/live (SSE) and GET /api/finds?since= (polling fallback) → live finds feed
app → GET  /api/me                        → profile: XP, level, title, role counts, items, Locals
app → GET  /api/hexes/:h3/photos           → other finders' shared photos (short-lived links); 403 unless you have a find in that hex
app → PATCH /api/finds/:id { private }    → "Keep private"
browser → GET /live                        → read-only live map of everyone's finds (LiveFind only)
pipeline (DuckDB SQL, run by a human) → Geograph + Overture + Wikipedia + Kontur + OSM + OpenCellID → data/hexes.json (server-only, gitignored) + fixtures/rarity/sample.v1.json
```
**Stack versions (checked 2026-11-28):**
- Server: Next.js 16.4.6, React 19.3.1, TypeScript ~6.0 (7.x conflicts with typescript-eslint 8.74).
- Tests: Vitest 5.1.2, Playwright 1.65.1 (`/live` only).
- Auth: `@auth0/nextjs-auth0` 4.33.0 for the `/live` cookie session, plus `@auth0/auth0-api-js` 1.7.0 (`new ApiClient({domain, audience}).verifyAccessToken({accessToken})`, which checks iss, aud and exp against the JWKS) for the app's bearer tokens. A single `getPlayer(req)` tries the bearer token first, then the session. In Auth0, set up a Native application and an API (its identifier is the `audience`). Without an audience, Auth0 issues an opaque token that the API can't verify.
- Web map (`/live`): `maplibre-gl` 6.20.0, `pmtiles` 4.5.0, `@protomaps/basemaps` 5.7.2, `h3-js` 4.5.0.
- Database: `postgres` 4.1.1.
- App:
  - Expo SDK 58.1.0 (React Native 0.88.1).
  - `@reactvision/react-viro` 3.3.0. It's hard-pinned to `expo >=58 <59` and `react-native >=0.88 <0.89`, released 2026-11-27 after 11 releases since September, and bundles ARCore 1.43.0.
  - `@maplibre/maplibre-react-native` 11.5.1, with the Expo plugin option `android.nativeVersion: "13.8.0"` for `pmtiles://asset://`. That override is untested.
  - `react-native-auth0` 6.2.1 (an Expo plugin; New Architecture only, so it needs a dev client). It calls `authorize({audience, scope: "openid profile email offline_access"})`, and `offline_access` lets queued uploads refresh the token when signal returns.
  - `expo-camera` 58.0.14, `expo-image-manipulator` 58.0.16 (re-encodes the photo, which drops EXIF), `expo-sqlite` 58.0.18 (the queue), `expo-file-system` 58.0.15, `@react-native-community/netinfo` 12.0.1 (a hint only; the ping decides), and `h3-js` 4.5.0 (asm.js; expected to run on Hermes).
  - Fallback stack: `io.github.sceneview:arsceneview` 4.76.0 (needs compileSdk 37, AGP 9.4 and Kotlin 2.3; the dev machine has only android-36 installed), `org.maplibre.gl:android-sdk` 13.8.0, `com.uber:h3` 4.5.1, Auth0.Android 4.3.1 and CameraX 1.7.0.

**Map rendering:**
- **App:** MapLibre React Native has no `pixelRatio` prop, so the web trick doesn't carry over. Instead, the pipeline pre-renders raster tiles of Sheffield from the Protomaps extract at low resolution. They ship inside the app as a raster PMTiles pack and are drawn with `raster-resampling: "nearest"`.
- **Style:** basemap labels hidden, stepped integer zoom, no rotate or pitch.
- **Fog:** a single fill layer built from the revealed H3 cells, with `fill-antialias: false`.
- **`/live` web map:** MapLibre with `pixelRatio: 0.25` and CSS `image-rendering: pixelated`.
- **Fallback:** one pre-rendered PNG of the demo area.

**Rarity pipeline (decided from the scout reports):**
- Inputs: Geograph photos, Overture places and Wikipedia articles per hex. Wikimedia Commons is excluded because 75–95% of its Sheffield photos are Geograph copies.
- Scoring: each input is log-normalised against its p99. The score is smoothed over neighbouring hexes, then percentile-ranked within Kontur population terciles.
- Footfall: counts as one more documentation source (weight 0.2, k = 3), and can lower a hex by at most one tier.
- Hidden gems: rarity ≥ 90, at least 50 m of walkable way, not water, spaced ~1 km apart. The hint is an offset disk, so it never centres on the gem.
- Dead-zone hints: hexes far from any OpenCellID mast, plus 10–20 hand-picked valley hexes. They are hints only; offline is decided by the live ping.
- Place facts and names: up to 3 short facts per hex with their source, plus a place name for stamps. Uniques are attached to their hexes here.
- Cache: Sheffield is precomputed. Any other hex gets generic items, a default rarity and no facts, and is cached (P2 stretch: compute it properly on first visit).

**AI provider (decided: free chain):** behind one server-only interface, `classifyPhoto(photo, {catalogue, uniques, placeFacts}) → ClassifyResult`. The chain is: (1) **Gemini free tier**, `gemini-3.5-flash-lite` via `@google/genai` 3.6.1 with `ai.interactions.create` (not the legacy `generateContent`), the primary and named path for the Gemini prize; (2) on a 429, **Groq** `qwen/qwen3.8-27b` via `groq-sdk` 1.6.0 (OpenAI-compatible, `strict` json_schema, free tier ~30 RPM / 8K TPM, about 3 photos/min); (3) if both fail or time out, a **fallback** (see Game rules). The species and Unique enums are built per request with `"none"` listed first, and the model must give a short `evidence` string. Expect false positives (picking a species or Unique when none is right). The Gemini free tier may use photos to improve Google's products, so the app tells players this before their first photo. Keys: `GEMINI_API_KEY`, `GROQ_API_KEY`, both server-only.

**Offline mechanics:**
- Every photo and every drop is saved to the on-device queue first.
- Camera: the native camera. The photo is resized on the phone to a 1024 px JPEG with EXIF stripped.
- Online check: the `/api/ping` probe, with a 3–4 s timeout. The OS's connectivity flag alone is unreliable.
- Uploads are tried on app start, on a connectivity change, on app resume, every 3 s while the queue isn't empty, and from the "Develop now" button.
- The client generates each find's and drop's id, which makes retries idempotent.
- Simulated walk: it follows only the fixed demo track. Drops and finds made on it are tagged `simulated`, and it logs "simulated position". No UI marker (C2).
- **The demo build is a release APK with the JS bundled in.** A debug dev client loads its JS from Metro, so it dies in airplane mode. Release builds on Expo 58 turn on R8 shrinking, so test the release build early.

**Demo login:** the fixture login exists only when `DEMO_MODE=fixtures` **and** the server is bound to 127.0.0.1. The server refuses to start with `DEMO_MODE` set on any other bind. In development the phone reaches the 127.0.0.1 server over USB with `adb reverse`. On the deployed server, players log in for real.

## Contracts
Zod schemas in `contracts/`, each with a test that validates its fixtures (C3). Changing one is its own issue. If the app isn't TypeScript, its types are generated from the schemas' JSON Schema export, never written by hand.

| Contract | Fields | Used by |
|---|---|---|
| `ItemCategory`, `Role` | the 22 categories above (enum), plus a map from each category to its role | #5, #6, #11–#14, #20, #25, #26 |
| `Tier` | `common \| uncommon \| rare \| legendary`, plus its border colour | #11, #13, #14, #23, #25 |
| `HexInfo` (server-only) | `h3`, `rarity` (0–100), `tier`, `items: ItemCategory[]` (2–6, most likely first), `placeName`, `placeFacts: {text, source}[]` (0–3), `uniques: LocalId[]`, `gem: boolean`, `deadZoneHint: boolean` | #5, #9, #12–#14 |
| `MapLayers` (client) | `hints: string[]` (h3), `popular: {h3, players}[]` (players ≥ 3), `deadZones: string[]` | #9, #17 |
| `LocalCatalogue` (ships in the app) | `{id, name, kind: family \| species \| unique, family: ItemCategory, role, model, sprite, lore (≤ 40 words), matchHint (≤ 12 words, for the AI)}[]`; exactly one `family` entry per category; **no locations** | #6, #12, #14, #22–#25, #27 |
| `DropRequest` | `clientId` (uuid), `h3`, `enteredAt` (ISO), `offline: boolean`, `simulated: boolean` | #13, #20 |
| `DropResult` | `status: item \| capped`, `item?: {category, tier, place, date, xpGained, totalXp, level, levelUp, role, roleCount, title, titleChanged}` | #13, #20 |
| `FindRequest` | `clientId` (uuid), `h3`, `takenAt` (ISO), `offline: boolean`, `simulated: boolean`, photo (multipart JPEG ≤ 1 MB) | #14, #19, #21, #23 |
| `FindResult` | `status: local \| miss \| fallback`, `local?: {localId, kind, name, tier, finish?, placeLore, stamp: {place, date, gridRef}, xpGained, totalXp, level, levelUp, role, roleCount, title, titleChanged}` | #14, #23, #24 |
| `ClassifyResult` (server-only) | `object` (≤ 4 words), `uniqueId: <candidate> \| "none"`, `speciesId: <candidate> \| "none"`, `family: ItemCategory \| "none"`, `placeLore` (≤ 20 words, from the given facts only), `confidence` (UX only, never a gate), `evidence` (short), `provider: gemini \| groq`, `isPhotoOfScreen`, `contentFlag: ok \| people \| unsafe` | #4, #12, #14 |
| `PlayerProfile` | `id`, `displayName`, `xp`, `level`, `title`, `roleCounts`, `items[]`, `locals[]` | #8, #13, #14, #25 |
| `LiveFind` (SSE / polling / `/live`) | `finderName`, `localId`, `tier`, `h3`, `at` (never the photo) | #14, #15 |
| `HexPhotos` | `{findId, finderName, takenAt, url}[]`, where `url` is a short-lived link; never includes photos kept private | #30 |
| `Progression` | XP per tier for items and Locals, tier odds by rarity band, the offline +1, repeat decay, level thresholds, the category tier nudge (−1, 0 or +1), the daily drop cap, finish odds | #11, #13, #14, #31 |

**Fixtures to record first** (`fixtures/`, human-run, keys from `.env`):
- `ai/{gemini,groq}/*.json`: real classify responses from **both** providers for the three demo objects (species), a door (family fallback), the demo Unique, a photo of a screen and a blank wall (should be `none`), plus a hand-written error fixture labelled synthetic.
- `auth0/`: one real login from the app (token response, scrubbed) and the API's verification of it.
- `rarity/sample.v1.json`: the demo area, about 300 hexes, with place facts and the demo Unique.
- `tracks/demo-walk.json`: the simulated-walk track ending in the demo hex.

## Project rules (candidates for AGENTS.md → P)
- **P1, location privacy:** never store a player's latitude, longitude or trail on the server. The phone sends H3 cells only. A player's revealed hexes stay on their phone. Footfall is stored as (day, h3, daily-salted player hash), and the popular layer shows only hexes with ≥ 3 distinct players. Drops are stored with a place name and day, never the h3; the phone checks once-per-hex, and the server caps drops per player per day. *Checked by:* contract tests (no lat/lng fields in any request schema, no h3 column on drops) and a route test that a hex with 2 players isn't returned.

## Out of scope
Battles, evolution, trading, and throwing anything to catch a creature (Locals come from photos, which keeps us clear of Pokémon's mechanics and patents); creature art generated at runtime (every model is made beforehand); an iOS app or app-store publishing (Android only, sideloaded); playing in a web browser (the web shows only the live map); a currency, shop or paid pulls; voice; Solana; a global leaderboard; any data source that needs scraping (Strava, Google Popular Times); Ofcom coverage data.

**Stretch (P2, only once P0 and P1 are green):** wearing items as gear on the avatar; data-generated quests and regional sets; first-finder marks; Locals in crowded hexes pointing you to a lonely neighbour; computing non-Sheffield hexes properly on first visit.

## Issue list
Each issue is a vertical slice of ≤ 45 agent-minutes. Order: scaffolds → contracts, fixtures and content → P0 demo path → P1 → P2. App paths are inside `mobile/`.

| # | P | Issue | Outcome / acceptance criteria (1–5) | Likely files | Blocked by |
|---|---|---|---|---|---|
| 1 | P0 | **Server scaffold** (PR #4, human with Claude) | A Next.js 16 app with a server/client import-boundary lint rule (C1); lint, typecheck and one passing Vitest test; `DEMO_MODE=fixtures` wiring; a Playwright smoke test; a `contracts/` fixture-test harness; dev bound to 127.0.0.1; `factory.config` filled in; `gate.sh --no-red` passing; CI green; `.env.example` placeholders renamed. It is now the API backend and `/live`. | everything at the root | — |
| 2 | P0 | **App scaffold** (human with Claude, interactive) | **Hour-1 spike first:** a GLB with its animation on a detected plane with the `"pixelated"` effect, on the demo phone; if it fails, switch to the Kotlin fallback. Then the Expo app in `mobile/` builds a dev-client APK. Lint, typecheck and one unit test run in the factory gate headlessly: `FACTORY_DEP_DIRS` includes `mobile/node_modules`, the root Vitest config picks up `mobile/src/**/*.test.ts` (logic modules don't import `react-native`), and the build step is `cd mobile && npx expo export -p android`. `android/` is generated and gitignored. The app declares camera, location and ARCore, and a dev build reaches the 127.0.0.1 server through `adb reverse`. | `mobile/**`, `factory.config` | 1 |
| 3 | P0 | **Contracts** | Every schema in the table above exists, with fixtures and a passing validation test. `ItemCategory` has exactly the 22 categories, each mapped to one role. The catalogue has exactly one family entry per category and no locations. | `contracts/**`, `fixtures/**` | 1 |
| 4 | P0 | **Record fixtures** (human, needs keys) | The real AI, Auth0 and demo-track fixtures above, committed and validated by #3's tests | `fixtures/**` | 3, 6 |
| 5 | P0 | **Rarity pipeline** (human with Claude: downloads, visual check) | `data/hexes.json` (gitignored) for Sheffield, plus `fixtures/rarity/sample.v1.json`, valid against `HexInfo`. The demo hex has water/tree/wildlife items, place facts and the demo Unique. `ATTRIBUTION.md` lists every source. | `pipeline/**`, `fixtures/rarity/**`, `ATTRIBUTION.md` | 3 |
| 6 | P0 | **Local catalogue v1** (human with Claude; models `no-tests`) | The P0 rows of the catalogue table: three species, their three families and one Unique, each a GLB with `emerge` and `idle` clips, with lore and match hints. Valid against `LocalCatalogue`. | `mobile/assets/locals/**`, `contracts/fixtures/catalogue*` | 3 |
| 7 | P0 | **Database schema** | Migrations for players, drops (no h3), finds, hex_visits (a hypertable with a continuous aggregate on Tiger), hex_cache. Tests run without a network (PGlite or Docker, the agent's choice). | `src/server/db/**`, `migrations/**` | 1, 3 |
| 8 | P0 | **Auth0 login + `/api/me`** | Google login works in the app with the Auth0 API audience and `offline_access`. The API verifies its bearer token with `@auth0/auth0-api-js`: `/api/me` returns `PlayerProfile` with a valid token and 401 without one. The fixture login works only with `DEMO_MODE=fixtures` on 127.0.0.1, and the server refuses to start with `DEMO_MODE` on any other bind. | `src/server/auth*`, `src/app/api/me/**`, `mobile/**/auth*` | 2, 3 |
| 9 | P0 | **`GET /api/map`** | Returns `MapLayers` for a bbox. No response ever contains rarity, items, Uniques or gem flags. A hex with < 3 distinct players is never in `popular`. | `src/app/api/map/**`, `src/server/hexes*` | 3, 7 |
| 10 | P0 | **Hex visits → popular layer** | Entering a hex posts `{h3}` once per hex per day. After 3 distinct players visit a hex it shows as popular, and after 2 it doesn't. No lat/lng is stored. | `src/app/api/visits/**`, `mobile/**/visits*` | 7, 17 |
| 11 | P0 | **Progression rules** | Pure functions for tier odds, the seeded roll, XP, repeat decay, level and dual title match `Progression`. A fixed seed gives a fixed result. Something already collected in the same hex awards 0. Offline adds +1 tier, capped at legendary. | `src/server/progression*` | 3 |
| 12 | P0 | **AI identify + fallback** | `classifyPhoto` returns a `ClassifyResult` whose ids come only from the given catalogue and Uniques, plus `none`. Gemini is tried first, then Groq on a 429. Under `DEMO_MODE` it serves fixtures. A timeout or error yields a fallback signal. Unsafe content, people as the subject, screens and blank photos give no Local. | `src/server/ai/**` | 3, 4 |
| 13 | P0 | **`POST /api/drops`** | Authenticated and idempotent on `clientId`. It rolls an item from the hex's candidates, applies the offline bonus, updates the profile and returns `DropResult`. The drops row has no h3. Past the daily cap it returns `capped`. | `src/app/api/drops/**`, `src/server/drops*` | 7, 8, 11 |
| 14 | P0 | **`POST /api/finds`** | Authenticated and idempotent on `clientId`. It resolves Unique > species > family and returns `local`, `miss` or `fallback` per the rules. A Unique matches only in its own hex or a neighbouring one. It stores the photo (shared with other finders of that hex by default), updates the profile and emits a `LiveFind`. Request schemas contain no lat/lng. | `src/app/api/finds/**`, `src/server/finds*` | 7, 8, 11, 12 |
| 15 | P0 | **Live finds feed + `/live`** | A find by player A appears on player B's map, and on `/live`, within 5 s via SSE, or via polling `GET /api/finds?since=` when SSE fails. It never includes a photo. `/live` needs no login and shows only `LiveFind` fields. | `src/app/api/live/**`, `src/app/live/**`, `mobile/**/live*` | 14 |
| 16 | P0 | **Pixel map shell** (app) | The app renders the demo area from the bundled low-res raster PMTiles pack (pre-rendered by a pipeline script) with `raster-resampling: "nearest"`, hidden labels, stepped zoom, a player sprite at the current position and the attribution text | `mobile/**/map*`, `pipeline/tiles*` | 2 |
| 17 | P0 | **Fog and overlays** (app) | Entering a hex removes it from the fog and persists that on the phone across restarts. Hint, popular and dead-zone hexes from `MapLayers` are drawn. | `mobile/**/fog*`, `mobile/**/layers*` | 3, 16 |
| 18 | P0 | **Offline-ready + ping** | `/api/ping` returns the exact JSON and is never cached. In airplane mode, the **release APK** cold-starts to a working map, fog, camera and Local models. The badge shows only when the tiles and catalogue are present. | `src/app/api/ping/**`, `mobile/**/offline*` | 1, 16 |
| 19 | P0 | **Simulated walk** (app) | "Simulate walk" follows `tracks/demo-walk.json`, revealing hexes, and logs "simulated position" with no UI marker. Drops and finds made on it are sent with `simulated: true`. | `mobile/**/simwalk*` | 17 |
| 20 | P0 | **Item drops** (app) | Entering a hex for the first time posts a drop, and the item pops on the map with its tier. Offline, the drop is queued as sealed and opens when back online. A hex already entered never posts again. | `mobile/**/drops*` | 13, 17, 18 |
| 21 | P0 | **Camera + save-first queue** (app) | Taking a photo stores an undeveloped item on the phone (clientId, h3, takenAt, offline flag, a JPEG ≤ 1024 px with no EXIF) before any network call. The undeveloped card is visible. | `mobile/**/camera*`, `mobile/**/queue*` | 2, 3, 18 |
| 22 | P0 | **Pixel renderer** (app) | A catalogue model renders through the pixelation pass (low-resolution render, nearest-neighbour upscale, palette, outline) at ≥ 30 fps on the demo phone. The same pass pre-renders each model's card sprite. | `mobile/**/pixel*` | 2, 6 |
| 23 | P0 | **Develop + pop-out** (app) | Queued photos and sealed drops upload on start, connectivity change, resume, every 3 s and "Develop now". On `local`, the flat pop-out shows the Local's model, name, tier colour, place lore, XP gain, any level-up, "+1 <Role>" and a title change. On `miss`, the gentle message. | `mobile/**/develop*`, `mobile/**/popout*` | 14, 21, 22 |
| 24 | P0 | **AR reveal** (app) | On `local`, the camera opens with ARCore and the model appears on the detected surface (or where the judge taps), plays `emerge`, then idles, pixel-rendered. With no ARCore, camera access denied, or no plane after a few seconds, it falls back to #23's pop-out and logs why. | `mobile/**/ar*` | 22, 23 |
| 25 | P1 | **Field journal** (app) | The Pack page has 22 item slots and the Locals page has the whole catalogue, with silhouettes for anything not yet found. Each Local card shows its sprite, name, tier, lore, place lore and place stamp. | `mobile/**/journal*` | 3, 8, 22 |
| 26 | P1 | **Art** (human, `no-tests`) | 22 item icons, the avatar and UI frames in one pixel style from the moodboard | `mobile/assets/**` | 3 |
| 27 | P1 | **Full catalogue** (human, `no-tests` for models) | The P1 rows of the catalogue table: all 22 families, about 10 more species and 5–8 Uniques, valid against `LocalCatalogue`, with the Uniques attached in the pipeline | `mobile/assets/locals/**`, `pipeline/**` | 6 |
| 28 | P1 | **Credits + safety notices** | The credits screen lists every source from `ATTRIBUTION.md` and the tier odds. A one-time safety notice before the first walk, a stronger warning when heading into a hidden-gem or dead-zone hint area, and a notice before the first photo that the Gemini free tier may use photos to improve Google's products. | `mobile/**/credits*` | 5 |
| 29 | P1 | **Deploy + demo phone** (human, `/secure` first) | Vultr VM, Caddy HTTPS on the .tech domain, Auth0 callbacks set, `.env` on the box, `DEMO_MODE` refused. A release APK pointing at it is installed on the demo phone. | — | 8, 15, 18 |
| 30 | P1 | **Shared photos for finders** | After a find in hex X, the player sees other finders' photos of X via short-lived links. A player with no find in X gets 403. "Keep private" hides a photo from everyone else in one tap. | `src/app/api/hexes/**`, `src/app/api/finds/[id]/**`, `mobile/**/photos*` | 14 |
| 31 | P1 | **Finishes** | A find rolls a finish with the `Progression` odds. The pixel pass renders Sepia, Negative and Double Exposure on the same model, and the journal counts a new finish as a new card. | `src/server/progression*`, `mobile/**/pixel*` | 11, 22 |
| 32 | P2 | Items as avatar gear | — | — | 13, 26 |
| 33 | P2 | Quests + regional sets | — | — | 14 |
| 34 | P2 | First-finder marks | — | — | 14, 15 |
| 35 | P2 | Lonely-neighbour hints from crowded-hex Locals | — | — | 9, 14 |

## Team
- **Accounts:** Caden owns Vultr, the domain, the Auth0 tenant, the Google login client, the AI key and the demo phone (Android). Keys are shared privately and live only in `.env`.
- **Roles (to assign):** Ticket lead, Demo owner, server scaffold owner, app scaffold + Android build owner (the gate can't prove native integration, so they build and smoke-test the APK after every merge that touches `mobile/`), AR + pixel renderer owner, pipeline owner, art and catalogue curator (models, lore, Uniques), phone hand-tester. Everyone runs a factory worker.
- **Entire:** enabled by a teammate on a personal machine (`scripts/factory/entire.sh enable`). Everyone with a personal machine runs `enable` + `selftest` after pulling. Factory workers run where Entire is enabled.

## Hand-test early (hours 1–3, on the demo Android phone)
1. ARCore plane detection on the actual demo table surface, and the time to the first plane.
2. The pixel pass in AR: pixel size, frame rate, and shimmer while the phone moves.
3. An airplane-mode cold start: map, fog, camera and Local models all work.
4. The camera round trip: orientation, file size, EXIF stripped.
5. Auth0 Google login on the phone, and the return into the app.
6. GPS fix in airplane mode, indoors and outdoors.
7. AI recognition of the three demo objects under venue lighting.
8. Time from signal returning to a Local standing on the table.
9. Whether Viro's `"pixelated"` effect also pixelates the camera feed, and whether its pixel size can be set.
10. A release APK (R8 on): login, AR and the map all still work.

## Open decisions
- **App stack:** Expo + ViroReact unless the hour-1 spike in #2 fails, in which case Kotlin + SceneView.
- **Name.**
- **Roles.**
- **Offline bonus = +1 tier**, now for both drops and Locals: an assumption standing in for "the rarest gems reveal only offline". Confirm or change.
- **Finishes** (#31): keep the rare film finishes? (Assumption: yes, at P1.)
- **Drops and P1:** once-per-hex is checked on the phone and drops store no h3, so a tampered phone could farm drops up to the daily cap. (Assumption: acceptable for a hackathon.)
- **Catalogue content:** which species and Uniques beyond the demo set, and who writes the lore.
- **Photo retention after the event.**
- **Photos showing people:** people as the main subject give no Local. Should photos that only include people default to private rather than shared? (Assumption: yes.)
