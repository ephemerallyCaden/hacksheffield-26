# [Name TBD]: an RPG map of the paths less trodden

> Status: **draft for team review** (2026-11-28). Devpost closes **2026-11-29 12:00 GMT**.

## One-liner
For anyone who only knows the popular paths, whether locals in a rut or newcomers to a city: a pixel-art RPG map of the real world where only the hexes you've walked are drawn in, and the rarest finds hide in the places the internet barely knows about. Photograph what you find, and a collectable item with a face pops out and levels up your character.

**"Off the Grid", three ways:**
1. **Off the popular grid:** the map shows where other players walk. The rewards sit off those paths.
2. **Off your personal grid:** every new hex you walk into is revealed from the fog and grows your map.
3. **Off the network:** a photo taken with no signal earns an "Off the Grid" bonus, and it develops once you're back on the grid.

## Demo path (P0)
All three steps happen on the judge's own phone, on the live site.
1. **Scan the QR code and log in with Google.** The judge sees a pixel-art map of Sheffield: fog everywhere, popular paths glowing, a faint hidden-gem area, and an **offline-ready** badge.
2. **Tap "Simulate walk".** The character walks the demo track into the hidden-gem hex, and hexes reveal as it goes. The judge **switches on airplane mode** and photographs the real object on the table (a potted plant, a rubber duck or a jar of brook water). The photo saves as **undeveloped**.
3. **The judge turns signal back on.** The photo **develops**: the item bursts out of the photo with its face and rarity glow, the XP bar fills, a level-up screen fires, "+1 Naturalist" shows and the title changes. The find then appears on the **live HackSheffield map** for everyone.

## Game rules
- **Hexes:** H3 resolution 9 (~200 m edge). A whole hex is revealed when you enter it.
- **Location items:** each hex has 2–6 candidate items taken from open data (near a brook: water, bridge, tree, wildlife). Hexes with sparse data get generic items (tree, street furniture, oddity).
- **A find:** the AI decides which of the hex's items the photo shows. If it shows none of them, it's a **gentle miss**: no pin, no XP, and the message "Nothing stirs here… try something stranger." If the AI errors or times out, the hex's most likely item is awarded as a **fallback** (logged on the server; no UI marker, per C2).
- **Rarity tier:** set mostly by how undocumented the hex is, nudged by how uncommon the category is (a ghost sign beats a bench). An offline capture adds +1 tier, capped at legendary.
  - Tiers: common = white/grey, uncommon = blue, rare = purple, legendary = orange/yellow.
  - Shown by the border colour plus effects that grow with rarity.
- **XP and levels:** XP scales with tier. A player can collect each category only once per hex. The same category in a new hex earns less each time, and new categories and new areas earn the most. Classic levels and titles.
- **Classes:** 5 explorer roles: Architect, Artist, Naturalist, Engineer, Wanderer. Your title combines your two strongest roles (e.g. "Naturalist-Architect").
- **Pins:** one fixed piece of pixel art per category, an item with a face, plus a **place stamp** (place, date, grid reference).
- **Collection:** a field-journal grid with all 22 slots. Undiscovered ones show as dark silhouettes.
- **Social:** a hackathon-wide live map from hour one. Other players see each find's pin, category, hex and finder. Photos are stored on the server and **shared by default with other players who also find that hex**; one tap on "Keep private" hides yours. Shared via short-lived links, never public URLs.
- **Safety:** a notice says the app can lead you to places without signal. Offline gems are allowed anywhere. **Completely undocumented areas get a stronger danger warning**: shown when you head into a hidden-gem or dead-zone hint area, so no extra rarity data reaches the phone.
- **Offline maps:** you can download the Sheffield map to use it with no signal.

### Pin categories (locked draft; changing them is its own issue)
| Role | Categories |
|---|---|
| Architect | buildings, heritage building, church/chapel, statue/monument, signposts, plaque |
| Artist | street art/mural, public sculpture/mosaic, ornate door/window, independent shopfront, street piano |
| Naturalist | tree, flower/plant (with differentiating specific plants too!), wildlife (like animals), water (river, pond, fountain) |
| Engineer | bridge, industrial relic, old transport, street furniture (post box, lamp, bench) |
| Wanderer | viewpoint, hidden path/steps/alley, oddity |

## Screens / surfaces
- **Map** (`/play`): pixel map, fog, hidden-gem hints, popular hexes, the live finds of other players, the player sprite, the offline-ready badge, and a camera button.
- **Develop / pop-out:** undeveloped photo cards, a "Develop now" button, and the pop-out sequence (item, XP, level up, class progress).
- **Field journal:** a grid of 22 slots and the pin card with its place stamp.
- **Profile header:** level, XP bar, dual title.
- **Credits:** attribution for every data source.
- **Login:** Auth0 (Google; email one-time code as backup).

