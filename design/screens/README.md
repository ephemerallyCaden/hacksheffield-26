# Screen mockups

Phone-size HTML screens (412 × 915 dp) with PNG screenshots at DPR 2.625, built on the UI kit v2, the darkroom print kept as a hand-drawn field notebook (`design/ui/`: `DESIGN.md`, `tokens.json`, `kit/ui.css`, the fonts), and the real art. The chrome is graph paper, hand-inked strokes and one amber accent; the map, the Locals, the player and the loot are the only full colour. Every button is a real `<button>` with `data-go="<screen>"`, which the clickable prototype (`design/prototype/index.html`) uses as its hotspots.

## Map and onboarding
| Screen | Files | What it shows | Implemented by |
|---|---|---|---|
| Splash | `onboard-splash.html` / `.png` | The title (live text, so the TBD name changes in one place) and "A map of the paths less trodden." over the latent board; one hex developed with the player and Conekin under an amber "!"; "Start exploring", Credits, HackSheffield 11 | #39 |
| Safety notice | `onboard-safety.html` / `.png` | The one-time notice before the first walk, a sheet over the dimmed map: three rules (look up, no-signal places, tell someone), Kerbkin saying "Eyes up out there!", one "I'll be careful" button, "Shown once · read it again in Credits" | #64 |
| Map at rest | `map-rest.html` / `.png` | The one-line HUD (level, dual title, XP), the Off-grid ready chip, walked hexes in full colour on an otherwise latent paper map, the player on the amber-outlined hex, an "Uncharted?" hint, and the sheet: Journal / **Walk** / AR | #16 |
| Simulating a walk | `map-walk.html` / `.png` | The player mid-run on a dotted route, the next hex mid-develop (silver) inside a dashed amber outline, the Walk disc busy ("Walking"). No "simulated" marker (C2). | #16 |
| Something stirs here | `map-stirs.html` / `.png` | Arrived in a new hex: it develops into colour, the player cheers, the sheet says "Something stirs here" and the round primary becomes **Open AR** (amber ring, sparkles); Walk moves aside as "Not now" | #39 |
| Can't reach the server | `map-offline.html` / `.png` | A snackbar "Can't reach the server · Finds are saved · retrying" with Try again, the "2 to develop" chip, a hatched "No signal" hint, two saved prints in the sheet with "Develop" disabled until the server is back | #39, #60 |

## AR and the find
The find flow's motion (develop, pop-out, loot) is specified in `design/motion.md` (#40); the AR owner builds it (#12, #18).

| Screen | Files | What it shows |
|---|---|---|
| AR · scanning | `ar-scan.html` / `.png` | Three "!" speech-bubble markers over the cone, the duck and the plant, dashed spots where they meet the table, the aim brackets, "Point at a !", Interact disabled ("No Local in view") |
| AR · ready | `ar-ready.html` / `.png` | The cone's "!" centred: it fills amber, its spot goes solid, the brackets turn amber, and **Interact** wakes |
| AR · no camera | `ar-no-camera.html` / `.png` | Camera access not granted: the view stays latent and a sheet asks "Let AR see the table" (Not now / Allow) |
| Develop | `find-develop.html` / `.png` | The grabbed AR view as a print over the dimmed feed, coming up from latent to silver, "No. ??? · Sheaf Sq · 23:58", "Developing…", "Keep the cone in view" |
| Pop-out | `find-popout.html` / `.png` | A full-bleed moment: Conekin plays its own popout clip out of the cone, lands on its uncommon glow with a burst of sparkles, and its name rises; no chrome, and the loot follows by itself |
| Pop-out storyboard | `find-popout-storyboard.html` / `.png` | The motion spec as a contact sheet: Conekin's popout clip (f05 squash → f35 settle) at one scale on one baseline, and how the glow grows with the tier (motion.md's "find-popout storyboard") |
| Loot | `find-loot.html` / `.png` | A full-bleed moment: Conekin in front of the cone on its uncommon glow, "Sheaf Sq · S1 · 29.11.26", the tier by name and marks, the family badge ("New") and two items, Journal / **Got it** |
| Gentle miss | `find-miss.html` / `.png` | "Nothing stirs here… try something stranger." with a dashed "?" where the player tapped |
| Already met | `find-duplicate.html` / `.png` | The print develops into Conekin with "Met · 23:41"; "You've already met this one here", no loot |
| Still developing | `find-still-developing.html` / `.png` | No signal: the print is saved undeveloped, "1 to develop", "Still developing…" and the "+1 tier" Off the Grid bonus |

## Journal and progress
| Screen | Files | What it shows |
|---|---|---|
| Field journal | `journal-grid.html` / `.png` (+ `-full.png`) | "10 / 15 met"; Locals grouped by role with right-aligned counts, every Local at one scale on a hairline baseline, silhouettes for the unmet, a "New" tag |
| Empty journal | `journal-empty.html` / `.png` | Silhouettes only, and a sheet: "A blank journal" (Not now / Explore) |
| Local card | `journal-card.html` / `.png` | Quackle (rare) as a print on its tier sky, lore, where it was met (Porter Brook · SK 34 86, no signal · +1 tier), its line about the place, what it dropped, Next |
| Level up | `progress-levelup.html` / `.png` | A full-bleed moment: the player cheering, "Level 7", "+40 XP", the XP bar, the new title "Naturalist-Architect" (was Architect-Naturalist, +1 Naturalist), **Continue** |
| Profile | `progress-profile.html` / `.png` | The player, title, level and XP; Locals, hexes, finds and Off the Grid finds; roles with bars (the top two make the title); badges; Credits |
| Credits | `progress-credits.html` / `.png` (+ `-full.png`) | Tier odds as a table, the map's data sources and licences, the fonts and tools |

The offline-ready chip on the map screens is #61's (the release APK cold-starts in airplane mode).

## Building
- `python3 design/screens/tools/build-assets.py` regenerates `assets/` (and the kit's paper grain, graph paper and hatch tiles): the demo hex board from the map pipeline (`mobile/assets/map/demo-board.png`, or the path you pass) with its ground keyed out plus `board.js` (hex centres), each Local's first idle frame in `locals/`, the sprite strips the prototype animates in `sprites/`, and the loot icons from `mobile/assets/icons/`.
- `node design/screens/tools/shoot.mjs [name …]` takes the screenshots (all 21, the two `-full` pages), `design/ui/components.png` and `design/prototype/flow.png`.
- `assets/map.js` draws the board into each `.map`: revealed hexes developed in colour, the rest latent, the player sprite, the current and target hexes, hints and the walk route, all from `data-` attributes (see the file's header).
- `screens.css` holds the layout shared by the screens: the map camera, the AR feed, sprites, pages.
- `ar-feed.svg` is a stylised camera feed that exists only to draw the mockups; in the app the feed is ARCore and the Locals are the GLBs.
