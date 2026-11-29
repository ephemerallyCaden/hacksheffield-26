# Submission draft: Off the Grid (#51)

> **A draft for Haris to finish.** #51, `DEMO.md` and `README.md` are his, and this file doesn't change them. It was written at 07:05 GMT on 29 Nov from `main` at `8ff87a3`, which had 179 merged PRs, the newest being #416. Every claim names the PR, issue or file it comes from, so it can be checked.
>
> **Nothing here has been clicked through on the phone.** Most of the demo path was merged "for the next APK", and its on-phone checks are still open in the phone pass (#411). Run that pass on the stage APK first, then cut every beat that fails (`/submit`: "Only include features that ACTUALLY WORK").

## What changed since DEMO.md was written (01:30)
- **No find reaches an AI any more.** The detector's "!" already names its Local, so the server looks it up in the catalogue (#307, PR #321; families too, #310, PR #377). Tap-to-place is gone (#19, PR #356), and since #347 (PR #416, merged 07:02) any other marker is a gentle miss. The Gemini → Groq identify code is still in `src/server/ai/classify.ts` with its recorded real responses in `fixtures/ai/`, but nothing on the server calls it.
- **The place line isn't AI-written either.** A Local's place line is its hex's first fact, as we wrote it from Wikipedia (`placeLoreOf` in `src/server/finds.ts`; `pipeline/place-facts.json`, "hand-written in our own words", `ATTRIBUTION.md`). A hex with no facts gets "Nobody has written about this place yet." The line shows in the field journal, not on the pop-out card (`CollectionScreen.tsx`).
- **No duck.** It scored the plush cone itself at 0.52–0.60 (PR #299). The table has the plush cone and the potted plant (an orchid, `tools/detector/README.md`).
- **The demo APK talks to Vercel** (`https://off-the-grid-xi.vercel.app`, with Postgres on Tiger Cloud). A laptop fixtures server is the fallback (`docs/demo.md`, `docs/deploy.md`, PR #407).
- **Merged since then:** the next-goal chip (#292) and the walk pausing at a stir (#291); the box around each detected object (#306); shake to develop (#289) with the tier hint (#290); the pop-out at 25 cm (#20) with sound and haptics (#288); the tier border and AR halo (#63); "Met ×N" (#305, #308); the field journal (#70) with tappable badges (#362) and stamps that carry their place (#395); the district shop (#232, #233, #234); the leaderboard and player profiles (#370, #371).
- **Not merged at 07:05:** Off the Grid on the phone, meaning offline Interact and develop on return (#60, open); the character wearing cosmetics on the map (#235); cosmetic and Waypoints art (#237); the XP and level-up reveal after the pop-out (#69, PR #385 open); `/live`, footfall and Auth0 (#30, #31, #29).

---

## 1. Pitch (2 minutes)
#51 asks for a 2-minute script. This one runs 2:00 at no more than 2.5 spoken words a second, with each beat's words counted. It leaves out the cut beats: "Met ×N", the shop, the profile tap and the sponsor moment. They're in the [3-minute appendix](#if-you-have-3-minutes) below, with where each one goes.

### Stage setup (before the clock starts)
1. **Phone:** a release APK built from `main` and pointed at Vercel (`docs/demo.md` §1), with the phone pass (#411) run on it. Vercel runs current `main`: `GET /api/leaderboard` answered 401 without device headers at 07:00, so the route is live. Tiger has been seeded with `npm run db:seed-demo` (#370; PR #408 says so).
2. **The stage player is a new player with the notices already dismissed.** Clear storage, then OK "Before you set off". Tap **Walk** until the walk ends at the Diamond, so "Careful: a hidden gem nearby" has been seen and dismissed and won't interrupt the walk on stage (#64). Then long-press **Walk** → Debug → **Forget revealed hexes**, and force-stop and relaunch (`docs/demo.md`, #365). Meet nothing in setup. The 3-minute version needs more setup (see the appendix).
3. **Interact at the first stir, not at the Diamond.** About 4 s in, the walk pauses in the Bartolomé House hex (PR #318; the cell order of `fixtures/tracks/demo-walk.json`), and a find is posted with the player's current cell (`mapSession.place()` in `mobile/src/map/session.ts`). The hex's rarity is 76 of 100 (`fixtures/rarity/sample.v1.json`). After the street-furniture −1 nudge, the cone rolls common 50%, uncommon 40% and rare 10% there. At the Diamond (rarity 31), it rolls 95% common (`rollTier` in `src/server/progression.ts`). A tier above common makes the colour bleed and the halo visible. The cone's place line there is "Bartolomé House opened in 1881 as the Winter Street Hospital for Infectious Diseases."

### Opening (0:00–0:15)
**Say** (36 words): "Most of us walk the same few streets, and never see the places nobody photographs or writes about. Off the Grid sends you there: off your own grid, off the popular grid, and off the network."

Hold up the phone on the map.

### Core demo (0:15–1:35)

**0:15–0:30 · The map**
- **Do:** tap **Walk**, and when it stops, **Open AR**.
- **The judges see:** the pixel hex board of the streets around Weston Park and the Diamond, drifting gently (#386). The adventurer sets off, and about 4 s later it stops in a hex it has never entered: "Something stirs here". The one-line chip above the buttons shows a single next goal, such as "Something rare sleeps somewhere quiet" with an arrow towards the nearest hint hex.
- **Say** (35 words): "This is the real map around the Diamond. On stage the walk is simulated. Only a hex you've never entered wakes up, so the walk stops there, and the chip always shows one next goal."
- *Source:* PR #205, #222 (the map); PR #318 (#291: first stir in 4 s, pauses at each stir); PR #315 (#292, `mobile/src/map/nextGoal.ts`).

**0:30–0:40 · AR**
- **Do:** point the phone at the table.
- **The judges see:** within a second or two, a "!" floats over the cone and a thin box hugs it. Then the plant gets its own "!" and box.
- **Say** (22 words): "That '!' comes from a detector running on the phone, taught with a few photos of our props. It needs no signal."
- *Source:* PR #210 (#19), PR #351 (#306), PR #377 (#310), PR #356 (#19: only the detector places a "!").

**0:40–0:55 · Interact, then shake to develop**
- **Do:** centre the cone in the brackets (they turn amber) and press **Interact**, then shake the phone.
- **The judges see:** the "!" and the box vanish for a moment, and a print of the AR view appears with "Shake to develop". Each shake moves it on with a tick. Once the server answers, the tier's colour bleeds into the silver, and the print resolves with one pulse per tier step: 1 for common up to 4 for legendary. A legendary also holds 400 ms longer.
- **Say** (33 words): "Interact never opens the camera: it grabs the AR view. Shake to develop it. The colour bleeding in and the number of pulses tell you how rare it is before you see it."
- *Source:* PR #345 (#20, the grab), AGENTS.md P2, PR #388 (#289), PR #400 (#290, `mobile/src/find/tier-hint.ts`).

**0:55–1:10 · The pop-out**
- **The judges see:** Conekin pops out where the "!" was, about 25 cm tall. It overshoots, squashes, bobs, then turns to face you, with a squeak at the overshoot, a bump on landing and a buzz. Its card has a border in its tier's colour; in AR an uncommon Local has a faint rim, and a rare or legendary one a glow. The card drops "Kerbkin Badge" (its family's badge) and "+N Waypoints".
- **Say** (34 words): "Conekin lives in the cone. The phone already knew it was a cone, so the server just rolls its tier from how undocumented this hex is. A first meeting drops a badge and Waypoints."
- *Source:* PR #345, PR #353 (25 cm, at least 0.4 m from the lens), PR #352 (#288), PR #384 (#63), PR #321 (#307), `src/server/loot.ts` (badge names).

**1:10–1:25 · The journal and badges**
- **Do:** close AR (✕), tap **Journal** and scroll to Conekin. Then tap a "Not yet" badge.
- **The judges see:** the "Field journal". Conekin's page has a tier-coloured border, its lore, the place line in quotes, and a stamp with the date, the OS grid reference and the place. Unmet Locals are "???" silhouettes. The badge sheet says "Meet any … They live in …" and "0 of 1 … met".
- **Say** (30 words): "Every Local is stamped with where you met it, down to the grid reference, with one sourced fact about the place. Empty badges tell you what to look for next."
- *Source:* PR #297 (#70), PR #373 (#362, `mobile/src/journal/badges.ts`), PR #406 (#395), PR #150 (#114, the OS grid reference), `pipeline/place-facts.json`.

**1:25–1:35 · The leaderboard**
- **Do:** go back to the map and tap **Leaderboard**.
- **The judges see:** about 30 players ranked by XP, each with a level, a title and a local-status stamp ("Sheffield Local" in ink outline, "Sheffield Legend" in solid ink), with the stage player boxed.
- **Say** (24 words): "Find Locals in five parts of Sheffield and you're a Sheffield Local; twelve makes you a Legend. These players are seeded for the demo."
- *Source:* PR #392 (#370: `localStatus` 0 / 5 / 12 res-7 areas in `fixtures/progression/default.v1.json`; 30 seeded players), PR #408 (#371).

### Off the Grid (1:35–1:48)
**Default, while #60 isn't merged.** Say (31 words): "Third, no signal. The map and detector already run without it. The server pays offline finds a tier rarer and double Waypoints; holding them on the phone is our next merge."
- *True today:* the server's +1 tier and ×2 Waypoints for `offline: true` (`src/server/finds.ts`, `fixtures/progression/default.v1.json`); the phone's upload queue (PR #214, #59); "!" markers in airplane mode (#411 step 22, pending). *Not wired yet:* Interact doesn't go through the queue (`ArScreen.tsx` calls `submitFind` directly), so no find from the app is ever sent as offline (#60).

**Only if #60 merges and passes on the phone before 09:00:** do the cone's Interact at 0:40 in airplane mode. The card waits undeveloped, then develops when airplane mode goes off, one tier rarer with double Waypoints (#60's criteria). Say (18 words): "We made that find with no signal. It waited, and came back a tier rarer with double Waypoints." The airplane-mode toggle costs time, so take the leaderboard's 10 s.

### Close (1:48–2:00)
**Say** (30 words): "Expo and ARCore, an on-device YOLOE detector, a Next.js server and open data. Four of us, plus Claude Code agents that wrote the tests first, traced in Entire. Thank you."

### If you still run long
Cut the leaderboard (–10 s), then the badge tap in the journal (–5 s). Never cut Interact → shake → pop-out.

### Pre-demo checklist
- [ ] Phone pass (#411) done on the stage APK; failed beats cut from the script
- [ ] `curl -s https://off-the-grid-xi.vercel.app/api/ping` prints `{"ok":"pong"}`; Vercel runs current `main` (`docs/deploy.md` → Redeploy main)
- [ ] Tiger seeded (`npm run db:seed-demo`, #370): the leaderboard shows about 30 players
- [ ] Stage player set up as above: a new player who has met nothing, with both notices dismissed. For 3 minutes, as in the appendix
- [ ] Debug → Forget revealed hexes, then force-stop and relaunch (`adb shell am force-stop com.locals.mobile`; #365)
- [ ] Sound on (silent mode mutes the sounds; the haptics still play, PR #352), vibration on, no `adb`/`uiautomator` polling
- [ ] The plush cone and the plant on the table, well lit, about an arm's length away
- [ ] `FACTORY_MODE=freeze`
- [ ] Fallback ready: a laptop with `DEMO_MODE=fixtures npm run dev` and an APK built with `EXPO_PUBLIC_SERVER_URL=http://127.0.0.1:3000`, plus `adb reverse tcp:3000 tcp:3000`. The URL is baked into the APK, so the Vercel APK can't use the laptop (`docs/demo.md`)
- [ ] Backup video uploaded, and its link checked in a private window

### Known fragile points
- **Unchecked on the phone:** see #411. Its table also lists what can't be shown: "Still developing…" can't be triggered at the table, and the server has no dead-zone hexes.
- **AR closes by itself on the S24:** a native out-of-memory abort in ARCore (#365). AR now runs without depth, and a fresh process before the demo guards the rest. If AR closes, relaunch.
- **No surface:** with depth off, ARCore finds no surface more often (PR #380). Then the Local's flat card picture pops out instead of a 3D model, with the same tier halo (#20 criterion 4, #349, #413). Carry on.
- **The detector:** it needs light. A "!" disappears after about 2 s unseen (#310), orange things near the edge of the frame are ignored on purpose (PR #299), and 7 of 22 hard-negative photos still get a false cone "!" (PR #377).
- **The tier is random on Vercel:** a common Local has no halo. `DEMO_FORCE_TIER` works only under `DEMO_MODE` on the laptop; Vercel refuses `DEMO_MODE` (#329, `docs/deploy.md`).
- **First-time sheets:** "Before you set off" and "Careful: a hidden gem nearby" each show once (#64). Clear both during setup.
- **The shop needs Waypoints (3-minute version only):** see the appendix. With fewer than 15, **Buy** says the player has too few Waypoints.
- **On the laptop fallback without `DATABASE_URL`**, the leaderboard serves an 8-player fixture, not the 30 seeded players (PR #392).

### If you have 3 minutes
These are the beats cut from the 2-minute script, in the order they were cut, with where each one goes. All four together come to 3:00: 2:00 + 15 s (shop) + 5 s (profile) + 10 s (Met ×N) + 30 s (sponsor moment). Moving them in pushes the later timings back by the same amount.

**Extra stage setup for "Met ×N" and the shop.** A repeat pays nothing, a common find pays 5 Waypoints, and the cheapest cosmetic costs 15 (`fixtures/progression/default.v1.json`, `catalogue/economy.v1.json`, `src/server/finds.ts`). A new player who meets the cone and the plant on stage usually ends up with 10, too few to buy anything. So, after step 2 of Stage setup and before **Forget revealed hexes**, prepare the player:
- **It has met Pottle (the plant) but not Conekin (the cone).** The plant is then the "Met ×N" beat, and the cone is still the new find. Open AR with the cone out of view and Interact on the plant.
- **It has at least 10 Waypoints before the cone** (the cone adds at least 5). Meeting Gargle and Grindylow from a Cathedral photo and a river photo on a laptop screen earns more, if the detector picks them up (#411 step 21). Check the Waypoints in the HUD.
- If the balance is short on the day, show the shop without buying.

**+0:15 · The shop** (goes after the journal)
- **Do:** back on the map, tap **Shop**, which only shows in a district with a shop. Buy the Weston Park Bobble Hat (15), then tap **Wear**.
- **The judges see:** the district name, the Waypoints balance and its 4 cosmetics, drawn as placeholder swatches until #237's art. The balance drops by 15, and the hat says "Wearing".
- **Say** (23 words): "Waypoints only come from playing, never money. Each district has its own shop, and it only opens while you're standing in that district."
- **Don't say** that the character wears it on the map: that's #235, which isn't built.
- *Source:* PR #302 (#233), PR #358 (#234), PR #363 (#232), SPEC.md → Economy.

**+0:05 · A player's explored areas** (goes at the end of the leaderboard)
- **Do:** tap a "Sheffield Legend".
- **The judges see:** their profile, with a small map of the res-7 areas they've met Locals in, each shaded and labelled with its find count.
- **Say** (10 words): "Their map only ever shows areas a few kilometres across."
- *Source:* PR #408 (#371), AGENTS.md P1. An H3 res-7 cell averages about 5 km² (h3-js `getHexagonAreaAvg(7)`).

**+0:10 · A repeat: "Met ×N"** (goes after the pop-out)
- **Do:** tap the plant's "!".
- **The judges see:** Pottle pops out beside Conekin. Its card says "Met ×N" and nothing else.
- **Say** (23 words): "Meet one again and it still comes out, but it only counts. No badge and no Waypoints, so nobody can farm a cone."
- *Source:* PR #339 (#308), PR #367 (#305, `mobile/src/find/drop.ts`).

**+0:30 · Sponsor moment** (the `/submit` template's slot; goes before the close). What's true for each track we might enter:
- **Gemini:** we built and tested a Gemini identify (`gemini-3.5-flash-lite`, structured output, Groq on a 429; `src/server/ai/classify.ts`) and recorded real responses (`fixtures/ai/gemini/`). Then we took it off the find path, because the on-device detector was faster and works offline (#307, #19, #347). Since 07:02 nothing calls it. #51's note says the Gemini prize needs the Gemini path in the pitch; that claim is now weak, so it's your call.
- **Entire:** session capture, Graph and the judge path (section 3, How we built it; `README.md` → Judging our Entire trace).
- **Tiger Cloud:** the deployed server's Postgres (`docs/deploy.md`).

---

## 2. Suggested DEMO.md fix (for Haris)
`DEMO.md` is Haris's, so here are the changes rather than an edit, checked against `main` at `8ff87a3`.

| DEMO.md says | True on `main` | Suggested wording |
|---|---|---|
| "Pitch (2 minutes)" | #51 asks for 2 minutes; the script in section 1 fits 2:00, with the cut beats in a 3-minute appendix | Keep 2 minutes, and time it in rehearsal |
| Step 1: "Tap **Simulate walk**", "walks … into a new hex at the Diamond" | The button is **Walk** (`mobile/src/ui/states.tsx`). The walk pauses at its first stir about 4 s in, at Bartolomé House (PR #318) | "Tap **Walk**: about 4 s later the adventurer stops in a hex it has never entered" |
| Step 3: "**Gemini identifies the object against our catalogue of 22 families**" | **False.** The detector's "!" names the Local, and the server looks it up without an AI (#307, #310, #19, #347) | "This isn't a photo. It grabs the AR view, and the detector on the phone already knows it's a cone, so the server looks up its Local and rolls the tier." |
| Step 4: the Local's line, "written from sourced Wikipedia facts only" | The line is the hex's **first** fact as we wrote it, with no AI, and it's in the journal, not on the pop-out. The quoted Diamond line is that hex's third fact; its first is "The Diamond was completed in September 2015 for £81 million, the University of Sheffield's largest ever capital investment." | Read the line in the journal: "Every Local tells you one true thing about where you met it, from facts we wrote from Wikipedia and sourced." |
| Step 5: "Open the collection" | It's the **Field journal**, and stamps carry the place too (PR #297, #406) | "Open the Journal: Conekin, stamped with the date, the grid reference and the place" |
| "Chapel Heights … its Locals are legendary" | Its rarity is 100, so its band rolls common 5%, uncommon 20%, rare 50% and legendary 25%, before the category nudge (`fixtures/progression/default.v1.json`) | "a quarter of its Locals are legendary" |
| "your snapshot saves undeveloped and develops with a bonus tier when you're back online" | Not on `main`: #60 is open. The server side is in | Use section 1 → Off the Grid |
| Close: "Gemini for identify and lore" | Neither runs in a find | "an on-device YOLOE detector, and open data for rarity" |
| Pre-demo: "Server running on the demo laptop: `DEMO_MODE=fixtures npm run dev`, then `adb reverse`" | The demo APK talks to Vercel; the laptop is the fallback (`docs/demo.md`, PR #407) | The checklist in section 1 |
| Fragile points: "Real AI … rate-limits", "Fixture lore … the Diamond's" | No find reads an AI fixture (PR #407's `docs/demo.md`, PR #416) | Drop both. Add the S24 relaunch (#365) and the shop's Waypoints |
| Talking points: "**Gemini:** … identifies the object against the catalogue and writes the place line" | Built, tested and unused | Use the "Which parts are AI?" answer in section 4 |
| Talking points: "Other players would see only a ~1 km area"; "Next: … a live map of finds (phase 4)" | A res-7 cell averages about 5 km². The leaderboard and profiles have shipped; `/live` hasn't | "areas of a few square kilometres"; Next: section 3 → What's next |
| Devpost draft: "Google Gemini identifies each snapshot …"; "Interactions made with no signal develop when you're back online" | As above | Use section 3 |

**Also stale in `README.md` (Haris's, flagged only):** "The server identifies the object as a **species** … or as one of **22 families**". Also "written by the AI from sourced facts only", and the **AI** row of "How it works" (Gemini identifies the object). The "about 1.2 km" res-7 area is about 1.4 km a side in h3-js 4.5. And "Level up" reads as if the reveal after a pop-out shipped, but #69 is still open; XP, level and title show in the HUD and on the leaderboard. The app's launcher name is "Locals" (`mobile/app.json`), while the README and Devpost say "Off the Grid". #51's first criterion asks for one name.

---

## 3. Devpost text

**Tagline.** A pixel-art AR game for Android that rewards you for walking where nobody goes.

**Inspiration.** Most of us walk the same few streets. The places nobody photographs or writes about are the ones we never see, and every map and game sends us back to the popular ones. HackSheffield's theme was "Off the Grid", so we built a game that pays you to go there.

**What it does.**
- **Explore.** The map is a pixel hex board of the real streets from Weston Park to the Cathedral. On stage the walk is simulated along a recorded route; a Debug toggle uses the phone's real location. Only a hex you've never entered wakes up: "Something stirs here". The walk stops there, and a chip always shows one next goal.
- **Spot.** Hold the phone up in AR. A detector running on the phone puts a "!" and a box over each object it recognises: a traffic cone, a potted plant, Sheffield Cathedral or a river. It needs no signal.
- **Interact.** Interact grabs the AR view in place; it never opens the camera app. You shake the phone to develop the print, and its colour and the pulses you feel hint at the rarity before you see it.
- **Meet the Local.** A creature that lives in that object pops out at about 25 cm tall, with sound and haptics. A first meeting drops a family badge (and a place badge for your first Local in a named place) and pays **Waypoints**. Meeting it again pops it out with "Met ×N", for no reward, so nothing can be farmed.
- **Rarity from the real world.** Each hex is scored by how documented it is: photos, Wikipedia articles and named map features. Its Local's tier (common, uncommon, rare, legendary) is rolled from that, so the least documented corners hold the rarest Locals. Where nobody has written about a place, the Local says so.
- **Collect and spend.** The field journal stamps each Local with the date, the OS grid reference and the place, plus one sourced fact about it. Unmet Locals are silhouettes, and empty badges say how to earn them. Waypoints buy cosmetics in each district's own shop, which only opens while you're in that district.
- **Compare.** A leaderboard ranks players by XP. Finding Locals in 5 or 12 parts of Sheffield makes you a "Sheffield Local" or a "Sheffield Legend", and a player's profile maps the areas they've explored. The players you'll see are seeded for the demo.

**How we built it.**
- **App:** Expo SDK 58 (React Native 0.88) with ViroReact 3.3.0 on ARCore. The hex map is drawn with Skia from a tile atlas our own tools generate (`tools/map/`). The shake uses `expo-sensors`, and six sounds are synthesized by a script (`tools/sfx/`).
- **On-device detector:** YOLOE-26n, an open-vocabulary YOLO, exported to an 11 MB ONNX model and run by ONNX Runtime (`@reactvision/react-viro-onnx`) on the AR session's own camera feed, at up to 5 detections a second. It has 36 classes. The plush cone and the plant each have a **visual prompt** built from frames we took with the phone (4 and 6), plus a text prompt so real road cones count too. The church class adds a visual prompt from 17 CC photos of Sheffield Cathedral. A "!" appears only after 3 of the last 5 detections clear a per-species floor near the middle of the frame, and a hit test at the box's bottom-centre anchors it on the table. On our photo sets, real cones with a "!" went from 7/37 to 33/37, and plant frames from 5/44 to 38/44 (PR #377, `tools/detector/`).
- **Server:** Next.js 16 route handlers on Vercel, Postgres on Tiger Cloud, and Zod 4 contracts shared by the app and the server. Each contract is validated against recorded fixtures.
- **Location privacy:** the phone turns its position into H3 cells (resolution 9, about 200 m a side) and sends only cell ids. Your revealed hexes never leave the phone, and other players only ever see resolution-7 areas (about 5 km²). Tests enforce it: no request schema may have a latitude or longitude key, and the leaderboard and profile responses may not contain a res-9 hex, a coordinate or a device id.
- **Rarity:** a Python pipeline (`pipeline/rarity.py`) scores the 43 demo hexes by Geograph photos (through their Wikimedia Commons copies), geotagged Wikipedia articles and named OpenStreetMap features. Each signal is log-normalised against its 99th percentile, the three are averaged, and the result is percentile-ranked: the Winter Garden scores 0 and Chapel Heights 100. The server rolls the tier with a seed, from odds per rarity band, a ±1 nudge by category and +1 for an offline find. Credits shows the odds.
- **Place facts:** up to 3 per hex, written in our own words from Wikipedia articles, each with its source (`pipeline/place-facts.json`). Terrain comes from ESA WorldCover, Copernicus DEM, Overture Maps and OpenStreetMap (`ATTRIBUTION.md`).
- **Creatures:** 17 low-poly GLB models, each a small three.js module built with our `/creatures` Claude skill. They're checked against a house style (shadows shift hue, never grey or black) and animated in code. Nothing is generated at runtime.
- **The agent factory:** we wrote GitHub issues with testable acceptance criteria, and headless Claude Code workers on our laptops claimed them.
  - Every issue started with a tests-first commit, then the feature, then a gate: install → build → typecheck → lint → **red proof** (the new tests must fail without the feature) → tests → hygiene.
  - A fresh-context reviewer then reviewed the exact head commit (at most 2 fix rounds), the runner merged, and a post-merge demo check ran.
  - App work ran interactively, as a human with Claude and the phone, through the same gate and reviewer.
  - **By 07:05 GMT:** 179 PRs merged in 15 hours, the first at 15:59 GMT. 50 came from headless factory workers, 34 of them between midnight and 07:00. Of the 48 factory PRs the reviewer saw, 40 were clean on the first round. The runner recorded $34.18 of agent cost across 40 factory PRs, a mean of $0.85 each.
- **Entire:**
  - **Capture:** sessions were captured with commit trailers where Entire could run. 33 commits on `main` carry an `Entire-Checkpoint` trailer: 31 from Rand's machine and 2 from Haris's.
  - **Graph:** Graph also ran with capture off, on Caden's laptop. Its first query took 7.0 s, including 5.8 s to build the index, and `def` returned whole function bodies with no file reads.
  - **What we learned about prompts:** telling the agents they *may* use Graph didn't work. On #18 they made 0 graph calls (17 Bash, 13 Read, 8 Grep). After we made it a MUST (#130), on #109 and #114 both the tests agent's and the reviewer's first call was `entire graph query` (`docs/entire-log.md`).

**Challenges we ran into.**
- **The detector didn't see our cone.** The text-prompt model scored the plush cone at 0.00–0.10, so no "!" ever appeared (PR #299). A visual prompt from 4 phone frames fixed the plush cone, but then real road cones scored a median of 0.04. Giving each prop both a visual and a text prompt fixed both. The duck had to go, because it scored the cone at 0.52–0.60. Orange chairs at the edge of the view scored as cones, so only the middle of the frame counts. 7 of 22 hard-negative photos still get a false cone.
- **ARCore ran out of memory on the S24.** AR would close by itself. Traced through logcat and tombstones, it was a native out-of-memory abort in ARCore's tracking thread: after a depth reconfigure at AR start, the thread allocated without limit for about 3 s, and Android killed 43 processes. We turned depth off, cut the map's GPU memory by 58 MB, and start the demo from a fresh process (#365, #369).
- **The disk.** Every factory sandbox installs about 2 GB of dependencies. One laptop kept filling up, and gates failed with `ENOSPC` (PR #352, PR #287). The fix: a sandbox installs once, not twice (#283).
- **A full factory overnight.** With parallel workers sharing laptops through the night, database tests timed out under load (#140, #180). A merge from `main` that added a dependency didn't reinstall it (#252). The Windows workers needed their own fixes (#183, #383).
- **Letting go of the AI.** Identifying every snapshot with Gemini added a round trip and needed signal, when the detector had already named the object. We decided to trust the detector (#307), removed tap-to-place (#19), and finally took the AI out of finds altogether (#347).

**Accomplishments that we're proud of.**
- The whole loop runs on a real phone: on-device detection, an in-place grab, shake to develop, and a Local popping out of the object with sound and haptics.
- Privacy is enforced by tests, not just promised: the server never sees a coordinate.
- Rarity comes from open data, so it's honest. In a place nobody has documented, the Local says "Nobody has written about this place yet."
- 179 merged PRs in 15 hours, each feature behind tests written before it.
- The creature models, map tiles and sounds are all made by code we own, so there are no licence questions.

**What we learned.**
- For odd props, visual prompts beat text prompts, and text prompts carry over to the real objects. Use both.
- A detector you can trust beats a model call on the hot path: it's instant, and it works with no signal.
- Agents follow "MUST", not "may".
- Disk and memory limit an agent factory, and AR on a phone, before CPU does.
- Phone checks lag behind merges, so plan a full on-phone pass before the demo (#411).

**What's next.**
- Off the Grid finds made with no signal, held on the phone and developed on return (#60).
- Your character wearing what you buy (#235), with art for the cosmetics (#237).
- The XP and level-up reveal after each find (#69).
- A live map of finds and popular paths from shared footfall (#30, #31), and real accounts (#29).
- All of Sheffield, then other cities.

**Built with:** android, expo, react-native, viroreact, arcore, yoloe, onnx-runtime, skia, three.js, h3, next.js, typescript, zod, postgresql, tiger-cloud, vercel, vitest, playwright, claude-code, entire, openstreetmap, wikipedia, geograph, overture-maps, esa-worldcover, copernicus-dem.

**Disclosure line** (put it in the description, near the video): "The leaderboard is seeded with 30 demo players (`npm run db:seed-demo`). The video's legendary Grindylow clip uses a demo-only tier override (`DEMO_FORCE_TIER`, #329), which only works in local demo mode. The deployed server refuses that mode, and everyone else's tiers roll normally."

---

## 4. Judge Q&A

**1. Do you know where I walk?**
No. The phone turns your position into H3 cells and sends only cell ids, never a latitude, a longitude or a trail. The hexes you've revealed stay on your phone. Other players see only resolution-7 areas of about 5 km². Tests enforce it: no request schema may have a coordinate key, and the leaderboard and profile routes are tested for no res-9 hex, coordinate or device id (AGENTS.md P1, PR #392, PR #408). Snapshots are never shown to other players, and since #347 they're never sent to an AI.

**2. Why isn't this just Pokémon GO?**
Nothing roams, and nothing is thrown or caught; there are no battles, evolutions or trades. A Local lives in a real object you can touch. Its rarity comes from how undocumented the place is, not from a spawn table. The game only wakes places you've never been, so it pushes you off your usual routes (SPEC.md → Out of scope, Game rules).

**3. How does rarity work?**
Each hex gets a documentation score from its Geograph photos, geotagged Wikipedia articles and named OpenStreetMap features, ranked 0 to 100 across the demo area (`pipeline/rarity.py`). The server rolls the tier with a seed. The odds come from the hex's band: at rarity 0 they're common 70%, uncommon 25%, rare 5%, and at 90 and above, 5% / 20% / 50% / 25%. A ±1 category nudge applies (an oddity or an industrial relic moves up a tier, street furniture down one), plus +1 for an offline find, capped at legendary. Credits shows the odds (`fixtures/progression/default.v1.json`, `src/server/progression.ts`).

**4. What works with no signal?**
The map, the walk, your revealed hexes and the cached hint washes. AR, too, with the detector's "!" and boxes, which run on the phone (#62, #19; on-phone check: #411 step 22). Interact needs the server today. The server already pays an offline find one tier rarer and double Waypoints, and the phone's upload queue is built (#59), but wiring Interact into it is #60, which isn't merged.

**5. Which parts are AI?**
- **On the phone:** the object detector, YOLOE-26n, with prompts made from our own photos.
- **Not in the game any more:** a Gemini identify with a Groq fallback, built and tested with real recorded responses, then taken off the find path because the detector was faster and works offline (#307, #347).
- **Not AI at all:** the place lines are facts we wrote from Wikipedia. Tier rolls are seeded maths.
- **Written by AI:** almost all of the code, by Claude Code agents, plus the code that builds the creature models, map tiles and sounds. Humans wrote the issues, made the design calls and tested everything on the phone. Nothing is generated at runtime.

**6. Was everything we saw real?**
- **Live:** the phone, against the deployed server.
- **Simulated:** the walk, along a recorded route. Real location is a Debug toggle (#326).
- **Prepared:** the stage player is a new player with the first-run notices already dismissed. In the 3-minute version, it also has some Waypoints and one Local already met.
- **Seeded:** the leaderboard's 30 players. Each is marked `demo` and can't be signed into, and `npm run db:seed-demo -- --remove` deletes exactly their rows (#370).
- **Staged:** the video's legendary Grindylow, with a demo-only tier override that only works in local demo mode, logs every forced roll, and that the deployed server refuses (#329).

**7. Can't I cheat or farm it?**
Farming, no: a repeat meeting pays no Waypoints and drops no badge, and a purchase is checked against the district you're standing in and can't be charged twice (#308, #233). Cheating, yes, with effort: the server trusts the detector's label, and the shared secret ships in the APK. SPEC.md accepts that for a hackathon; real accounts were the plan (#29).

**8. Four people and 179 PRs in 15 hours: is the code any good?**
Every factory issue starts with a commit of its acceptance tests. The gate proves those tests fail without the feature, then runs build, typecheck, lint, tests and hygiene. Next, a fresh-context reviewer reviews the exact head commit, at most twice. Of the 48 factory PRs it reviewed, 40 were clean on the first round. Where a house rule can be checked, a check enforces it: a lint rule bans camera libraries in the app, and contract tests ban lat/lng keys (AGENTS.md P1, P2). The repo, the reviews and the Entire trace are all open to judges (`README.md` → Judging our Entire trace).

---

## 5. Backup video shot list
From `/submit`: record it in `DEMO_MODE=fixtures`, keep it under the time limit (check Devpost's; aim for 2:30–3:00), upload it, and check the link in a private window.

**Setup.**
- Record the phone with Android's screen recorder, with device audio on, so the sounds come through.
- A second camera over the shoulder shows the shake and the table.
- For the legendary clip you need the laptop server, because Vercel refuses `DEMO_MODE`. Run `DEMO_MODE=fixtures` with `DEMO_FORCE_TIER=grindylow=legendary`, and use an APK built with `EXPO_PUBLIC_SERVER_URL=http://127.0.0.1:3000` plus `adb reverse` (`docs/demo.md`).
- If `.env` has the Tiger `DATABASE_URL`, fixtures mode uses that database, so the leaderboard shows the seeded players. Without it, you get the 8-player fixture.
- Simplest: film the whole video in that one setup.

| # | Shot | ~Length | What's on screen | Notes |
|---|---|---|---|---|
| 1 | Cold open | 0:08 | A quiet Sheffield back street, then the phone on the map | Optional street footage; voice-over with the opening line |
| 2 | The walk | 0:12 | **Walk**, the stop at the first stir, the next-goal chip, **Open AR** | Screen recording |
| 3 | "!" and box | 0:10 | The "!" and box land on the cone, then the plant | Both cameras: the table and the screen |
| 4 | Interact and shake | 0:15 | Interact, "Shake to develop", the colour bleed and the pulses | Over the shoulder for the shake; screen for the print |
| 5 | The pop-out | 0:15 | Conekin at 25 cm, the squeak and bump, the tier border, "Kerbkin Badge", "+N Waypoints" | Sound on |
| 6 | A repeat | 0:08 | Tap the plant's "!": Pottle, "Met ×N" | |
| 7 | Journal and badges | 0:15 | Conekin's page, the stamp and place line, silhouettes, then an empty badge's sheet | |
| 8 | The shop | 0:12 | **Shop**, buy the Weston Park Bobble Hat, **Wear** | Needs 15+ Waypoints (section 1) |
| 9 | Leaderboard | 0:12 | The ranked list, a "Sheffield Legend", their explored-areas map | On-screen caption: "Seeded demo players" |
| 10 | Legendary Grindylow (staged) | 0:12 | A "!" on a river, Interact, the legendary bleed and 4 pulses, the halo | Caption: "Staged: tier forced to legendary for filming (#329)". If it's a river photo on a laptop screen, say that too. The tethered phone needs the laptop at the river otherwise |
| 11 | No signal | 0:10 | Airplane mode on, AR reopened, the "!" still lands on the cone | True today (#411 step 22). Only if #60 has merged and works: the offline find developing on return |
| 12 | How it's built | 0:20 | A PR with its factory review and `GATE PASS` line, `entire graph query` in a terminal, the detector's before/after table | Screen captures from GitHub and a terminal |
| 13 | Close | 0:08 | The name, the team, the repo URL | Voice-over with the closing line |

Total about 2:40. Captions are part of the video, not the app: the app itself never shows a demo marker (AGENTS.md C2).

---

## 6. The numbers, and how to re-check them
Run these from the repo root before submitting; the counts grow with every merge.

| Number (07:05 GMT) | Command |
|---|---|
| 179 merged PRs, the first at 15:59 GMT on 28 Nov | `gh pr list --state merged --limit 500 --json mergedAt --jq 'length, (map(.mergedAt) \| min)'` |
| 50 from headless factory workers, 34 merged between 00:00 and 07:00 | PRs whose branch starts `agent/` or whose body says "Opened by factory worker"; count `mergedAt` ≥ `2026-11-29T00:00:00Z` |
| 48 had a factory review, 40 clean on round 1 | each PR's `<!-- factory:review round=N … action_required=M -->` comments (`gh api repos/<repo>/issues/<N>/comments`) |
| $34.18 recorded agent cost over 40 factory PRs (mean $0.85, max $3.19) | the `cost_usd=` in each `<!-- factory:summary … -->` comment; it's the cost on the machine that ran the issue |
| 117 of 179 merged PRs carry a factory review comment | the same comments across every merged PR |
| 33 commits on `main` carry an `Entire-Checkpoint` trailer (31 Rand, 2 Haris) | `git log origin/main --no-merges --format='%an%x09%(trailers:key=Entire-Checkpoint,valueonly)' \| awk -F'\t' '$2!=""{print $1}' \| sort \| uniq -c` |
| Graph: a 7.0 s cold query (5.8 s index); 0 graph calls on #18; first call a graph query on #109 and #114 | `docs/entire-log.md` |
| Detector: cones 7/37 → 33/37, plant 5/44 → 38/44, false cones on 7/22 hard negatives | PR #377, `tools/detector/README.md` |
| Rarity 0 (Winter Garden) to 100 (Chapel Heights) over 43 hexes; Bartolomé House 76 | `fixtures/rarity/sample.v1.json` |

Still to do for the Entire evidence (`/submit`, `docs/entire.md` → Judging): the token table (`scripts/factory/entire.sh tokens`), a work summary (`entire.sh dispatch`), a judge dry run (#260), and read access for the judges (#259).
