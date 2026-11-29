# Attribution

Open data the game is built from. The credits screen (#64) lists these.

## Map terrain (`pipeline/terrain.py`, #100)
| Source | Used for | Licence and credit |
|---|---|---|
| [ESA WorldCover 10 m 2021 v200](https://esa-worldcover.org/) | land-cover class per hex (built-up, trees, grass, cropland, water, bare) | CC BY 4.0. © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium |
| [Copernicus DEM GLO-30](https://spacedata.copernicus.eu/collections/copernicus-digital-elevation-model) | mean elevation per hex | © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved. Free use with this credit |
| [Overture Maps](https://overturemaps.org/) release 2026-11-18.0: `base/land_use`, `base/water`, `buildings/building`, `transportation/segment` | parks, farmland and woods; water; building cover; footways and paths | ODbL. © Overture Maps Foundation, including © OpenStreetMap contributors and the other sources listed in [Overture's attribution](https://docs.overturemaps.org/attribution/) |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via the Overpass API | landmarks (places of worship, memorials, viewpoints, peaks, historic sites) | ODbL. © OpenStreetMap contributors |
| [Kontur Population](https://data.humdata.org/organization/kontur) (Great Britain, 2023-11-01, `kontur_population_GB_20231101`) | population density per hex | CC BY 4.0. © Kontur |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via the Overpass API (`pipeline/map-cover.mjs`, #16; the overpass.kumi.systems mirror, queried 2026-11-29) | the demo map's ground cover per hex: buildings, green space, woods, paved squares and street length (`fixtures/cover/`) | ODbL. © OpenStreetMap contributors. The derived cover data is a derived database, shared under the ODbL (see `fixtures/cover/README.md`) |

## Hex rarity (`pipeline/rarity.py`, #54)
Only counts and coordinates are used, never the photos or text themselves.

| Source | Used for | Licence and credit |
|---|---|---|
| [Geograph Britain and Ireland](https://www.geograph.org.uk/), via its copies on [Wikimedia Commons](https://commons.wikimedia.org/) | how many photos each hex has | Each photo is CC BY-SA 2.0 by its photographer; we use only the count and the location |
| [English Wikipedia](https://en.wikipedia.org/) geotagged articles (GeoData API) | how many articles each hex has | CC BY-SA 4.0; we use only the count and the coordinates |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via the Overpass API | named features per hex, place names, item categories | ODbL. © OpenStreetMap contributors |
