# The demo board's real streets (`demo.v1.json`)

© OpenStreetMap contributors, ODbL.

`demo.v1.json` is derived from OpenStreetMap data and is shared under the [Open Database Licence (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Credit OpenStreetMap contributors when you use it, and share anything you derive from it under the same licence. That includes the street mask `mobile/assets/map/streets.png`, which `npm run map:demo` draws from it.

- **Source:** one Overpass API query over the demo board's bounding box, made by `pipeline/map-streets.mjs` (#312) on 2026-11-29 through `overpass-api.de` (the `overpass.kumi.systems` mirror timed out).
- **What it holds:** every `highway` way of the kinds primary, secondary, tertiary, unclassified, residential, living street, pedestrian, footway, path and steps (no sidewalks, crossings or areas), cut to its runs through the cells of `fixtures/terrain/sample.v1.json`, with whether it has a name (explored hexes show the named ways and the long footpaths, #332), as [lat, lng] points to 5 decimal places. The contract is `contracts/streets.ts` (`StreetPack`).
