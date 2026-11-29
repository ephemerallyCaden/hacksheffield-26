# The City of Sheffield's hexes (`sheffield.v1.json`)

© OpenStreetMap contributors, ODbL.

`sheffield.v1.json` is derived from OpenStreetMap data and is shared under the [Open Database Licence (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Credit OpenStreetMap contributors when you use it, and share anything you derive from it under the same licence.

- **Source:** one Overpass API query for the City of Sheffield's administrative boundary (the metropolitan borough, relation 106956, `ref:gss=E08000039`), made by `pipeline/city-cells.mjs` (#298) on 2026-11-29 through `overpass-api.de`. The `overpass.kumi.systems` mirror was timing out, and its data dated from July 2026.
- **What it holds:** the H3 res-9 cells whose centres lie inside the boundary (3,936 cells, 367 km²), compacted with h3's `compactCells` to 558 cells of res 6 to 9; `total` is the res-9 count. The app loads it as is (`mobile/src/map/city.ts`) for the map's "% explored". The contract is `contracts/city.ts` (`City`).