## Architecture
One Next.js 16 app (App Router, TypeScript ~6.0, a single package) on a Vultr VM behind Caddy (HTTPS) on a .tech domain.
```
phone → PWA (MapLibre + PMTiles pixel map, IndexedDB queue, service worker) → Next.js route handlers → Tiger Cloud Postgres
phone → GET  /api/ping                      → { ok: "pong" } (never cached; the online check)
phone → GET  /api/map?bbox                  → hint hexes, popular hexes (≥3 distinct players), dead-zone hints; never rarity, items or gem flags
phone → POST /api/visits { h3 }             → hex_visits (day, h3, daily-salted player hash): no lat/lng ever
phone → POST /api/finds  { clientId, h3, takenAt, offline, photo } → auth → hex lookup (precomputed table / cache)
        → AI classify against the hex's candidate items (DEMO_MODE: fixtures) → tier + XP + level + title → finds table, photo saved (shared with that hex's other finders unless kept private) → SSE broadcast
phone → GET  /api/live (SSE) and GET /api/finds?since= (polling fallback) → live finds feed
phone → GET  /api/me                        → profile: XP, level, title, role counts, pins
phone → GET  /api/hexes/:h3/photos           → other finders' shared photos (short-lived links); 403 unless you have a find in that hex
phone → PATCH /api/finds/:id { private }    → "Keep private"
pipeline (DuckDB SQL, run by a human) → Geograph + Overture + Wikipedia + Kontur + OSM + OpenCellID → data/hexes.json (server-only, gitignored) + fixtures/rarity/sample.v1.json
```
**Stack versions (checked 2026-11-28):**
- Framework: Next.js 16.4.6, React 19.3.1, TypeScript ~6.0 (7.x conflicts with typescript-eslint 8.74).
- Tests: Vitest 5.1.2, Playwright 1.65.1.
- Auth: `@auth0/nextjs-auth0` 4.33.0.
- Map: `maplibre-gl` 6.20.0, `pmtiles` 4.5.0, `@protomaps/basemaps` 5.7.2, `h3-js` 4.5.0.
- Database: `postgres` 4.1.1.
- Service worker: Serwist 9.6.0, or a hand-written one.

**Map rendering:** MapLibre with `pixelRatio: 0.25` and CSS `image-rendering: pixelated`, basemap labels hidden, stepped integer zoom, no rotate or pitch. Fog is a single fill layer built with h3-js (`cellsToMultiPolygon`). The offline pack is a Protomaps extract of central Sheffield (~4.9 MB), precached whole. Fallback: one pre-rendered PNG of the demo area.

**Rarity pipeline (decided from the scout reports):**
- Inputs: Geograph photos, Overture places and Wikipedia articles per hex. Wikimedia Commons is excluded because 75–95% of its Sheffield photos are Geograph copies.
- Scoring: each input is log-normalised against its p99. The score is smoothed over neighbouring hexes, then percentile-ranked within Kontur population terciles.
- Footfall: counts as one more documentation source (weight 0.2, k = 3), and can lower a hex by at most one tier.
- Hidden gems: rarity ≥ 90, at least 50 m of walkable way, not water, spaced ~1 km apart. The hint is an offset disk, so it never centres on the gem.
- Dead-zone hints: hexes far from any OpenCellID mast, plus 10–20 hand-picked valley hexes. They are hints only; offline is decided by the live ping.
- Cache: Sheffield is precomputed. Any other hex gets generic items and a default rarity, and is cached (P2 stretch: compute it properly on first visit).

**AI provider (decided: free chain):** behind one server-only interface, `classifyPhoto(photo, candidates) → ClassifyResult`. The chain is: (1) **Gemini free tier**, `gemini-3.5-flash-lite` via `@google/genai` 3.6.1 with `ai.interactions.create` (not the legacy `generateContent`), the primary and named path for the Gemini prize; (2) on a 429, **Groq** `qwen/qwen3.8-27b` via `groq-sdk` 1.6.0 (OpenAI-compatible, `strict` json_schema, free tier ~30 RPM / 8K TPM, about 3 photos/min); (3) if both fail or time out, the hex's most likely item is awarded as a **fallback**. The candidate enum is built per request with `"none"` listed first, and the model must give a short `evidence` string. Expect false positives (picking a candidate when none is right). The Gemini free tier may use photos to improve Google's products, so the app tells players this before their first photo. Keys: `GEMINI_API_KEY`, `GROQ_API_KEY`, both server-only.

