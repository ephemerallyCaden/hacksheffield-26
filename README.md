# Off the Grid

**A pixel-art AR game for the paths less trodden.** Walk somewhere you've never been and the place wakes up: hold your phone up and "!" marks float over real objects that have a **Local** living in them. Press **Interact** and the object develops into a creature that pops out with loot, stamped with the real place you met it. The rarest Locals hide where the internet barely documents a place.

Built in 24 hours at HackSheffield11 for the theme **"Off the Grid"**, which the game takes three ways:

1. **Off your personal grid.** Only a hex you've never entered wakes its Locals, so you have to keep going somewhere new.
2. **Off the popular grid.** The less documented a place is (fewer photos, articles and named map features), the rarer its Locals.
3. **Off the network.** An interaction made with no signal earns an "Off the Grid" bonus and develops once you're back online.

## How it plays
- **Explore.** The map is a hand-drawn hex board of the real streets (H3 resolution 9, about 200 m a side). A hex you enter for the first time says "Something stirs here".
- **Spot.** In AR mode, an on-device detector puts a "!" over each object it recognises. It works with no signal.
- **Interact.** The app grabs the AR view in place (never the camera app). The server identifies the object as a **species** (a traffic cone becomes a Conekin) or as one of **22 families** (any tree is a Barkling, any old mill a Forgekin).
- **Collect.** Each new Local drops a family badge, items and a place badge. Its tier (common, uncommon, rare, legendary) is rolled from how undocumented the hex is, plus one tier if you were offline.
- **Hear about the place.** The Local says one true thing about where it was found, written by the AI from sourced facts only. In a place nobody has written about, it says so: *"Nobody has written about this place yet."*
- **Level up.** XP, levels and an explorer title from your two strongest roles (Architect, Artist, Naturalist, Engineer, Wanderer).

## How it works
| Part | What it does |
|---|---|
| **Android app** (`mobile/`) | Expo SDK 58 and ViroReact (ARCore). A YOLOE-26 detector exported to ONNX runs on the phone and puts the "!" markers on the demo objects. The map is drawn with MapLibre. Revealed hexes stay on the phone. |
| **Server** (Next.js 16 route handlers, `src/`) | `POST /api/finds` takes the snapshot, identifies it, rolls the tier and loot and returns the Local. `GET /api/me` returns the collection and XP, and `GET /api/map` returns hidden-gem and dead-zone hints. Postgres stores players, finds and loot. |
| **AI** | **Google Gemini** (`gemini-3.5-flash-lite`, structured JSON output) identifies the object against our catalogue and writes the Local's line about the place from the facts we give it. On a rate limit it falls back to Groq. A failure never guesses: the snapshot stays "still developing". |
| **Open data** (`pipeline/`) | Each demo hex is scored by how documented it is: Geograph photos (through their Wikimedia Commons copies), geotagged Wikipedia articles and named OpenStreetMap features. Terrain comes from ESA WorldCover, Copernicus DEM and Overture Maps. Place facts come from Wikipedia. Sources and licences are in [`ATTRIBUTION.md`](ATTRIBUTION.md). |
| **Creatures** (`tools/creatures/`) | Low-poly Local models with outlines, rigs and animation clips, built in code and checked in a gallery. |

**Privacy.** The phone only ever sends H3 cell ids, never a latitude, a longitude or a trail. Other players would only see a find's res-7 area (about 1.2 km).

## Run it
You need Node 22.13 or later.

**Server, with recorded AI answers (no keys, no network needed):**
```sh
npm install
DEMO_MODE=fixtures npm run dev        # http://127.0.0.1:3000, in-memory database
curl http://127.0.0.1:3000/api/ping
```
With `DEMO_MODE=fixtures` and no `DATABASE_URL`, the server uses an in-memory database and answers the AI from `fixtures/ai/`, so the cone, the duck and the plant work offline.

**Server with real AI and Postgres:** copy `.env.example` to `.env`, then fill in `DATABASE_URL`, `APP_SHARED_SECRET`, `GEMINI_API_KEY` and `GROQ_API_KEY`. Then run `npm run db:migrate` and `npm run dev`. The full walkthrough is [`docs/demo.md`](docs/demo.md), and deploying is [`docs/deploy.md`](docs/deploy.md).

**Android app:** see [`mobile/README.md`](mobile/README.md). It needs Java 17 and the Android SDK, and covers both the development client over USB and a release APK.

## How we built it
Four people and a fleet of Claude Code agents. We wrote GitHub issues with testable acceptance criteria. Agent workers on our laptops picked them up and wrote the tests first. A gate proved those tests fail without the feature and pass with it, and a fresh-context reviewer checked every PR before it merged. App work on the phone was done by hand with Claude. Every agent session is captured with [Entire](https://github.com/entireio/cli). The factory is described in [`docs/factory.md`](docs/factory.md), and its original template README is in [`docs/factory-readme.md`](docs/factory-readme.md).

## Team
| | Role |
|---|---|
| Caden ([@ephemerallyCaden](https://github.com/ephemerallyCaden)) | Ticket lead, front end, design and art: the creatures, the map tiles and the app screens |
| Aweseome245 ([@Aweseome245](https://github.com/Aweseome245)) | AR and Android |
| Haris ([@Haris-Sul](https://github.com/Haris-Sul)) | Server, database, deploy and the demo |
| Rand ([@randodeh](https://github.com/randodeh)) | AI and data: identify, rarity, terrain, place lore, XP |

## Licence
[MIT](LICENSE). Map and open-data credits are in [`ATTRIBUTION.md`](ATTRIBUTION.md).
