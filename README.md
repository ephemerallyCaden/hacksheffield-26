# Off the Grid

**A pixel-art AR game for the paths less trodden.** Walk somewhere you've never been and the place wakes up: hold your phone up and "!" marks float over real objects that have a **Local** living in them. Press **Interact** and the object develops into a creature that pops out, stamped with the real place you met it. The rarest Locals hide where the internet barely documents a place.

Built in 24 hours at HackSheffield11 for the theme **"Off the Grid"**, which the game takes three ways:

1. **Off your personal grid.** Only a hex you've never entered wakes its Locals, so you have to keep going somewhere new.
2. **Off the popular grid.** The less documented a place is (fewer photos, articles and named map features), the rarer its Locals.
3. **Off the network.** An interaction made with no signal earns an "Off the Grid" bonus and develops once you're back online.

## How it plays
- **Explore.** The map is a hand-drawn hex board of the real streets (H3 resolution 9, about 200 m a side). A hex you enter for the first time says "Something stirs here".
- **Spot.** In AR mode, an on-device detector puts a "!" over each object it recognises. It works with no signal.
- **Interact.** The app grabs the AR view in place (never the camera app). The detector has already named the object, so the server just looks up its Local: a **species** (a traffic cone is a Conekin) or one of **22 families** (Sheffield Cathedral is a church, so a Gargle). Anything else is a miss. No cloud AI is involved, so a find works with no signal.
- **Collect.** Each new Local pays Waypoints (double if you were offline) and drops a family badge for your first of each family and a place badge for your first Local in a named place. Its tier (common, uncommon, rare, legendary) is rolled from how undocumented the hex is, plus one tier if you were offline.
- **Hear about the place.** The Local says one true thing about where it was found: a sourced fact from Wikipedia, quoted as written. In a place nobody has written about, it says so: *"Nobody has written about this place yet."*
- **Level up.** XP, levels and an explorer title from your two strongest roles (Architect, Artist, Naturalist, Engineer, Wanderer).

## How it works
| Part | What it does |
|---|---|
| **Android app** (`mobile/`) | Expo SDK 58 and ViroReact (ARCore). A YOLOE-26 detector exported to ONNX runs on the phone and puts the "!" markers on the demo objects. The hex map is drawn with Skia. Revealed hexes stay on the phone. |
| **Server** (Next.js 16 route handlers, `src/`) | `POST /api/finds` takes the snapshot, resolves the Local the detector's "!" names, rolls its tier and rewards, and returns it. `GET /api/me` returns the collection and XP, and `GET /api/map` returns hidden-gem and dead-zone hints. Postgres stores players, finds and loot. |
| **No cloud AI** | The object is identified on the phone, so a find works with no signal and no player's snapshot is sent to a third party. We started with a cloud model for this and cut it to keep the demo offline-proof and private. |
| **Open data** (`pipeline/`) | Each demo hex is scored by how documented it is: Geograph photos (through their Wikimedia Commons copies), geotagged Wikipedia articles and named OpenStreetMap features. Terrain comes from ESA WorldCover, Copernicus DEM and Overture Maps. Place facts come from Wikipedia. Sources and licences are in [`ATTRIBUTION.md`](ATTRIBUTION.md). |
| **Creatures** (`tools/creatures/`) | Low-poly Local models with outlines, rigs and animation clips, built in code and checked in a gallery. |

**Privacy.** The phone only ever sends H3 cell ids, never a latitude, a longitude or a trail. Other players only ever see a find's res-7 area (about 1.4 km a side), on the finder's profile.

## Run it
You need Node 22.13 or later.

**Server, with fixtures (no network needed):** copy `.env.example` to `.env` and set `APP_SHARED_SECRET` (make one with `openssl rand -hex 32`); every write, including a find, is refused without it.
```sh
npm install
DEMO_MODE=fixtures npm run dev        # http://127.0.0.1:3000, in-memory database
curl http://127.0.0.1:3000/api/ping
```
With `DEMO_MODE=fixtures` and no `DATABASE_URL`, the server uses an in-memory database and recorded fixtures, so the cone and the plant work offline. The app must be built with the same value as `EXPO_PUBLIC_APP_SECRET` in `mobile/.env`; it's baked into the APK, so rebuild after a change ([`docs/demo.md`](docs/demo.md)).

**Server with Postgres:** copy `.env.example` to `.env`, then fill in `DATABASE_URL` and `APP_SHARED_SECRET`. Then run `npm run db:migrate` and `npm run dev`. The full walkthrough is [`docs/demo.md`](docs/demo.md), and deploying is [`docs/deploy.md`](docs/deploy.md).

