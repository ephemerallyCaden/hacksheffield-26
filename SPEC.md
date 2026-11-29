# [Name TBD]: an RPG map of the paths less trodden

> Status: **draft for team review** (2026-11-28; rebuilt as phases around the simple "!" loop). Devpost closes **2026-11-29 12:00 GMT**.

## One-liner
For anyone who only knows the popular paths, whether locals in a rut or newcomers to a city. Walk somewhere you've never been and the place wakes up. Hold the phone up in AR mode and **"!"** marks float over the things that have a **Local** living in them. Press **Interact** on one and it develops into a creature that pops out of the real object, dropping a badge and, from phase 3, **Waypoints**, the currency you spend on cosmetics in district shops. The rarest Locals hide in the places the internet barely knows about.

**"Off the Grid", three ways:**
1. **Off your personal grid** (phase 1): only a hex you've never entered wakes its Locals, so you have to keep going somewhere new.
2. **Off the popular grid** (phase 2, with popular paths in phase 4): the less documented a place, the rarer its Locals.
3. **Off the network** (phase 2): an interaction made with no signal earns an "Off the Grid" bonus and develops once you're back on the grid.

**Locals.** Every overlooked thing has a Local living in it: the thing itself, come alive. A traffic cone with legs and opinions, a post box that hoards gossip. Why this isn't Pokémon: nothing roams and nothing is thrown or caught. A Local lives in a real object you can touch, and you interact with it in the AR view. There are no battles, evolutions or trades. Every Local is a card stamped with the real place you met it, and rarity is priced by how undocumented that place is, not by a spawn table.

## Build phases
Each phase ends **feature complete**: its demo runs end to end on the demo phone and the gate is green on `main`. Later phases add features without breaking earlier demos (the post-merge demo check). The demo is the last complete phase at the **09:00 feature freeze**. Submission runs from 10:00 to 12:00 (`/submit`).

