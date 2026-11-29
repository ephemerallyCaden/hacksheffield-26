# Demo area: Weston Park → the Diamond → Sheffield Cathedral

Researched 2026-11-28 for the map art. The mood mock is `mock-board.png`, and the palette is `map-style.json` (`palette.png`).

## Places
| Place | Lat, lng | H3 res 9 | Res-7 parent (public area, P1) | OSM source |
|---|---|---|---|---|
| **The Diamond** (University of Sheffield, 32 Leavy Greave Road): the demo start and the hackathon venue | 53.38162, -1.48214 | `8919420cbb7ffff` | `8719420cbffffff` | way [379085999](https://www.openstreetmap.org/way/379085999), `building=university` |
| **Sheffield Cathedral** (Church Street; OSM addresses it to Campo Lane, its north side) | 53.38323, -1.46927 | `8919420c973ffff` | `8719420c9ffffff` | way [60566221](https://www.openstreetmap.org/way/60566221), `amenity=place_of_worship`, `building=cathedral` |
| **Weston Park** (park centroid) | 53.38250, -1.49000 | `8919420cbabffff` | `8719420cbffffff` | way [16641193](https://www.openstreetmap.org/way/16641193), `leisure=park` |
| · Weston Park pond | 53.38262, -1.48911 | `8919420cbabffff` | | way [16641416](https://www.openstreetmap.org/way/16641416), `natural=water` |
| · Weston Park Museum | 53.38176, -1.49229 | `8919420cb07ffff` | `8719420cbffffff` | way [1218119206](https://www.openstreetmap.org/way/1218119206), `tourism=museum` |

The coordinates come from Nominatim (`nominatim.openstreetmap.org/search?q=…&format=json`), one request per second. A search for "Sheffield Cathedral, Church Street" returns the Cathedral Archer Project (way 203719457) first, so use the way id above. OSM spells the street "Leavy Greave Road".

## Bounding box
The bounds of the three places (the park polygon including the museum, the Diamond and the cathedral) plus 150 m on each side (0.00135° of latitude, 0.00226° of longitude at 53.38° N):

| South | West | North | East |
|---|---|---|---|
| 53.37967 | -1.49498 | 53.38516 | -1.46667 |

It's about 1.88 km × 0.61 km, or 1.15 km².

**The bigger board (#399):** that area reaching out to the city centre and Kelham Island, 150 cells (overlapping the bbox, and the ring round them). Its heart, the cells of the first bbox, keeps pieces of its own (real streets, swaying trees); the rest is drawn from the shared tile variants, its real streets in the fog. Run the pipeline with it: `python pipeline/terrain.py --bbox 53.3725,-1.504,53.3945,-1.456`, then `pipeline/rarity.py` with the same `--bbox`, then `node pipeline/map-cover.mjs <cache>` and `node pipeline/map-streets.mjs`.

| South | West | North | East |
|---|---|---|---|
| 53.3725 | -1.504 | 53.3945 | -1.456 |

It's about 3.2 km × 2.4 km.

## H3 res-9 cells
A res-9 hex averages 0.105 km², with an edge of about 200 m and about 350 m between centres (`h3` 4.5.1).
- **13 cells** have their centre inside the bbox, and **21 cells** overlap it. That 21 is the board size to plan for.
- The mock board shows those 21 cells plus one ring (43 cells). 16 cells have enough OSM data to be guessed, and 27 sit under fog.
- The Diamond and the cathedral are 2 cells apart, and so are Weston Park and the Diamond. The res-7 parents are `8719420cbffffff` (Weston Park, the Diamond) and `8719420c9ffffff` (the cathedral).
- **What this means for the art:** the whole demo area is only about 5 hexes wide. Each tile has to read on its own, and the walk shows only a handful of hex changes.

## Simulated walk
**The demo walk is waypoints 1–9 only: Weston Park → the Diamond, ≈ 725 m, 4 hexes** (see "Settled" below and Decisions). The full researched route continues to Sheffield Cathedral, **≈ 1.8 km** (725 m + 1,080 m), downhill all the way (hex-centre DEM 129 m → 101 m → 79 m). It came from FOSSGIS OSRM foot routing (`routing.openstreetmap.de/routed-foot`), and each segment was snapped to the named OSM ways from the Overpass extract. The street names below are those OSM `name` tags.

| # | Lat, lng | Where |
|---|---|---|
| 1 | 53.38264, -1.49000 | Start: Weston Park, on the footpath west of the pond |
| 2 | 53.38267, -1.48955 | Park footpath, heading east |
| 3 | 53.38306, -1.48982 | Park footpath, north of the pond |
| 4 | 53.38322, -1.48810 | Weston Park east gate, onto Bolsover Street (by Winter Street and Weston Street) |
| 5 | 53.38321, -1.48767 | Bolsover Street footway, heading east |
| 6 | 53.38258, -1.48432 | Cross Netherthorpe Road |
| 7 | 53.38207, -1.48343 | Cross Brook Hill |
| 8 | 53.38188, -1.48356 | Brook Hill footway |
| 9 | 53.38195, -1.48218 | **The Diamond** (north side, on Brook Hill) |
| 10 | 53.38194, -1.48168 | Footway down the Diamond's east side |
| 11 | 53.38129, -1.48127 | Leavy Greave Road |
| 12 | 53.38131, -1.48092 | Regent Street, then the Portobello cycle path and steps |
| 13 | 53.38140, -1.47931 | Cross Mappin Street onto Portobello Street |
| 14 | 53.38159, -1.47618 | Cross Rockingham Street onto Trippet Lane |
| 15 | 53.38241, -1.47222 | Pinfold Street |
| 16 | 53.38240, -1.47185 | Church Street |
| 17 | 53.38251, -1.47094 | Vicar Lane |
| 18 | 53.38281, -1.47093 | St James' Street |
| 19 | 53.38286, -1.46995 | St James' Row |
| 20 | 53.38322, -1.46892 | End: **Sheffield Cathedral** forecourt |

The full researched route (not the demo walk) crosses 7 res-9 cells, in this order: `8919420cbabffff` (park) → `8919420cbbbffff` (woodland) → `8919420cba3ffff` (path) → `8919420cbb7ffff` (the Diamond) → `8919420c96bffff` → `8919420c97bffff` → `8919420c973ffff` (the cathedral).

**Settled (2026-11-28, 23:35):** the simulated walk plays only the first leg, waypoints 1–9, Weston Park → the Diamond (≈ 725 m). It crosses 4 res-9 cells, `8919420cbabffff` (park) → `8919420cbbbffff` (woodland) → `8919420cba3ffff` (path) → `8919420cbb7ffff` (the Diamond), and ends in the Diamond's hex, where the demo table physically is. Waypoints 10–20 stay here for the map art and a later phase.

The waypoints are public places, used only on the phone to fake a position. The server still sees only H3 cells (P1).

## Demo routes (#435)
For the demo video, Debug can switch "Simulate walk" from the default walk to a demo route (`mobile/src/map/demo-routes.ts`). Each sets off at the Diamond (waypoint 9) and ends on a destination hex that stirs ("Something stirs here") every time the player arrives in it from another hex, by the walk or with real location, even once revealed. Debug's **Go to Bartolomé House**, **Go to the Cathedral**, **Go to the river** and **Go to the Winter Garden** put the player at the route's end and open AR, for re-takes; Bartolomé House, the default walk's first stop, is how the stage gets its hex back after AR crashes and the app relaunches (#466).

| Route | Destination | Track | Hexes |
|---|---|---|---|
| **Bartolomé House** (#466) | Bartolomé House, `8919420cbbbffff`, the default walk's first stir | `fixtures/tracks/bartolome-walk.json`: the default walk's positions 16 back to 5, ≈ 460 m, ending where the default walk's first stir pauses | `8919420cbb7ffff` → `8919420cba3ffff` → `8919420cbbbffff` |
| **Cathedral** (#492: also what Walk follows) | Sheffield Cathedral, `8919420c973ffff` | `fixtures/tracks/cathedral-walk.json`: the shortest path along the board's OpenStreetMap streets from the Diamond south round Division Street and the city centre to the Cathedral (via 53.38168, -1.48038 · 53.3794, -1.4777 · 53.3800, -1.4690 · 53.3812, -1.4672), simplified to its corners (within 4 m), ≈ 1,635 m, a position every 1.6 s, which Walk plays at double speed, in about 30 s | `8919420cbb7ffff` → `8919420c96bffff` → `8919420c963ffff` → `8919420c977ffff` → `8919420c973ffff` |
| **River** | The River Don at Lady's Bridge, `8919420c903ffff` (Nursery Street Pocket Park in the rarity data, with `water` among its items) | `fixtures/tracks/river-walk.json`: the waypoints below, ≈ 1,480 m | `8919420cbb7ffff` → `8919420c97bffff` → `8919420c947ffff` → `8919420c90bffff` → `8919420c903ffff` |
| **Winter Garden** (#493) | The Winter Garden, beside the Peace Gardens, `8919420c977ffff` (Winter Garden in the rarity data): where the demo video finds a flower Local | `fixtures/tracks/winter-garden-walk.json`: the waypoints below, ≈ 1,370 m | `8919420cbb7ffff` → `8919420c96bffff` → `8919420c97bffff` → `8919420c963ffff` → `8919420c977ffff` |

Each track puts a position every 45 m or less along its waypoints, 2 s apart, as `demo-walk.json` does (the Cathedral's 1.6 s apart). The River route is the shortest path along the board's OpenStreetMap streets (`fixtures/streets/demo.v1.json`) from the Diamond to the street point nearest Lady's Bridge (about 53.3867, -1.4628), kept out of the Cathedral's hex so it doesn't stir there on the way, simplified to its corners (within 4 m). Its waypoints, as lat, lng: 53.38195, -1.48218 (the Diamond) · 53.38222, -1.48074 · 53.38303, -1.47744 · 53.38326, -1.47569 · 53.38356, -1.47424 · 53.38376, -1.47361 · 53.38528, -1.47087 · 53.38536, -1.47051 · 53.38540, -1.47026 · 53.38524, -1.46879 · 53.38521, -1.46715 · 53.38546, -1.46676 · 53.38557, -1.46604 · 53.38533, -1.46450 · 53.38610, -1.46381 · 53.38674, -1.46298 (Lady's Bridge).

The Winter Garden route is the shortest path the same way, without steps, to the walkway through the Winter Garden's glasshouse (53.3806, -1.4692), kept out of the other routes' destinations and never leaving the Winter Garden's hex once in it, so one walk stirs it once. It crosses the Peace Gardens' hex (`8919420c963ffff`) and enters the glasshouse from the west. Its waypoints, as lat, lng: 53.38195, -1.48218 (the Diamond) · 53.38243, -1.47982 · 53.38140, -1.47931 · 53.38155, -1.47663 · 53.38171, -1.47488 · 53.38159, -1.47460 · 53.38136, -1.47444 · 53.37937, -1.47348 · 53.37956, -1.47212 · 53.37901, -1.47184 · 53.37886, -1.47087 · 53.37947, -1.47037 · 53.38064, -1.47040 · 53.38072, -1.47028 · 53.38075, -1.46999 · 53.38060, -1.46922 (the Winter Garden).

## Terrain per place
These are the MAP-STYLE rules applied to OSM area fractions per hex, guessed for the mock. The real pipeline uses WorldCover and Overture.

| Hex | Place | Terrain | Evidence (share of the hex) | Landmark or props |
|---|---|---|---|---|
| `8919420cbabffff` | Weston Park | grass | park and grass 45 %, buildings 23 % (university), pond 2 % | Pond prop plus trees. The pond is about 0.3 ha against a 10.5 ha hex, so it's a prop, not a water tile. |
| `8919420cb07ffff` | Weston Park Museum | grass | green 23 %, wood 14 %, buildings 27 % | Museum icon (landmark prop) |
| `8919420cbb7ffff` | The Diamond | town | buildings 38 %, paved 26 %, green 12 % | Diamond icon; where the demo walk ends (the table's hex) |
| `8919420c973ffff` | Sheffield Cathedral | town | buildings 48 %, paved 22 % | Cathedral icon (a listed church, so a landmark) |
| `8919420cba3ffff` | University concourse (between Weston Park and the Diamond) | path / street | paved and footways 35 %, buildings 23 % | Paved crossings of Netherthorpe Road and Brook Hill |
| `8919420cbb3ffff` | St Philip's Road (north of the Diamond, off the route) | path / street | paved 34 %, buildings 28 % | Rocks, one small block |
| `8919420cbbbffff` | Netherthorpe Road trees | woodland | wood 30 %, green 18 % | Tree clumps |
| `8919420cb17ffff` | Crookes Valley Park lake (west of Weston Park) | water | water 21 %, wood 29 % | The area's only water tile, by a flag rule (water ≥ 20 %) |
| the other 8 explored hexes | city centre (St George's, Portobello, Cathedral Quarter) | town | buildings 39-65 % | 3-4 blocks each |

- **Roads:** Netherthorpe Road (trunk), Brook Hill (secondary) and Church Street aren't tiles of their own. They push a hex to `path` when paved area is ≥ 30 % and buildings are < 30 %.
- **Height:** DEM hex means run from 48 m to 193 m, falling west to east. In 25 m terraces, the park is terrace 3, the Diamond 2 and the cathedral 1, so the walk steps down two cliff or log edges. The steepest part is the west, where Crookes rises to terrace 6.

## Sources and data
- **Geocoding:** © OpenStreetMap contributors (ODbL), via Nominatim.
- **Features:** one Overpass query for the bbox (`highway`, `building`, `landuse`, `leisure`, `natural`, `waterway`, parking), © OpenStreetMap contributors.
- **Route:** FOSSGIS OSRM `routed-foot`, OSM data.
- **Elevation:** Open-Meteo elevation API (Copernicus DEM GLO-90) at the 43 hex centres, in one request.
- **H3 cells:** computed with `h3` 4.5.1 in a temporary venv outside the repo. Nothing was added to the repo's dependencies.

## Decisions (art owner, 2026-11-28)
- **Hex size:** H3 res 9 everywhere (map, fog, server and rarity). No finer map grid.
- **Demo walk:** the simulated walk starts at **Weston Park** and ends at **the Diamond**, in the demo table's hex: waypoints 1–9 (about 725 m, 4 hexes). It replaces the earlier full route to the Cathedral (revised 23:35, so the walk ends where the judges are).
