# Screen mockups

Phone-size HTML screens (412 × 915 dp) with PNG screenshots at DPR 2.625, built on the UI kit (`design/ui/`: `kit/ui.css`, `tokens.json`, the fonts) and the real art. Each designer's files carry a prefix; this file lists the `map-` and `onboard-` screens.

## Map and onboarding
| Screen | Files | What it shows | Implemented by |
|---|---|---|---|
| Splash | `onboard-splash.html` / `.png` | The journal's leather cover, debossed with hex tiles: Coney, the player and Puddles on their tiles under a "!", the title (live text, so the TBD name changes in one place), and "Start exploring" in the thumb zone | #39 |
| Safety notice | `onboard-safety.html` / `.png` | The one-time notice before the first walk, docked over the dimmed map: three rules (look up, no-signal places, tell someone), Bolly saying "Eyes up out there!", one "I'll be careful" button | #64 |
| Map at rest | `map-rest.html` / `.png` | Profile header (level gem, title banner, XP bar), the offline-ready chip, revealed hexes under parchment fog with an ink-hatched edge, the player on the glowing current hex, a hidden-gem hint ("Uncharted?") in the fog, and the Journal / AR / Walk HUD | #16 |
| Simulating a walk | `map-walk.html` / `.png` | The player mid-run north-east on a dotted route, the next hex mid-reveal (the fog opening inside a dashed yellow outline, sparkles, "+1 hex"), the Walk key pressed. There's no "simulated" marker (C2). | #16 |
| Something stirs here | `map-stirs.html` / `.png` | Just arrived in a new hex: it glows, sparkles rise, the player cheers, and the prompt docks above the HUD (Not now / Open AR) while the AR key sparkles | #39 |
| Can't reach the server | `map-offline.html` / `.png` | A "Can't reach the server · retrying" toast with the hex-trail loader, the offline-ready and "2 to develop" chips, a hatched dead-zone hint ("No signal"), and a dock with two saved snapshots, "Try again", and "Develop" disabled until the server is back | #39 ("Can't reach the server"); #60 (the develop half: saved snapshots, "N to develop") |

The offline-ready chip that appears on the map screens is #61's (the release APK cold-starts in airplane mode). The Credits link on the splash opens #64's credits.

## Building
- `node design/screens/map-build.mjs` regenerates `map-assets/`: the board (a copy of the map tiles branch's `design/map/out/preview.png`), the fog sheets, the hint overlays, the current-hex glow, the walk route and target, the splash cover and the player frames. Hex (q, r) on the board is centred at x = 96q + 75, y = 63.582r + 31.791 (odd q) + 15.099 (1 − height) + 66, plus 256 px of sheet padding.
- `node design/screens/map-shoot.mjs [name …]` takes the screenshots.
- The map draws 4 device pixels per map art pixel on the demo phone (1.52381 dp), so tiles never resample; UI chrome stays at the kit's 2 dp per pixel.
- `map-screens.css` holds the layout shared by these screens: the map camera, the info zone, docks and the HUD position.
- The design detector (`impeccable detect`) reports low-contrast text on `onboard-splash` (the title and footer) and `map-walk` (the "+1 hex" floater). These are false positives: it measures against the parchment base colour in `map-screens.css`, but the text actually sits on the leather cover (about 5:1) or carries the kit's 8-way ink outline. They're left as they are.
