# Demo script: Off the Grid

> **Draft, written at 01:30 from what was on `main`** (#51). The map (#16), the pop-out (#20) and the collection (#21) have since landed on `main`. Updated at 07:45: the team dropped Gemini, so the Local comes from the phone's detector and quotes a sourced fact. After the 09:00 freeze, click the whole demo through on the demo phone with `DEMO_MODE=fixtures` and Wi-Fi off, then cut every step that doesn't work. Keep only what the judges will actually see.

## Pitch (2 minutes)

### Opening (20 s)
"Most of us only ever walk the same few streets. Google knows those streets, and so do we. We built a game that rewards you for going where nobody goes: **Off the Grid**."

Hold up the phone on the map.

### Core demo (70 s)
| Step | Do | The judges see | Say |
|---|---|---|---|
| 1 | Tap **Simulate walk** | The adventurer walks from Weston Park into a new hex at the Diamond. "Something stirs here" | "It's off *your* grid first: only a hex you've never entered wakes up." |
| 2 | Tap into AR and point at the table | "!" marks float over the traffic cone and the plant | "That's an object detector running on the phone, so it works with no signal." |
| 3 | Point at the cone and press **Interact** | The snapshot develops and Conekin pops out of the cone with its badge | "This isn't a photo. It grabs the AR view, and the Local comes from what the phone's detector saw. No cloud AI, so it works with no signal." |
| 4 | Read the Local's line | *"The Diamond was completed in September 2015 for £81 million, the University of Sheffield's largest ever capital investment."* | "Every Local tells you one true thing about where you found it: a sourced fact, never made up." |
| 5 | Open the collection | Conekin, stamped with the date and the OS grid reference | "Every card is stamped with the real place you met it." |

### "Off the Grid", the other two ways (20 s)
"Rarity isn't a spawn table. We scored every hex by how documented it is: photos, Wikipedia articles and named map features. The city centre, the Winter Garden and the Cathedral, is the most documented part of our board. **Chapel Heights**, half a kilometre west of Weston Park, has almost nothing, so its Locals are legendary, and they tell you *'Nobody has written about this place yet.'* And if you're truly off the network, with no signal, your snapshot saves undeveloped and develops with a bonus tier when you're back online."

### Close (10 s)
"An Expo and ARCore app with an on-device detector, a Next.js server, and open data for rarity and the place facts. Four of us and a fleet of Claude Code agents, their sessions captured with Entire. Thank you."

## Pre-demo checklist
- [ ] `APP_SHARED_SECRET` in `.env` matches `EXPO_PUBLIC_APP_SECRET` in `mobile/.env`, the value the APK was built with (finds get 401 otherwise)
- [ ] Server running on the demo laptop: `DEMO_MODE=fixtures npm run dev`, then `adb reverse tcp:3000 tcp:3000` (`docs/demo.md`)
- [ ] The demo phone has the latest APK; the cone and the plant are on the table
- [ ] Rehearsed twice with `DEMO_MODE=fixtures` and Wi-Fi off (#51)
- [ ] Backup video recorded on the demo phone after the last complete phase, uploaded, and the link checked in a private window
- [ ] `FACTORY_MODE=freeze` (no merges during the demo window)

## Known fragile points
- **USB forwarding:** `adb reverse` drops when the phone is unplugged or the laptop sleeps. Re-run it, as in `docs/demo.md`.
- **AR:** the detector needs light. Keep the props well lit and about an arm's length away.

## Talking points if asked
- **Why it isn't Pokémon:** nothing roams and nothing is caught. A Local lives in a real object you can touch, and rarity comes from how undocumented a place is.
- **Privacy:** the phone sends only H3 cell ids, never coordinates. Other players would see only a ~1 km area.
- **No cloud AI:** the object is identified on the phone (a YOLOE-26 model on ONNX), so a find works offline and no snapshot goes to a third party. We started with a cloud model and cut it for reliability and privacy.
- **Open data:** Geograph (via Wikimedia Commons), Wikipedia, OpenStreetMap, ESA WorldCover, Copernicus DEM and Overture Maps (`ATTRIBUTION.md`).
- **The factory:** agents wrote the tests first, a gate proved those tests fail without the feature, and a fresh reviewer checked every PR. Sessions are captured with Entire.
- **Team:** Caden (front end, design and art), Aweseome245 (AR and Android), Haris (server and deploy), Rand (data: rarity, terrain, place facts, the catalogue and XP).
- **Next:** popular paths from footfall, and a live map of finds (phase 4).

## Devpost text (draft)

**Inspiration.** Most of us walk the same few streets, and the places nobody photographs or writes about are the ones we never see. We wanted a game that sends you there.

**What it does.** Off the Grid is a pixel-art AR game for Android. Walk into a hex you've never been to and the place wakes up: "!" marks float over real objects, and pressing Interact develops each one into a Local, a creature that lives in that object. It pays Waypoints, drops badges and is stamped with the date and grid reference of where you met it. The less documented a place is, the rarer its Locals. Interactions made with no signal develop when you're back online, with a bonus.

**How we built it.**
- **App:** Expo SDK 58 with ViroReact (ARCore), and an on-device YOLOE detector exported to ONNX.
- **Server:** Next.js 16 with Postgres.
- **No cloud AI:** the detector on the phone decides which Local lives in an object, so a find works with no signal and no snapshot is sent to a cloud model. Each Local quotes a sourced Wikipedia fact about its place.
- **Rarity:** we scored every hex of the demo area with open data (Geograph photos via Wikimedia Commons, Wikipedia and OpenStreetMap), and derived the terrain from ESA WorldCover, Copernicus DEM and Overture Maps.
- **Process:** four of us ran Claude Code agent workers that wrote the tests first, with a fresh-context reviewer checking every PR and the sessions captured in Entire.

**Challenges.** Keeping AR, on-device detection and the server in one loop on a real phone. Getting the on-device detector to recognise our props reliably enough that we could cut cloud AI entirely and keep the demo working offline. Making rarity honest, meaning it comes from real documentation data instead of a spawn table.

**Accomplishments.** A Local's line comes only from facts we can source, and a hidden gem honestly says "Nobody has written about this place yet." The phone never sends a coordinate.

**What's next.** Popular paths from shared footfall, a live map of finds, and the rest of Sheffield.