| Phase | Target | The judge sees (on Caden's Android phone) | Adds |
|---|---|---|---|
| **0: Setup** | now | (nothing yet) | Server scaffold, app scaffold and AR spike, phase-1 contracts, the first creatures, fixtures |
| **1: The loop** | 23:00 | 1. A pixel map; tap "Simulate walk" and the character walks into a new hex. 2. "Something stirs here" → AR mode: "!" marks float over the traffic cone and the plant on the table. 3. Point at the cone and press **Interact**: the snapshot develops, the creature pops out of the cone with a bouncy animation, and loot drops (its family badge). 4. The collection shows it. | Walk, new-place AR, "!" markers, Interact → develop → pop-out, loot, a collection. No login (a device id), no XP, no rarity, no offline. |
| **2: Off the Grid** | 04:00 | As phase 1, then: the map hints at a hidden gem; the judge switches on **airplane mode** there and interacts with the plant (the snapshot saves undeveloped); signal back on → it develops into a **rarer** Local with a glow. | Rarity from how undocumented the hex is, tiers, hidden-gem and dead-zone hints, offline capture and develop-on-return, the release APK, credits and safety, deploy. |
| **3: The RPG** | 08:00 | As phase 2, then: XP fills, a level-up fires, "+1 Engineer", the title changes; the Local says a line about the real place ("Nobody has written about this place yet"); the find pays **Waypoints**, and in the district's shop the judge buys a cosmetic that the character then wears on the map; the field journal shows silhouettes still to find. | XP, levels, classes, titles, place lore, Uniques (cut, #66, #72), the pixel pass in AR, the field journal, the full catalogue. Waypoints (the earned currency), district shops, cosmetics on your character, district completion. |
| **4: Together** | if time | As phase 3, then: the find appears on the live web map on the judge's own phone. | Auth0 login, the live feed and `/live`, popular paths, shared snapshots. |
| **5: Stretch** | — | — | Finishes, quests and regional sets, first-finder marks, lonely-neighbour hints, achievements for sets and distance, full Sheffield tiles, non-Sheffield hexes. |

**How work is split:** the gate can't see native breakage (AR, camera, map, login). App issues (`mobile/`) are done **interactively by a human with Claude and the phone** (`/tdd`). The factory takes the server issues. After every merge that touches `mobile/`, the Android build owner builds the APK and runs the current phase's demo.

## Game rules
- **Hexes** (P1): H3 resolution 9 (~200 m edge). A whole hex is revealed when you enter it, and revealed hexes stay on the phone.
- **A new place wakes up** (P1): entering a hex for the first time shows "Something stirs here". One tap opens AR mode (assumption: a prompt, not automatic, so nobody walks into a road staring at the screen). The hex the walk sets off from is revealed without a stir, and "Simulate walk" pauses at each stir until the next tap (#291).
- **"!" markers** (P1): in AR mode, a "!" floats over each object in view that the on-device detector recognises. In P1 that's the traffic cone and the potted plant, plus Sheffield Cathedral (Gargle) and a river (Grindylow) for the video (see AR → Detection), and more from P3. Detection runs on the phone, so markers also appear offline. Only the detector places a "!": a tap on a blank spot or an undetected object does nothing (decided 2026-11-29 by the art owner).
- **A find** (P1): with a "!" in view, press **Interact** (or tap the "!"). This is **not** taking a photo: it never opens the camera app or a camera screen. The app grabs the current AR view in place (a **snapshot**), and while it develops the server resolves the Local the "!" names: a **species** (a specific pre-made Local: traffic cone, rubber duck, potted plant…) or a **family** (one of the 22 categories below). **Uniques** were planned for P3 (cut, #66, #72).
  - **Trust the detector** (#307; decided 2026-11-29 by the art owner): a "!" the on-device detector placed already names its species (or, for the Cathedral, the church family; #310), so the server resolves that Local straight from the marker and never asks the AI. It develops as fast as its animation and needs no signal to the AI. Tap-to-place is gone, so every "!" is a detected one. No snapshot is ever sent to the AI from a find (#347). With no AI text, the Local's place line is the hex's first sourced fact.
  - **Gentle miss** for a marker that isn't a catalogue species or family id (e.g. a stale `unknown` from an older build's queue; #347): "Nothing stirs here… try something stranger."
  - **Meeting a Local again** (#308; decided 2026-11-29 by the art owner): a Local you've met before, in the same hex or any other, pops out again like a new one. It's never a dead end, and nothing punishes it. The game counts how many times you've met it (`timesMet`, this meeting included) and marks the meeting as a `repeat`.
- **The pop-out** (P1): the creature pops out at the object's "!" spot: it scales up with an overshoot, squashes and stretches, bobs, and turns to face the camera. Models are static, and all the animation is in code. In AR a Local shows at about 25 cm tall, half its model's size (decided 2026-11-29 by the art owner), standing on the floor at its spot, at least 0.4 m from the lens and clear of any other Local.
- **Rewards** (P1 badges, P3 Waypoints): each new Local drops a **family badge** for your first of each family and, from P2, a **place badge** for the first Local in a named place. From P3 it also pays **Waypoints**, the currency (working name; the art owner names it), scaled by the Local's tier and doubled for an Off the Grid find. A repeat meeting of a Local you've already met drops no badge and pays no Waypoints (so one cone can't be farmed for currency). It only adds to that Local's meeting counter, and its XP follows the repeat decay. There are **no loot items**: what you collect is Locals, badges and Waypoints, and you spend Waypoints in district shops (below). *Decided 2026-11-29 (art owner): items removed in favour of the currency and shops.*
- **Rarity** (P2): tiers are rolled on the server, with odds set mostly by how undocumented the hex is and nudged by how uncommon the category is (a ghost sign beats a bench). Any interaction made offline gets +1 tier, capped at legendary. Locals and badges both have tiers, each from its own roll (`Loot.tier`).
  - Every roll uses an injected seed (T2), and the demo seed is fixed. The odds are shown in Credits.
  - Tiers: common = white/grey, uncommon = blue, rare = purple, legendary = orange/yellow. Shown by the border colour of the pop-out card and the journal print, and in AR by a hard-edged halo behind the Local: rare and legendary glow, uncommon has a faint rim, and common has none (#63).
- **Off the Grid** (P2): a snapshot taken with no signal saves **undeveloped**. When signal returns it develops and its Local pops out (in AR on the nearest surface, or the flat pop-out).
- **Hints** (P2): the map shows a faint hidden-gem area and dead-zone hints, never the rarity itself.
- **XP, levels, classes** (P3): XP scales with tier. The same species in a new hex earns less each time, and new families and areas earn the most. 5 explorer roles: Architect, Artist, Naturalist, Engineer, Wanderer. A Local's role comes from its family, and your title combines your two strongest roles (e.g. "Naturalist-Architect").
- **Place lore** (P3): the pipeline gives each hex up to 3 short documented facts (Wikipedia, Geograph captions, OSM names). The AI writes the Local's line about the place from those facts only. A hex with no facts gets a line saying nobody has written its story yet.
- **Uniques** (P3; cut, #66, #72): a one-of-a-kind Local tied to one landmark or hidden gem, matched only in its own hex or a neighbouring one, with lore hand-written from real history. They're **unique but not rare**: the tier still comes from documentation, so a famous landmark gives a "common Unique" and the legendary ones live at hidden gems.
- **Field journal** (P3): the whole catalogue, with silhouettes for Locals not yet met, plus your badges. (P1 has a plain collection list.)
- **Economy** (P3; decided 2026-11-29 by the art owner):
  - **Waypoints** are only earned by playing (no real money, ever): by new Locals, more for rarer tiers (from less documented hexes) and double for Off the Grid finds. The amounts live in `Progression`, so the odds page in Credits can show them.
  - **District shops:** the demo area has two districts, the H3 res-7 cells that already serve as the public "area" (P1): `8719420cbffffff` (Weston Park and the Diamond) and `8719420c9ffffff` (the Cathedral). Each has one shop selling 3–5 cosmetics themed to its district. A shop only opens while you are in its district: the phone sends the current res-9 cell with a purchase and the server checks its res-7 parent (only H3 cells, P1). Purchases are idempotent on a client id, like finds.
  - **Cosmetics** have a slot (hat, outfit, accessory), a price and a sprite. Your character wears the equipped ones on the map (and, in P4, next to your finds on the live map). They never change gameplay.
  - **District completion:** the share of a district's res-9 cells you have revealed, computed on the phone from your revealed hexes (they never leave it, P1). A district at 100% shows as **charted** on the map.
- **Social** (P4):
  - A live map, in the app and on the web. Other players see each find's Local, tier, finder and the **res-7 area** (~1.2 km), never the exact hex.
  - Popular paths come from footfall.
  - Snapshots are shared by default with other players who also find that hex, through short-lived links. One tap on "Keep private" hides yours.
- **Safety** (P2): a notice, on one screen when the map first opens before the first walk (#291), says the app can lead you to places without signal, and a stronger warning appears when you head into a hidden-gem or dead-zone hint area.

### Item categories and Local families (locked draft; changing them is its own issue)
Each category is a Local family with one fallback model (P1) and a role (P3).

| Role | Categories |
|---|---|
| Architect | buildings, heritage building, church/chapel, statue/monument, signposts, plaque |
| Artist | street art/mural, public sculpture/mosaic, ornate door/window, independent shopfront, street piano |
| Naturalist | tree, flower/plant (with differentiating specific plants too!), wildlife (like animals), water (river, pond, fountain) |
| Engineer | bridge, industrial relic, old transport, street furniture (post box, lamp, bench) |
| Wanderer | viewpoint, hidden path/steps/alley, oddity |

### Local catalogue (creature design: Caden; catalogue data: Rand)
| Kind | Phase 1 (the demo) | Phase 3 target | Lore |
|---|---|---|---|
| Family | street furniture, oddity, flower/plant | all 22 | one line per family |
| Species | traffic cone, rubber duck, potted plant | about 10 more: post box, bench, lamp post, pigeon, phone box, bollard, bin, bike, drain cover, a Henderson's Relish bottle | fixed species lore (plus a line about the place from P3) |
| Unique (cut, #66, #72) | — | 5–8: Sheffield landmarks (candidates: the Cutting Edge sculpture at Sheaf Square, the Winter Garden, Park Hill, the Cathedral, the Botanical Gardens pavilions) and hidden gems | hand-written from real history, with sources in `ATTRIBUTION.md` |

**Models:** static voxel GLBs, made beforehand (by hand or with image-to-3D, curated by a human), never generated at runtime. Textures use Nearest filtering so they read as pixel art from P1. Card sprites are exported from the modelling tool. The catalogue shipped in the app has names, lore and models but **no locations**. Where each Unique lives was to be server-only, in `HexInfo` (Uniques cut, #66, #72).

## AR
- **AR mode** (P1): `ViroARSceneNavigator` with `depthEnabled={false}` (#365): turning depth on reconfigured ARCore at start, where a camera error on the S24 led to an out-of-memory abort.
- **Detection:** `<ViroObjectDetector>` from `@reactvision/react-viro` (3.3.0), with `@reactvision/react-viro-onnx` providing the ONNX inference engine, running a hybrid YOLOE-26n model (#228, #310, #327) with 36 classes: the traffic cone and the potted plant each as a visual prompt (the demo props) plus a text prompt, so real road cones count too; `church` (text, plus a visual prompt from 17 CC photos of Sheffield Cathedral) and `heritage building`, which both place Gargle's "!" (the church family); `river` for the Grindylow; and 28 general text classes (building, door, bench…) that map to nothing. Same-named classes count as one species. Rubber duck is out of the model, because it scored the cone itself, so the demo table has no duck. It's bundled as `assets/models/<name>.onnx` in the APK (#173) and set with the `model` prop (`yoloe-26n-demo`, `mode="prompt-free"`), with `maxFPS={5}` and `confidenceThreshold={0.25}`. Recipe: `tools/detector/`.
  - It reads the AR session's own camera feed, so there's no second camera session (another camera library would conflict with ARCore).
  - It only sees the central ~55–60% of the vertical view, and runs on arm64 phones only.
  - On Android it reports a screen bounding box in dp, not a world position.
- **Placing a "!":**
  - A detection counts only at or above its species' floor (the cone 0.25, the plant 0.35, the Cathedral 0.25, the river 0.3; other classes never count) and with its box centre in the middle 0.2–0.8 of the camera frame's width, since orange chairs at the edge of the view score as a cone. Both are `MARKER_CANDIDATES` in `mobile/src/ar/markers.ts`.
  - A label gets a marker only after it counts in 3 of the last 5 detections.
  - Hit-test the box's **bottom-centre** (where the object meets the table) with `performARHitTestWithPoint`. It takes physical pixels, so multiply the dp coordinates by `PixelRatio.get()`. A ray through the centre of a small object usually hits the table behind it.
  - Place one billboard "!" about 0.15 m above that point, as a direct child of `ViroARScene`, which anchors it. Then lock it, because hit results expire after 30 s.
  - Remove a "!" once its species hasn't counted for 10 detections in a row (2 s, `MARKER_EXPIRY_EVENTS`; #310), since the object is gone or was a false positive; 3-of-5 can place it again later. A "!" whose find is in progress stays, and a species whose Local has popped out gets no new "!" in that session.
  - A thin rounded box in the "!"'s colour outlines each object with a "!" until its species has gone 1 s unseen, and hides with the markers for the grab (#306).
- **Interact (the snapshot):** an on-screen **Interact** button in the AR view, enabled while a "!" is in view (tapping a "!" works too). It **never** opens the system camera app, an image picker or a separate camera screen; the player keeps moving the phone around in AR. It hides the markers, then calls `takeScreenshot`, which copies the composited view (camera feed plus anything rendered), so the markers would otherwise appear in the snapshot. The snapshot is resized to 1024 px and saved to the queue. The marker's anchor is remembered, and the creature pops out there.
- **Shake to develop** (#289): each shake over 1.8 g steps the print towards full; once the server has answered, a few shakes finish it, or it finishes by itself 2.5 s later.
- **Feel** (#288): each beat of a find plays a haptic and a sound synthesized by `tools/sfx/`: a tick when a "!" enables Interact, a click on Interact, a thump as the print resolves, a squeak at the pop-out's overshoot and a bump on landing (spatial in AR), and a plink per loot line. Each shake is a haptic tick only.
- **Pixel look:** P1 gets it from voxel models with Nearest-filtered textures. P3 adds Viro's built-in `"pixelated"` post-process effect (`postProcessEffects`), GLSL `shaderModifiers` for a limited palette, and an outline. Unknown: whether the effect also pixelates the camera feed, and whether its pixel size can be set.
- **Fallback (C2):** no ARCore, camera access denied, or no surface after a few seconds → the flat pop-out with the same model. Logged, with no UI marker.

## Screens / surfaces
- **Map** (P1): pixel map of the demo area, revealed hexes, the player sprite, "Simulate walk", the AR button. From P2: hints, tier colours and the offline-ready badge. From P4: other players' finds and popular paths.
- **AR mode** (P1): the live AR view with "!" markers and the **Interact** button (no camera app, no shutter).
- **Develop / pop-out** (P1): the develop animation, the pop-out, the loot reveal. From P2: undeveloped cards and "Develop now". From P3: XP, level-up and class progress.
- **Collection** (P1) → **Field journal** (P3).
- **Profile header** (P3): level, XP bar, dual title, Waypoints balance.
- **Shop** (P3): the district's shop while you are in it: its cosmetics, prices, buy, equip.
- **Credits** (P2): attribution for every data source and the tier odds.
- **Login** (P4): Auth0 (Google; email one-time code as backup). Before that, the app uses a device id.
- **Live web map** (P4, `/live`, read-only, no login): everyone's finds, for the judges' own phones and the projector.

## Architecture
Two parts in one repo:
- **App** (`mobile/`): a native Android app, sideloaded as an APK. The judges play on Caden's phone. **Stack (decided from the scout report, pending the hour-1 spike in #2): Expo + ViroReact + Skia (the hand-drawn hex map, #16), in TypeScript.** It imports the repo's Zod `contracts/` and `h3-js` directly, and its pure logic runs under the existing Vitest gate. **Fallback** if the spike fails: Kotlin/Compose + SceneView + MapLibre Android. Unity was rejected (no map stack, a poor fit with the gate), and so was Godot (no maintained ARCore plugin). It lives in `mobile/`, not `app/`, because a root `app/` folder would take over from Next.js's `src/app`.
- **Server:** the Next.js 16 app (App Router, TypeScript ~6.0; the scaffold in PR #4) is the API backend and serves `/live` (P4). It runs on Vercel at `https://off-the-grid-xi.vercel.app`, with a Vultr VM behind Caddy as the fallback (P2, `docs/deploy.md`). Phase 1 runs against a laptop over USB with `adb reverse`.
```
app (map, hexes, ViroReact AR, "!" markers, on-device queue, bundled map + models) → Next.js route handlers → Tiger Cloud Postgres
P1 app → POST /api/finds { clientId, h3, takenAt, simulated, marker, snapshot } → device id + shared secret (C6)
           → a species or family marker (detector-placed "!") is trusted as that Local, no AI call (#307, #310);
             any other marker, which the app no longer sends (#19), is a miss, never sent to the AI (#347)
           → loot roll → finds + loot, snapshot saved privately
P1 app → GET  /api/me                        → profile: Locals and loot (P3: XP, level, title, role counts, Waypoints, owned and equipped cosmetics)
P1 "!" detection: on the phone (ViroObjectDetector + YOLOE, offline), no server call
P2 app → GET  /api/ping                      → { ok: "pong" } (never cached; the online check)
P2 app → GET  /api/map?bbox                  → hint hexes, dead-zone hints (P4: popular hexes); never rarity, items, Uniques or gem flags
P2 /api/finds adds: offline flag, hex lookup, tier roll, place badge
P3 /api/finds adds: place facts in the AI request (Uniques cut, #66, #72), XP, level, title, Waypoints (#231)
P3 app → GET  /api/shop?h3                   → the shop of that res-9 cell's res-7 district: cosmetics, prices, which are owned; 404 if none (#233)
P3 app → POST /api/purchases { clientId, cosmeticId, h3 } → bought | owned | too-poor | wrong-district + new balance; device id + shared secret (C6), idempotent on clientId (#233)
P3 app → PUT  /api/me/equipped               → wear an owned cosmetic in its slot (409 if not owned); device id + shared secret (#233)
   app → GET  /api/leaderboard               → players ranked by XP, with level, title, Locals met and res-7 areas explored; device id + shared secret (#370)
   app → GET  /api/players/:playerId         → a player's public profile: Locals met, badges and res-7 areas, never a device id or res-9 hex (P1, #370)
P4 app → POST /api/visits { h3 }             → hex_visits (day, h3, daily-salted player hash): no lat/lng ever
P4 app → GET  /api/live (SSE) and GET /api/finds?since= (polling fallback) → live finds feed (res-7 area)
P4 app → GET  /api/hexes/:h3/snapshots ; PATCH /api/finds/:id { private }   → shared snapshots, "Keep private"
P4 browser → GET /live                       → read-only live map (LiveFind only)
P2 pipeline (DuckDB SQL, run by a human) → Geograph + Overture + Wikipedia + Kontur + OSM + OpenCellID → data/hexes.json (server-only, gitignored) + fixtures/rarity/sample.v1.json
```
**Stack versions (checked 2026-11-28):**
- Server: Next.js 16.4.6, React 19.3.1, TypeScript ~6.0 (7.x conflicts with typescript-eslint 8.74).
- Tests: Vitest 5.1.2, Playwright 1.65.1 (`/live` only).
- Auth (P4): `@auth0/nextjs-auth0` 4.33.0 for the `/live` cookie session, plus `@auth0/auth0-api-js` 1.7.0 (`new ApiClient({domain, audience}).verifyAccessToken({accessToken})`, which checks iss, aud and exp against the JWKS) for the app's bearer tokens. A single `getPlayer(req)` tries the bearer token first, then the session, then (until P4) the device id. In Auth0, set up a Native application and an API (its identifier is the `audience`). Without an audience, Auth0 issues an opaque token that the API can't verify.
- Web map (`/live`): `maplibre-gl` 6.20.0, `pmtiles` 4.5.0, `@protomaps/basemaps` 5.7.2, `h3-js` 4.5.0.
- Database: `postgres` 4.1.1.
- App:
  - Expo SDK 58.1.0 (React Native 0.88.1).
  - `@reactvision/react-viro` 3.3.0. It's hard-pinned to `expo >=58 <59` and `react-native >=0.88 <0.89`, released 2026-11-27 after 11 releases since September, and bundles ARCore 1.43.0.
  - `@shopify/react-native-skia` 2.14.0 draws the hex map (#16).
  - `react-native-auth0` 6.2.1 (P4; an Expo plugin, New Architecture only, so it needs a dev client). It calls `authorize({audience, scope: "openid profile email offline_access"})`, and `offline_access` lets queued uploads refresh the token when signal returns.
  - `@reactvision/react-viro-onnx` 1.1.0 (ONNX Runtime on the NNAPI accelerator at FP16, with a CPU fallback; R8 rules ship since 1.0.3). The YOLOE model is exported with `scripts/export_text_model.py` (from the package; needs `pip install ultralytics` and torch). ML Kit and `react-native-fast-tflite` were rejected: both need a separate frame source and neither is verified on Expo 58.
  - Snapshots come from Viro's `takeScreenshot` inside the AR scene. There's no camera library, image picker or camera intent: `expo-camera` and `expo-image-picker` aren't used (P2). `expo-image-manipulator` 58.0.16 resizes them (and its re-encode drops EXIF), `expo-sqlite` 58.0.18 (the queue), `expo-file-system` 58.0.15, `@react-native-community/netinfo` 12.0.1 (Interact's online check, #60), and `h3-js` 4.5.0 (asm.js; expected to run on Hermes).
  - Fallback stack: `io.github.sceneview:arsceneview` 4.76.0 (needs compileSdk 37, AGP 9.4 and Kotlin 2.3; the dev machine has only android-36 installed), `org.maplibre.gl:android-sdk` 13.8.0, `com.uber:h3` 4.5.1, Auth0.Android 4.3.1 and CameraX 1.7.0.

**Map rendering:**
- **P1:** a hand-drawn hex board drawn with Skia (`mobile/src/map/`), not a map library. `npm run map:demo` (`tools/map/`) builds its pack in `mobile/assets/map/`: the tile atlas (`tiles.png`/`.json`), the demo area's real H3 res-9 cells laid out as a board (`demo-board.json`), and that board fully revealed (`demo-board.png`, for review). The app draws every hex's tile from the atlas in one Skia `Atlas` call with nearest-neighbour sampling: revealed hexes show their ground and props, the rest are fog, and the player's hex glows. From P2, hint and dead-zone hexes get a faint wash.
- **Style:** a whole-pixel zoom of about 5 hex columns across the screen, the camera follows the player and the board pans by drag, no rotate or pitch. The only text on the board is each district's name and how much of it is explored.
- **P5:** pre-rendered low-resolution raster PMTiles of all of Sheffield. MapLibre React Native has no `pixelRatio` prop, so the web trick doesn't carry over.
- **`/live` web map:** MapLibre with `pixelRatio: 0.25` and CSS `image-rendering: pixelated`.

**Rarity pipeline (P2; decided from the scout reports):**
- Inputs: Geograph photos, Overture places and Wikipedia articles per hex. Wikimedia Commons is excluded because 75–95% of its Sheffield photos are Geograph copies.
- Scoring: each input is log-normalised against its p99. The score is smoothed over neighbouring hexes, then percentile-ranked within Kontur population terciles.
- Footfall (P4): counts as one more documentation source (weight 0.2, k = 3), and can lower a hex by at most one tier.
- Hidden gems: rarity ≥ 90, at least 50 m of walkable way, not water, spaced ~1 km apart. The hint is an offset disk, so it never centres on the gem.
- Dead-zone hints: hexes far from any OpenCellID mast, plus 10–20 hand-picked valley hexes. They are hints only; the phone decides offline (Offline mechanics).
- Place names (P2) and place facts (P3): up to 3 short facts per hex with their source. Uniques were to be attached to their hexes here (cut, #66, #72).
- Scope: the demo area (~300 hexes) first, then Sheffield. Any other hex gets a default rarity and no facts.

**AI provider (decided: free chain):** behind one server-only interface, `classifySnapshot(snapshot, {catalogue, marker, placeFacts?}) → ClassifyResult`. The find path never calls it: a detector-placed "!" names its Local (#307, #310), and any other marker, which the app no longer sends (#19), is a miss (#347). The client stays for the place line (P3). The chain is:
1. **Gemini free tier:** `gemini-3.5-flash-lite` via `@google/genai` 3.6.1 with `ai.interactions.create` (not the legacy `generateContent`). This is the primary path and the one named for the Gemini prize.
2. **Groq** on a 429: `qwen/qwen3.8-27b` via `groq-sdk` 1.6.0 (OpenAI-compatible, `strict` json_schema, free tier ~30 RPM / 8K TPM, about 3 snapshots/min).
3. If both fail or time out, the snapshot stays **developing** and the app retries.

The species (and from P3, Unique; cut, #66) enums are built per request with `"none"` listed first, and the model must give a short `evidence` string. Expect false positives (picking a species when none is right). The Gemini free tier may use snapshots to improve Google's products, but no find from the app reaches it any more (#307, #19), so there's no notice before the first Interact. Keys: `GEMINI_API_KEY`, `GROQ_API_KEY`, both server-only.

**Offline mechanics (P2):**
- A snapshot that can't be sent is saved to the on-device queue: a 1024 px JPEG with EXIF stripped, with its offline flag.
- Online check: since #60 (PR #423), Interact asks NetInfo first. With no internet the snapshot is queued at once; otherwise it's uploaded, and no answer within 20 s queues it too. It's `offline: true` only if no attempt reached the server. The queue checks the `/api/ping` probe (4 s timeout) before each flush.
- Uploads are tried on app start, on a connectivity change, on app resume, every 3 s while the queue isn't empty, and from the "Develop now" button. The client generates each find's id, which makes retries idempotent.
- **The demo build is a release APK with the JS, the map and the models bundled in.** A debug dev client loads its JS from Metro, so it dies in airplane mode. Release builds on Expo 58 turn on R8 shrinking, so test the release build early.
- The P2+ demo runs on the phone's **mobile data with Wi-Fi off**, against the deployed server. `adb reverse` over USB would keep working in airplane mode and break the offline beat.

**Simulated walk** (P1): it follows only the fixed demo track. Finds made on it are tagged `simulated`, and it logs "simulated position". No UI marker (C2).

**Identity and demo mode:**
- P1–P3: a random device id plus a shared-secret header on every write (C6). The secret is extractable from the APK, which is accepted until P4.
- P4: Auth0, and the device player is linked to the account.
- The fixture login and `DEMO_MODE=fixtures` exist only when the server is bound to 127.0.0.1, and the server refuses to start with `DEMO_MODE` on any other bind.

## Contracts
Zod schemas in `contracts/`, each with a test that validates its fixtures (C3). Changing one is its own issue, and each phase's additions are one issue at the start of that phase. If the app isn't TypeScript, its types are generated from the schemas' JSON Schema export, never written by hand.

| Phase | Contract | Fields | Used by |
|---|---|---|---|
| 1 | `ItemCategory` | the 22 categories above (enum); from P3 also the map from each category to its `Role` | #4, #7, #8, #24 |
| 1 | `LocalCatalogue` (ships in the app) | `{id, name, kind: family \| species \| unique, family: ItemCategory, model, sprite, lore (≤ 40 words), matchHint (≤ 12 words, for the AI)}[]` (no loot lists: Rewards). Exactly one `family` entry per category; **no locations**. | #4, #7–#9, #11–#13, #28 |
| 1 | `Marker` (app-only) | `label` (a catalogue species or family id), `confidence`, the screen bounding box (dp) as the detector emits it, `anchor` (the world position from the hit test), `source: detected` (tap-to-place removed, #347) | #5, #11, #12 |
| 1 | `Loot` | `{kind: badge, id, name}`, badges only (no loot items: Rewards); P2 adds `tier` | #8, #9, #12, #13 |
| 1 | `FindRequest` | `clientId` (uuid), `h3`, `takenAt` (ISO), `simulated: boolean`, `marker` (label: a catalogue species or family id only, #347), `snapshot` (multipart JPEG ≤ 1 MB, the AR-view grab); P2 adds `offline: boolean` | #9, #12, #19 |
| 1 | `FindResult` | `status: local \| miss \| developing` (a repeat meeting is `local` with `timesMet` and `repeat: true`, #308), `local?: {localId, kind, name, stamp: {date, gridRef}, loot: Loot[]}`; P2 adds `tier` and `stamp.place`; P3 adds `waypoints` (earned by this find), `placeLore`, `xpGained`, `totalXp`, `level`, `levelUp`, `role`, `roleCount`, `title`, `titleChanged` | #9, #12, #18, #26 |
| 1 | `ClassifyResult` (server-only) | `object` (≤ 4 words), `speciesId: <candidate> \| "none"`, `family: ItemCategory \| "none"`, `confidence` (UX only, never a gate), `evidence` (short), `provider: gemini \| groq`, `isScreen`, `contentFlag: ok \| people \| unsafe`; P3 adds `placeLore` (≤ 20 words, from the given facts only; `uniqueId` cut with Uniques, #66) | #5, #7, #9, #25 |
| 1 | `PlayerProfile` | `id`, `displayName`, `locals[]` (each with the `tier` it was first met at, `timesMet` (#308) and, from P3, its `placeLore`), `loot[]`; P3 adds `xp`, `level`, `title`, `roleCounts`, `waypoints` (balance), `cosmetics` (owned ids), `equipped` (slot → id) | #13, #26, #29 |
| 2 | `Tier` | `common \| uncommon \| rare \| legendary`, plus its border colour | #16, #18, #26 |
| 2 | `HexInfo` (server-only) | `h3`, `rarity` (0–100), `tier`, `items: ItemCategory[]` (2–6), `placeName`, `gem: boolean`, `deadZoneHint: boolean`; P3 adds `placeFacts: {text, source}[]` (0–3; `uniques: LocalId[]` cut with Uniques, #66) | #15–#17, #25 |
| 2 | `MapLayers` | `hints: string[]` (h3), `deadZones: string[]`; P4 adds `popular: {h3, players}[]` (players ≥ 3) | #17, #18, #31 |
| 2 | `Progression` | tier odds by rarity band, the category nudge (−1, 0 or +1), offline +1; P3 adds XP per tier, repeat decay, level thresholds and Waypoints per tier (plus the Off the Grid multiplier) | #16, #24 |
| 3 | `District` | `{h3: res-7 cell, name, shopId}` | economy |
| 3 | `Cosmetic` | `{id, name, slot: hat \| outfit \| accessory, district: res-7 cell, price, sprite}` | economy |
| 3 | `PurchaseRequest` / `PurchaseResult` | request `{clientId, cosmeticId, h3}` (res-9; no lat/lng); result `status: bought \| owned \| too-poor \| wrong-district`, `waypoints` (new balance), `cosmetics` | economy |
| 4 | `LiveFind` | `finderName`, `localId`, `tier`, `area` (the res-7 parent hex), `at` (never the snapshot) | #30 |
| 4 | `HexSnapshots` | `{findId, finderName, takenAt, url}[]`, where `url` is a short-lived link; never includes snapshots kept private | #32 |

**Fixtures to record first** (`fixtures/`, human-run; the AI fixtures by Rand with her own keys in her `.env`):
- `ai/{gemini,groq}/*.json` (P1): real classify responses from **both** providers for the three demo objects (species), a door (family), a snapshot of a screen and a blank wall (`none`), plus a hand-written error fixture labelled synthetic.
- `detect/*.json` (P1): real `ViroObjectDetector` events recorded on the demo phone for the table scene with the three objects.
- `tracks/demo-walk.json` (P1): the simulated-walk track ending in the demo hex.
- `rarity/sample.v1.json` (P2): the demo area, about 300 hexes.
- `auth0/` (P4): one real login from the app (token response, scrubbed) and the API's verification of it.

## Project rules (candidates for AGENTS.md → P)
- **P1, location privacy:**
  - Never store a player's latitude, longitude or trail on the server. The phone sends H3 cells only, and a player's revealed hexes stay on their phone.
  - A find stores its hex, but other players only ever see its res-7 area.
  - Footfall is stored as (day, h3, daily-salted player hash), and the popular layer shows only hexes with ≥ 3 distinct players.
  - *Checked by:* contract tests (no lat/lng fields in any request schema, no res-9 hex in `LiveFind`) and a route test that a hex with 2 players isn't returned.
- **P2, Interact, never the camera app:** a find grabs the AR view in place with `takeScreenshot`. No code opens the system camera app, an image picker or a camera screen, and `mobile/` doesn't depend on `expo-camera`, `expo-image-picker` or `react-native-vision-camera`. *Checked by:* reviewer, and a follow-up `no-restricted-imports` lint rule in `mobile/` (V5).

## Out of scope
Battles, evolution, trading, and throwing anything to catch a creature (Locals live in real objects you interact with in AR, which keeps us clear of Pokémon's mechanics and patents); opening the system camera app, an image picker or a separate camera screen (Interact grabs the AR view in place, P2); creature art or animation clips generated at runtime (models are static and animated in code); items dropping when you enter a hex (loot comes with Locals); an iOS app or app-store publishing (Android only, sideloaded); playing in a web browser (the web shows only the live map); real-money purchases or paid pulls (the Waypoints currency is only earned by playing); voice; Solana; any data source that needs scraping (Strava, Google Popular Times); Ofcom coverage data.

## Issue list
Each issue is a vertical slice of ≤ 45 agent-minutes, except the interactive setup issues. **Mode:** `factory` = a headless worker; `interactive` = a human with Claude and the phone; `human` = content or accounts. App paths are inside `mobile/`.

| # | Phase | Mode | Issue | Outcome / acceptance criteria | Likely files | Blocked by |
|---|---|---|---|---|---|---|
| 1 | 0 | interactive | **Server scaffold** (PR #4) | A Next.js 16 app with a server/client import-boundary lint rule (C1); lint, typecheck and one passing Vitest test; `DEMO_MODE=fixtures` wiring; a Playwright smoke test; a `contracts/` fixture-test harness; dev bound to 127.0.0.1; `factory.config` filled in; `gate.sh --no-red` passing; CI green; `.env.example` placeholders renamed | everything at the root | — |
| 2 | 0 | interactive | **App scaffold + AR spike** (Aweseome245) | **Hour-1 spike first:** on the demo phone, a static GLB on a detected surface with a code pop animation; if it fails, switch to the Kotlin fallback. Then the Expo app in `mobile/` builds a dev-client APK. Lint, typecheck and one unit test run in the factory gate headlessly: `FACTORY_DEP_DIRS` includes `mobile/node_modules`, the root Vitest config picks up `mobile/src/**/*.test.ts` (logic modules don't import `react-native`), and the build step is `cd mobile && npx expo export -p android`. `android/` is generated and gitignored. Camera, location and ARCore permissions; `adb reverse` to the 127.0.0.1 server. | `mobile/**`, `factory.config` | 1 |
| 3 | 0 | factory | **Phase-1 contracts** | The phase-1 rows of the contracts table exist, with fixtures and a passing validation test. `ItemCategory` has exactly 22 categories, and the catalogue has exactly one family entry per category and no locations. `Marker` follows the detection research. | `contracts/**`, `fixtures/**` | 1 |
| 4 | 0 | human | **Catalogue v1 + models** (`no-tests`) | The phase-1 rows of the catalogue table: 3 species and 3 families as static voxel GLBs with Nearest-filtered textures, names, lore, match hints, and each family's badge icon. Valid against `LocalCatalogue`. **First (20–30 min, Python + torch):** the YOLOE `.onnx` exported with exactly the species names as classes and bundled in the Android assets. | `mobile/assets/**`, `mobile/android-assets/**` | 3 |
| 5 | 0 | human | **Record fixtures** (Rand, her own Gemini + Groq keys) | The phase-1 fixtures above, committed and validated by #3's tests | `fixtures/**` | 3, 4 |
| 6 | 1 | factory | **Database schema v1** | Migrations for players (device id), finds (with h3), loot. Tests run without a network (PGlite or Docker, the agent's choice). | `src/server/db/**`, `migrations/**` | 1, 3 |
| 7 | 1 | factory | **AI identify** | `classifySnapshot` returns a `ClassifyResult` whose ids come only from the given catalogue, plus `none`. Gemini is tried first, then Groq on a 429. Under `DEMO_MODE` it serves fixtures. A timeout or error returns a developing signal, never a guess. Screens, blank snapshots, people as the subject and unsafe content give no Local. | `src/server/ai/**` | 3, 5 |
| 8 | 1 | factory | **Loot table** | A pure function: a new Local drops a family badge (first of each family), and no loot items (Rewards). | `src/server/loot*` | 3 |
| 9 | 1 | factory | **`POST /api/finds` v1** | Requires the device id and shared secret (401 without), and is idempotent on `clientId`. It resolves species > family and returns `local` with loot, `miss` or `developing`; a repeat meeting is `local` with `timesMet` (#308). The snapshot is stored privately. Request schemas contain no lat/lng. | `src/app/api/finds/**`, `src/server/finds*` | 6, 7, 8 |
| 10 | 1 | interactive | **Map + walk** | The demo-area hex board drawn with Skia (see Map rendering), the player sprite and the revealed hexes, with fog over the rest. Real GPS, or "Simulate walk" along `tracks/demo-walk.json` (logs "simulated position", no UI marker). Revealed hexes persist on the phone across restarts. | `mobile/**/map*`, `mobile/**/walk*` | 2 |
| 11 | 1 | interactive | **New place → AR + "!"** | Entering a never-entered hex shows "Something stirs here", and a tap opens AR mode. A "!" floats over each detected species in view (the traffic cone and the plant on the demo table): `ViroObjectDetector`, then 3-of-5 debounce, then a bottom-centre hit test, then an anchored billboard (see AR). Only the detector places a "!"; tap-to-place is gone (#19). The markers work in airplane mode. | `mobile/**/ar*`, `mobile/**/markers*` | 2, 4, 10 |
| 12 | 1 | interactive | **Interact → develop → pop-out + loot** | The AR view's **Interact** button (enabled while a "!" is in view; tapping a "!" works too) hides the markers, grabs a `takeScreenshot` snapshot in place and posts it with the marker's label. It never opens the camera app or a camera screen (P2). The develop animation plays while it waits. On `local`, the creature pops out at the "!" anchor (overshoot, squash and stretch, bob, turn to camera), then the loot drops in. On `developing`, "Still developing…" and a retry. On `miss`, the gentle message. A repeat meeting pops out like a new one, with "Met ×N" on its card (#305, #308). Without ARCore, the flat pop-out. | `mobile/**/develop*`, `mobile/**/popout*` | 9, 11 |
| 13 | 1 | interactive | **Collection + `GET /api/me`** | `/api/me` returns `PlayerProfile` for the device and 401 without one. The collection lists each met Local (name, family, date, grid reference) and all badges. | `src/app/api/me/**`, `mobile/**/collection*` | 9 |
| 14 | 2 | factory | **Phase-2 contracts** | The phase-2 rows and additions in the contracts table, with fixtures and tests | `contracts/**`, `fixtures/**` | 3 |
| 15 | 2 | human | **Rarity data, demo area** (Rand, with Claude: downloads, visual check) | `data/hexes.json` (gitignored) and `fixtures/rarity/sample.v1.json` for ~300 demo-area hexes, valid against `HexInfo`, built with the pipeline above. The demo track passes a hidden gem. `ATTRIBUTION.md` lists every source. | `pipeline/**`, `fixtures/rarity/**`, `ATTRIBUTION.md` | 14 |
| 16 | 2 | factory | **Tier rolls** | A seeded roll from the rarity-band odds, the category nudge and offline +1, capped at legendary. Locals and badges get tiers, and finds get a place badge. A fixed seed gives a fixed tier. | `src/server/progression*`, `src/server/finds*` | 14 |
| 17 | 2 | factory | **`GET /api/map`** | Returns `MapLayers` for a bbox. No response ever contains rarity, items, Uniques or gem flags. | `src/app/api/map/**`, `src/server/hexes*` | 14, 15 |
| 18 | 2 | interactive | **Tiers + hints on the phone** | Hidden-gem and dead-zone hints on the map. The tier colour and glow show on the Local in AR, in the pop-out and in the collection. | `mobile/**` | 16, 17 |
| 19 | 2 | interactive | **Offline capture + develop on return** | `/api/ping` returns the exact JSON and is never cached. A snapshot with no internet (NetInfo) or no answer in 20 s saves to the on-device queue (#60). With no signal the card stays undeveloped, and it develops on start, connectivity change, resume, every 3 s and "Develop now". "!" markers still show offline. | `src/app/api/ping/**`, `mobile/**/queue*`, `mobile/**/develop*` | 12, 14 |
| 20 | 2 | interactive | **Release APK + offline-ready** | A release APK (R8 on) with the JS, map and models bundled. It cold-starts in airplane mode to a working map, AR and camera. The offline-ready badge shows only when all of these are present. | `mobile/**` | 19 |
| 21 | 2 | interactive | **Credits + safety notices** | Credits list every source from `ATTRIBUTION.md` and the tier odds. A one-time safety notice on one screen before the first walk (#291) and a stronger warning near hidden-gem or dead-zone hints; the Gemini notice was removed with tap-to-place (#19). | `mobile/**/credits*` | 15 |
| 22 | 2 | human | **Deploy** (`/secure` first) | Vultr VM, Caddy HTTPS on the .tech domain, `.env` on the box (Rand adds her AI keys to it herself), `DEMO_MODE` refused. The release APK points at it, and the demo runs on mobile data with Wi-Fi off. | — | 9, 20 |
| 23 | 3 | factory | **Phase-3 contracts** | The phase-3 additions in the contracts table, with fixtures and tests | `contracts/**`, `fixtures/**` | 14 |
| 24 | 3 | factory | **Progression** | Pure functions for XP per tier, repeat decay, levels and the dual title match `Progression`. | `src/server/progression*` | 23 |
| 25 | 3 | factory | **Place lore + Uniques** (Uniques cut, #66, #72) | The pipeline adds place facts and Uniques to `HexInfo`. The AI's place line uses only the given facts, and a hex with none gets the "nobody has written its story yet" line. A Unique matches only in its own hex or a neighbour. | `src/server/**`, `pipeline/**` | 15, 23 |
| 26 | 3 | interactive | **Level-up + field journal** | After the pop-out: the XP gain, any level-up, "+1 <Role>" and a title change. The field journal shows the whole catalogue with silhouettes, plus each card's tier, lore, place line and stamp. | `mobile/**` | 24, 25 |
| 27 | 3 | interactive | **Pixel pass in AR** | Viro's `"pixelated"` effect plus a palette and outline on Locals in AR, at ≥ 30 fps on the demo phone. If it can't, keep the P1 baked look and log why. | `mobile/**/pixel*` | 12 |
| 28 | 3 | human | **Full catalogue** (`no-tests` for models) | The phase-3 rows of the catalogue table, valid against `LocalCatalogue`, with Uniques attached in the pipeline (cut, #66, #72) | `mobile/assets/**`, `pipeline/**` | 4 |
| 29 | 4 | interactive | **Auth0 login** | Google login in the app with the API audience and `offline_access`. The API verifies the bearer token with `@auth0/auth0-api-js`, and the device player links to the account. The fixture login rule above holds. | `src/server/auth*`, `mobile/**/auth*` | 22 |
| 30 | 4 | factory | **Live finds + `/live`** | A find by player A shows on player B's map and on `/live` within 5 s, via SSE or polling `GET /api/finds?since=`. Others see only the res-7 area and never a snapshot. `/live` needs no login. | `src/app/api/live/**`, `src/app/live/**`, `mobile/**/live*` | 9 |
| 31 | 4 | factory | **Footfall → popular paths** | Entering a hex posts `{h3}` once per hex per day. After 3 distinct players visit a hex it shows as popular, and after 2 it doesn't. No lat/lng is stored. | `src/app/api/visits/**`, `mobile/**/visits*` | 6, 17 |
| 32 | 4 | factory | **Shared snapshots for finders** | After a find in hex X, the player sees other finders' snapshots of X via short-lived links. A player with no find in X gets 403. "Keep private" hides a snapshot from everyone else in one tap. | `src/app/api/hexes/**`, `src/app/api/finds/[id]/**`, `mobile/**/snapshots*` | 9, 29 |

Phase 5 issues are filed only once phase 4 is green.

## Team
- **Accounts:** Caden owns Vultr, the domain, the Auth0 tenant, the Google login client and the demo phone (Android). **Rand owns AI and data**: her own Gemini and Groq accounts and keys (`GEMINI_API_KEY`, `GROQ_API_KEY`), the AI fixtures, the AI identify work and the rarity pipeline. Keys are never shared in chat or committed; each owner puts theirs in `.env` themselves, including on the VM.
- **Roles:**
  - **Caden: frontend + design.** The look of every screen (UI style, HUD, the develop and pop-out animation design), the design of every creature (models and look) and the pixel map + walk (#16 in GitHub). He designs the collection; Haris builds it. No AR or Android plumbing, so he isn't pulled off design.
  - **Aweseome245: AR + Android technical owner.** The AR spike, the app scaffold, detector events, the "!" markers and Interact, including the pop-out mechanics built to Caden's designs (#6, #9, #14, #19, #20). Also the Android build owner: builds and runs the APK after every merge that touches `mobile/`. Uses Caden's phone (the demo phone) while building.
  - **Rand: AI + data.** Contracts, the YOLOE export, the AI fixtures, AI identify, catalogue data and the rarity pipeline. Also **content** (Local names, lore, loot names; Caden approves the tone) and **Ticket lead until 02:00**.
  - **Haris-Sul: server + demo.** The database, `POST /api/finds` and `GET /api/me` (#11, #18, #17), the gate wiring for `mobile/`, the demo map image, props and the collection screen (#21, built to Caden's design system). Also **Demo owner** (2-hourly demo checks, deploy, `/secure`), the **pitch and submission**, and **Ticket lead from 02:00**.
  - Everyone runs a factory worker on their own machine, logged into `gh` as themselves. A worker claims only `ready` issues that are assigned to its user (or unassigned), so every factory issue has an owner.
- **Entire:** enabled by a teammate on a personal machine (`scripts/factory/entire.sh enable`). Everyone with a personal machine runs `enable` + `selftest` after pulling. Factory workers run where Entire is enabled.

## Hand-test early (hours 1–3, on the demo Android phone)
1. ARCore surface detection on the actual demo table (bring a patterned cloth or placemat), and the time to the first surface.
2. **Within the first 30 minutes of having the model:** detector recall on the mini cone, duck and plant under hall lighting, and the `infer run=<ms>ms` time in logcat. If it's slow, quantise to INT8 or use a 320 input; if recall is poor, fall back to tap-to-place. Also time `takeScreenshot`, and check that the markers are hidden in the snapshot.
3. Time from pressing Interact to the creature popping out.
4. AI recognition of the three demo objects.
5. GPS fix indoors and outdoors.
6. (P2) An airplane-mode cold start of the release APK: map, AR, camera and models all work.
7. (P2) Time from signal returning to a developed Local.
8. (P3) Whether Viro's `"pixelated"` effect also pixelates the camera feed, and whether its pixel size can be set.

## Open decisions
- **Detector classes in P3:** which species, plus common family objects (bench, tree, door), go in the re-exported model.
- **AR on entering a new place:** a prompt and one tap (assumption), or automatic.
- **Phase order:** the RPG (3) before Together (4)? The live map is the "for everyone" moment.
- **The demo Unique** (P3; cut with Uniques, #66, #72): make one table object (say, the duck) the demo hex's Unique, or show no Unique in the demo.
- **Name.**
- **Offline bonus = +1 tier:** an assumption standing in for "the rarest Locals reveal only offline". Confirm or change.
- **Snapshot retention after the event.**
- **Snapshots showing people:** people as the main subject give no Local. Should snapshots that only include people default to private rather than shared? (Assumption: yes.)