**Offline mechanics:**
- Every photo is saved to IndexedDB first.
- Camera: native `<input type="file" accept="image/*" capture="environment">`. The photo is resized to a 1024 px JPEG on the phone, which also strips EXIF.
- Online check: the `/api/ping` probe, with a 3–4 s timeout. `navigator.onLine` alone is unreliable.
- Uploads are tried on app start, on `online`, on `visibilitychange`/`pageshow`, every 3 s while the queue isn't empty, and from the "Develop now" button.
- The client generates each find's id, which makes retries idempotent.
- Simulated walk: it follows only the fixed demo track. Finds made on it are tagged `simulated`, and it logs "simulated position" to the console. No UI marker (C2).

**Demo login:** the fixture login exists only when `DEMO_MODE=fixtures` **and** the server is bound to 127.0.0.1. The server refuses to start with `DEMO_MODE` set on any other bind. On the live site, judges log in for real.

## Contracts
Zod schemas in `contracts/`, each with a test that validates its fixtures (C3). Changing one is its own issue.

| Contract | Fields | Used by |
|---|---|---|
| `PinCategory`, `Role` | the 22 categories above (enum), plus a map from each category to its role | #4, #12–#15, #19, #20 |
| `Tier` | `common \| uncommon \| rare \| legendary`, plus its border colour | #12, #14, #15, #19 |
| `HexInfo` (server-only) | `h3`, `rarity` (0–100), `tier`, `items: PinCategory[]` (2–6, most likely first), `gem: boolean`, `deadZoneHint: boolean` | #4, #7, #14 |
| `MapLayers` (client) | `hints: string[]` (h3), `popular: {h3, players}[]` (players ≥ 3), `deadZones: string[]` | #6, #7 |
| `FindRequest` | `clientId` (uuid), `h3`, `takenAt` (ISO), `offline: boolean`, `simulated: boolean`, photo (multipart JPEG ≤ 1 MB) | #11, #14, #15, #18 |
| `FindResult` | `status: pin \| miss \| fallback`, `pin?: {category, tier, stamp: {place, date, gridRef}, xpGained, totalXp, level, levelUp, role, roleCount, title, titleChanged}` | #14, #15 |
| `ClassifyResult` (server-only) | `category: <candidate> \| "none"`, `confidence` (UX only, never a gate), `caption` (≤ 12 words), `evidence` (short), `provider: gemini \| groq`, `isPhotoOfScreen`, `contentFlag: ok \| people \| unsafe` | #3, #13, #14 |
| `PlayerProfile` | `id`, `displayName`, `xp`, `level`, `title`, `roleCounts`, `pins[]` | #8, #14, #19 |
| `LiveFind` (SSE / polling) | `finderName`, `category`, `tier`, `h3`, `at` (never the photo) | #14, #16 |
| `HexPhotos` | `{findId, finderName, takenAt, url}[]`, where `url` is a short-lived link; never includes photos kept private | #26 |
| `Progression` | XP per tier, repeat decay, level thresholds, the category tier nudge (−1, 0 or +1) | #12, #14 |

**Fixtures to record first** (`fixtures/`, human-run, keys from `.env`):
- `ai/{gemini,groq}/*.json`: real classify responses from **both** providers for the demo plant, a rubber duck, a door, a photo of a screen and a blank wall (should be `none`), plus a hand-written error fixture labelled synthetic.
- `auth0/session.json`: one real login, scrubbed.
- `rarity/sample.v1.json`: the demo area, about 300 hexes.
- `tracks/demo-walk.json`: the simulated-walk track ending in the demo hex.

## Project rules (candidates for AGENTS.md → P)
- **P1, location privacy:** never store a player's latitude, longitude or trail on the server. The phone sends H3 cells only. A player's revealed hexes stay on their phone. Footfall is stored as (day, h3, daily-salted player hash), and the popular layer shows only hexes with ≥ 3 distinct players. *Checked by:* contract tests (no lat/lng fields in any request schema) and a route test that a hex with 2 players isn't returned.

## Out of scope
Creatures; live-tracked AR (we use the camera plus a pop-out animation); a currency or shop; voice; a native app; Solana; a global leaderboard; any data source that needs scraping (Strava, Google Popular Times); Ofcom coverage data.

**Stretch (P2, only once P0 and P1 are green):** loot gear drops on the avatar; data-generated quests and regional sets; first-finder marks; computing non-Sheffield hexes properly on first visit.