**Android app:** see [`mobile/README.md`](mobile/README.md). It needs Java 17 and the Android SDK, and covers both the development client over USB and a release APK.

## How we built it
Four people and a fleet of Claude Code agents. We wrote GitHub issues with testable acceptance criteria. Agent workers on our laptops picked them up and wrote the tests first. A gate proved those tests fail without the feature and pass with it, and a fresh-context reviewer checked every PR before it merged. App work on the phone was done by hand with Claude. Agent sessions were captured with [Entire](https://github.com/entireio/cli) on every machine that could run it (see below). The factory is described in [`docs/factory.md`](docs/factory.md), and its original template README is in [`docs/factory-readme.md`](docs/factory-readme.md).

## Judging our Entire trace
Every agent session behind this project was recorded with [Entire](https://github.com/entireio/cli) and linked to the commits it produced. Here's where to find it and how to read it.

- **Where the sessions are:** checkpoints are stored as git refs (`refs/entire/checkpoints/*`) in the private repo `ephemerallyCaden/hacksheffield-26-sessions`, not in this public repo, because transcripts contain tool output and local paths. Judges get **Read** access: tell us your GitHub account.
- **How they link to the code:** each agent commit carries an `Entire-Checkpoint: <id>` trailer. PRs merge with a merge commit, never a squash (the repo doesn't allow squash merges), so the trailers stay on `main`. Each factory PR lists its checkpoints as `entire checkpoint explain <id>` links.
- **The stock judge path:** with Read access, `entire judge add https://github.com/ephemerallyCaden/hacksheffield-26` works as it is. The committed `.entire/settings.json` names the sessions repo, so Brain fetches the checkpoints with your credentials. It finds every checkpoint whose trailer is on a commit in `main`. **On our repo it undercounts:** our dry run (#260) found only 2 sessions this way, against 38 with the commands below, likely because `main` has over 950 commits. Please use the commands below.
- **Every checkpoint, trailer or not (recommended):**
  ```sh
  entire judge add https://github.com/ephemerallyCaden/hacksheffield-26 --dir subs --build=false
  git -C subs/ephemerallyCaden_hacksheffield-26 fetch https://github.com/ephemerallyCaden/hacksheffield-26-sessions.git 'refs/entire/checkpoints/*:refs/entire/checkpoints/*'
  ENTIRE_REPO_ROOT=$PWD/subs/ephemerallyCaden_hacksheffield-26 entire brain refresh sessions
  entire judge run subs/ephemerallyCaden_hacksheffield-26 --started-at 2026-11-28T14:00:00Z
  ```
- **Timeline:** hacking started at 14:00 UTC on 28 November. The first two commits (11:17 and 13:07 UTC) are the agent-factory template we brought with us: house rules, the runner and gate scripts, and no product code. Entire was switched on at 15:25 UTC, and every captured session comes after the start.
- **Coverage:** not every commit has a checkpoint. Commits made on machines that couldn't run Entire have none, but their PRs and issues still show how the work was done.
- **The Entire features we used:**
  - session capture with commit linking;
  - factory review rounds attached to the commit they reviewed;
  - Graph as every agent's first step in finding code;
  - Brain briefs, recall and saved decisions;
  - the `entire-why` skill (`.claude/skills/entire-why/`);
  - an entire.com mirror with Trails reviews of three key PRs: the phase-1 contracts ([trail 218](https://entire.com/gh/ephemerallycaden/-/trails/218), PR #86), hex rarity from open data ([trail 219](https://entire.com/gh/ephemerallycaden/-/trails/219), PR #154) and the Local's line about the real place ([trail 220](https://entire.com/gh/ephemerallycaden/-/trails/220), PR #188).

  The details are in [`docs/entire-log.md`](docs/entire-log.md), [`docs/entire.md`](docs/entire.md) and [`docs/entire-features.md`](docs/entire-features.md).

## Team
| | Role |
|---|---|
| Caden ([@ephemerallyCaden](https://github.com/ephemerallyCaden)) | Ticket lead, front end, design and art: the creatures, the map tiles and the app screens |
| Aweseome245 ([@Aweseome245](https://github.com/Aweseome245)) | AR and Android |
| Haris ([@Haris-Sul](https://github.com/Haris-Sul)) | Server, database, deploy and the demo |
| Rand ([@randodeh](https://github.com/randodeh)) | Data: rarity, terrain, place facts, the catalogue and XP |

## Licence
[MIT](LICENSE). Map and open-data credits are in [`ATTRIBUTION.md`](ATTRIBUTION.md).
