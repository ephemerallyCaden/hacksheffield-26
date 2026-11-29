# Ground cover per hex (`demo.v1.json`)

© OpenStreetMap contributors, ODbL.

`demo.v1.json` is derived from OpenStreetMap data and is shared under the [Open Database Licence (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Credit OpenStreetMap contributors when you use it, and share anything you derive from it under the same licence.

- **Source:** one Overpass API query over the demo board's bounding box, made by `pipeline/map-cover.mjs` (#16, #317) through `overpass.atownsend.org.uk`. The OpenStreetMap snapshot timestamp is `2026-11-29T05:42:18Z`.
- **What it holds:** for each H3 res-9 cell of `fixtures/terrain/sample.v1.json`, the share of the hex under buildings, green space, woods and paved open space, and its metres of street centreline. The contract is `contracts/cover.ts` (`HexCover`).