## Issue list
Each issue is a vertical slice of ≤ 45 agent-minutes. Order: scaffold → contracts and fixtures → P0 demo path → P1 → P2.

| # | P | Issue | Outcome / acceptance criteria (1–5) | Likely files | Blocked by |
|---|---|---|---|---|---|
| 1 | P0 | **Scaffold** (human with Claude, interactive) | A Next.js 16 app with a server/client import-boundary lint rule (C1); lint, typecheck and one passing Vitest test; `DEMO_MODE=fixtures` wiring; a Playwright smoke test stubbing the 3 demo steps; a `contracts/` fixture-test harness; dev bound to 127.0.0.1; `factory.config` filled in; `gate.sh --no-red` passing; CI green; `.env.example` placeholders renamed | everything at the root | — |
| 2 | P0 | **Contracts** | Every schema in the table above exists, with fixtures and a passing validation test. `PinCategory` has exactly the 22 categories, each mapped to one role. | `contracts/**`, `fixtures/**` | 1 |
| 3 | P0 | **Record fixtures** (human, needs keys) | The real AI, Auth0 and demo-track fixtures above, committed and validated by #2's tests | `fixtures/**` | 2, AI provider decision |
| 4 | P0 | **Rarity pipeline** (human with Claude: downloads, visual check) | `data/hexes.json` (gitignored) for Sheffield, plus `fixtures/rarity/sample.v1.json`, valid against `HexInfo`. The demo hex has water/tree/wildlife items. `ATTRIBUTION.md` lists every source. | `pipeline/**`, `fixtures/rarity/**`, `ATTRIBUTION.md` | 2 |
| 5 | P0 | **Pixel map shell** | `/play` renders the MapLibre map of the demo area with pixelated rendering, hidden labels, stepped zoom, a player sprite at the current position and the attribution text | `src/app/play/**`, `src/client/map/**`, `public/tiles/**` | 1 |
| 6 | P0 | **Fog and overlays** | Entering a hex removes it from the fog and persists that on the phone across reloads. Hint, popular and dead-zone hexes from `MapLayers` are drawn. | `src/client/map/fog*`, `src/client/map/layers*` | 2, 5 |
| 7 | P0 | **`GET /api/map`** | Returns `MapLayers` for a bbox. No response ever contains rarity, items or gem flags. A hex with < 3 distinct players is never in `popular`. | `src/app/api/map/**`, `src/server/hexes*` | 2, 9 |
| 8 | P0 | **Auth0 login + `/api/me`** | Google login works. `/api/me` returns `PlayerProfile` for a session and 401 without one. The fixture login works only with `DEMO_MODE=fixtures` on 127.0.0.1, and the server refuses to start with `DEMO_MODE` on any other bind. | `src/server/auth*`, `src/proxy.ts`, `src/app/api/me/**` | 1, 2 |
| 9 | P0 | **Database schema** | Migrations for players, finds, hex_visits (a hypertable with a continuous aggregate on Tiger), hex_cache. Tests run without a network (PGlite or Docker, the agent's choice). | `src/server/db/**`, `migrations/**` | 1, 2 |
| 10 | P0 | **Offline-ready PWA + ping** | `/api/ping` returns the exact JSON and is never cached. The service worker precaches the app shell, the demo-path chunks and the tile pack. The badge shows only when all of these are cached, and the app reloads in airplane mode. | `src/app/api/ping/**`, `src/client/sw*`, `public/manifest*` | 5 |
| 11 | P0 | **Camera + save-first queue** | Taking a photo stores an undeveloped item in IndexedDB (clientId, h3, takenAt, offline flag, a JPEG ≤ 1024 px with no EXIF) before any network call. The undeveloped card is visible. | `src/client/camera*`, `src/client/queue*` | 2, 10 |
| 12 | P0 | **Progression rules** | Pure functions for tier, XP, repeat decay, level and dual title match `Progression`. A category already collected in the same hex awards 0. An offline capture adds +1 tier, capped at legendary. | `src/server/progression*` | 2 |
| 13 | P0 | **AI classify + fallback** | `classifyPhoto` returns a `ClassifyResult` limited to the given candidates plus `none`. Gemini is tried first, then Groq on a 429. Under `DEMO_MODE` it serves fixtures. A timeout or error yields a fallback signal. Unsafe content returns no pin. | `src/server/ai/**` | 2, 3 |
| 14 | P0 | **`POST /api/finds`** | Authenticated and idempotent on `clientId`. It returns `pin`, `miss` or `fallback` per the rules, stores the photo (shared with other finders of that hex by default), updates the profile and emits a `LiveFind`. Request schemas contain no lat/lng. | `src/app/api/finds/**`, `src/server/finds*` | 8, 9, 12, 13 |
| 15 | P0 | **Develop + pop-out** | Queued photos upload on start, online, visibility change, every 3 s and "Develop now". On `pin`, the pop-out sequence shows the item with its face and tier colour, the XP gain, any level-up, "+1 <Role>" and a title change. On `miss`, the gentle message. | `src/client/develop*`, `src/app/play/popout*` | 11, 14 |
| 16 | P0 | **Live finds feed** | A find by player A appears on player B's map within 5 s via SSE, or via polling `GET /api/finds?since=` when SSE fails. It never includes a photo. | `src/app/api/live/**`, `src/client/live*` | 14 |
| 17 | P0 | **Hex visits → popular layer** | Entering a hex posts `{h3}` once per hex per day. After 3 distinct players visit a hex it shows as popular, and after 2 it doesn't. No lat/lng is stored. | `src/app/api/visits/**`, `src/client/visits*` | 6, 9 |
| 18 | P0 | **Simulated walk** | "Simulate walk" follows `tracks/demo-walk.json`, revealing hexes, and logs "simulated position" to the console with no UI marker. Finds made on it are sent with `simulated: true`. | `src/client/simwalk*` | 6 |
| 19 | P1 | **Field journal** | A grid of 22 slots, with silhouettes for undiscovered categories. Each pin card shows its art, tier border, place, date and grid reference. | `src/app/journal/**` | 2, 8 |
| 20 | P1 | **Pixel art** (human, `no-tests`) | 22 item sprites with faces, the avatar and UI frames at `public/pins/<category>.png`: AI-generated, curated by a human, in one style from the moodboard | `public/pins/**` | 2 |
| 21 | P1 | **Credits + safety notice** | The credits screen lists every source from `ATTRIBUTION.md`. A one-time safety notice before the first walk, a stronger warning when heading into a hidden-gem or dead-zone hint area, and a notice before the first photo that the Gemini free tier may use photos to improve Google's products. | `src/app/credits/**` | 4 |
| 22 | P1 | **Deploy** (human, `/secure` first) | Vultr VM, Caddy HTTPS on the .tech domain, Auth0 callbacks set, `.env` on the box, `DEMO_MODE` refused | — | 8, 10 |
| 26 | P1 | **Shared photos for finders** | After a find in hex X, the player sees other finders' photos of X via short-lived links. A player with no find in X gets 403. "Keep private" hides a photo from everyone else in one tap. | `src/app/api/hexes/**`, `src/app/api/finds/[id]/**`, `src/client/photos*` | 14 |
| 27 | P1 | **Download map for offline** | A "Download Sheffield map" action caches the full Sheffield tile pack (~21 MB). Afterwards the map renders anywhere in Sheffield in airplane mode. | `src/client/offline-pack*` | 10 |
| 23 | P2 | Loot gear drops | — | — | 14, 20 |
| 24 | P2 | Quests + regional sets | — | — | 14 |
| 25 | P2 | First-finder marks | — | — | 14, 16 |

## Team
- **Accounts:** Caden owns Vultr, the domain, the Auth0 tenant, the Google login client and the AI key. Keys are shared privately and live only in `.env`.
- **Roles (to assign):** Ticket lead, Demo owner, scaffold owner, pipeline owner, pixel-art curator, phone hand-tester. Everyone runs a factory worker.
- **Entire:** enabled by a teammate on a personal machine (`scripts/factory/entire.sh enable`). Everyone with a personal machine runs `enable` + `selftest` after pulling. Factory workers run where Entire is enabled.

## Hand-test early (hours 1–3, real iPhone + mid-range Android)
1. The pixel look at pixelRatio 0.25 / 0.33 / 0.5, and whether pixels shimmer while panning.
2. Airplane-mode reload after one online visit, both in a Safari tab and in the installed PWA.
3. The camera round trip: does the page survive, is the photo JPEG or HEIC, and how large?
4. Auth0 login in a Safari tab and in a home-screen PWA.
5. GPS fix in airplane mode, indoors and outdoors.
6. Time from signal returning to a developed pin.

## Open decisions
- **Name.**
- **Roles.**
- **Offline bonus = +1 tier:** an assumption standing in for "the rarest gems reveal only offline". Confirm or change.
- **Photo retention after the event.**
- **Photos showing people:** do photos the AI flags `people` default to private rather than shared? (Assumption: yes.)
