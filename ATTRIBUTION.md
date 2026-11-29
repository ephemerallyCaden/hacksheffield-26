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
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via the Overpass API (`pipeline/city-cells.mjs`, #298; overpass-api.de, queried 2026-11-29) | the City of Sheffield's administrative boundary (relation 106956), filled to H3 res-9 cells for the map's "% explored" (`fixtures/city/`) | ODbL. © OpenStreetMap contributors. The cell set is a derived database, shared under the ODbL (see `fixtures/city/README.md`) |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via the Overpass API (`pipeline/map-streets.mjs`, #312; overpass-api.de, queried 2026-11-29) | the demo map's real streets, footways, paths and steps, which show through the fog of war (`fixtures/streets/`, and the street mask `mobile/assets/map/streets.png` drawn from them) | ODbL. © OpenStreetMap contributors. The street data is a derived database, shared under the ODbL (see `fixtures/streets/README.md`) |

## Profile map coast (`mobile/assets/map/coast.json`, #451)
| Source | Used for | Licence and credit |
|---|---|---|
| [Natural Earth](https://www.naturalearthdata.com/) 1:50m Admin 0 – Countries (`ne_50m_admin_0_countries`, fetched 2026-11-29 from the [natural-earth-vector](https://github.com/nvkelso/natural-earth-vector) repository) | the UK, Ireland and Western Europe's coasts on a player's profile map, simplified to about 2,500 points | Public domain. Made with Natural Earth |

## Hex rarity (`pipeline/rarity.py`, #54)
Only counts and coordinates are used, never the photos or text themselves.

| Source | Used for | Licence and credit |
|---|---|---|
| [Geograph Britain and Ireland](https://www.geograph.org.uk/), via its copies on [Wikimedia Commons](https://commons.wikimedia.org/) | how many photos each hex has | Each photo is CC BY-SA 2.0 by its photographer; we use only the count and the location |
| [English Wikipedia](https://en.wikipedia.org/) geotagged articles (GeoData API) | how many articles each hex has | CC BY-SA 4.0; we use only the count and the coordinates |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via the Overpass API | named features per hex, place names, item categories | ODbL. © OpenStreetMap contributors |

## Place facts (`pipeline/place-facts.json`, #73)
The facts a Local may mention about where it was found, hand-written in our own words from these English Wikipedia articles. Each fact names its article as its source.

| Article | Hex it describes |
|---|---|
| [Weston Park, Sheffield](https://en.wikipedia.org/wiki/Weston_Park,_Sheffield) | Weston Park |
| [Bartolomé House](https://en.wikipedia.org/wiki/Bartolom%C3%A9_House) | Bartolomé House |
| [Arts Tower](https://en.wikipedia.org/wiki/Arts_Tower) | Leavygreave Road |
| [Information Commons, Sheffield](https://en.wikipedia.org/wiki/Information_Commons,_Sheffield) | Leavygreave Road |
| [The Diamond, Sheffield](https://en.wikipedia.org/wiki/The_Diamond,_Sheffield) | The Diamond |
| [Weston Park Museum](https://en.wikipedia.org/wiki/Weston_Park_Museum) | Weston Park Museum |
| [Sheffield Cathedral](https://en.wikipedia.org/wiki/Sheffield_Cathedral) | Sheffield Cathedral |
| [Devonshire Green](https://en.wikipedia.org/wiki/Devonshire_Green) | Devonshire Green |
| [Sheffield Winter Garden](https://en.wikipedia.org/wiki/Sheffield_Winter_Garden) | Winter Garden |
| [Crookes Valley Park](https://en.wikipedia.org/wiki/Crookes_Valley_Park) | Crookes Valley Park |
| [Kelham Island Museum](https://en.wikipedia.org/wiki/Kelham_Island_Museum) | Kelham Island |
| [Ponderosa (Sheffield)](https://en.wikipedia.org/wiki/Ponderosa_(Sheffield)) | Ponderosa |
| [Fitzalan Square](https://en.wikipedia.org/wiki/Fitzalan_Square) | Fitzalan Square |
| [Sheaf Square](https://en.wikipedia.org/wiki/Sheaf_Square) | Sheaf Square |
| [Church of St Mark, Broomhill](https://en.wikipedia.org/wiki/Church_of_St_Mark,_Broomhill) | St Mark's, Broomhill |

Text of English Wikipedia articles: CC BY-SA 4.0, © Wikipedia contributors.

## UI font (`mobile/assets/fonts`, #39)
| Font | Used for | Licence and credit |
|---|---|---|
| [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next), by the Braille Institute of America with Applied Design Works | every word in the app (Regular, SemiBold, ExtraBold and Italic) | SIL Open Font License 1.1, `mobile/assets/fonts/AtkinsonHyperlegibleNext-OFL.txt`. Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors |
| [Atkinson Hyperlegible Mono](https://github.com/googlefonts/atkinson-hyperlegible-next-mono), by the Braille Institute of America with Applied Design Works | every figure (Medium) | SIL Open Font License 1.1, `mobile/assets/fonts/AtkinsonHyperlegibleMono-OFL.txt`. Copyright 2020-2024 The Atkinson Hyperlegible Mono Project Authors |

The files are static instances cut from the variable fonts in the Google Fonts repository; `design/ui/ATTRIBUTION.md` records how and their hashes.

## Sound effects (`mobile/assets/sfx`, #288)
| Sound | Used for | Licence and credit |
|---|---|---|
| `tick.wav`, `click.wav`, `thump.wav`, `squeak.wav`, `bump.wav`, `plink.wav`, `collect.wav` | the beats of a find: a "!" waking, Interact, the print resolving, the Local popping out and landing, each badge or Waypoints token, and the XP collect | Sound effects generated with ElevenLabs (Sound Effects API, `eleven_text_to_sound_v2`, 2026-11-29), then trimmed and peak-normalised. They replace the synthesized set from `tools/sfx/build.mjs`; running `npm run sfx:build` again overwrites them |
| `footstep-grass.wav`, `footstep-cobble.wav`, `reveal.wav`, `stirs.wav`, `rustle.wav` | footsteps on grass and on cobbles, a hex revealing, "Something stirs here", and walking through tall grass | Sound effects generated with ElevenLabs, as above |
| `marker-appear.wav`, `tracking-lost.wav`, `miss.wav`, `already-met.wav` | AR mode: a "!" appearing, tracking lost, a miss ("nothing here"), and a Local you've already met saying hello | Sound effects generated with ElevenLabs (Sound Effects API, `eleven_text_to_sound_v3`, 2026-11-29), then trimmed and peak-normalised. `already-met.wav` is one generated kalimba pluck played as two notes |
| `tap.wav`, `sheet-open.wav`, `sheet-close.wav`, `error.wav`, `saved.wav`, `developed.wav` | the UI: a button tap, a sheet sliding open and closed, an error, a print saved, and a print developed | Sound effects generated with ElevenLabs (`eleven_text_to_sound_v3`), as above; `error.wav` is pitched up five semitones |
| `hint-sparkle.wav`, `charted.wav` | the map: a faint hint of something nearby, and a hex charted (a rubber stamp and a tiny flourish) | Sound effects generated with ElevenLabs (`eleven_text_to_sound_v3`), as above; `hint-sparkle.wav` is pitched up two semitones, to D |
| `amb-park.wav`, `amb-town.wav`, `amb-brook.wav` | ambience loops (9.5 s each): birds and a breeze in a park, a distant town hum and footfall, and a running brook | Sound effects generated with ElevenLabs (`eleven_text_to_sound_v3`, looping), then made mono, crossfaded over a 1.5 s seam into a seamless loop, and normalised to −14 LUFS |
| `voice-traffic-cone.wav`, `voice-rubber-duck.wav`, `voice-cat.wav`, `voice-grindylow.wav`, `voice-street-piano.wav` | the Locals' voices: Conekin's clumsy boop, Quackle's proud quack, Pibbles' shy mew, the Grindylow's bubbly giggle, and Plinkle's three-note run | Sound effects generated with ElevenLabs (`eleven_text_to_sound_v3`), as above; `voice-street-piano.wav` is pitched up two semitones, to D |
| `voice-potted-plant.wav`, `voice-street-furniture.wav`, `voice-oddity.wav`, `voice-flower-plant.wav`, `voice-christmas-lights.wav`, `voice-cathedral-golem.wav`, `voice-cathedral-angel.wav` | the Locals' voices: Pottle's sleepy hum, Kerbkin's curious "hm?", the Oddling's wobbly giggle, Sprigling's shy chirp, Twinkle's jingly chirp, Gargle's gentle rumble, and Seraphine's dozy sigh | Sound effects generated with ElevenLabs (`eleven_text_to_sound_v3`), as above |

Their use falls under the [ElevenLabs Terms of Service](https://elevenlabs.io/terms-of-use) for the paid API plan they were generated on.

## Music (`mobile/assets/music`)
| Track | Used for | Licence and credit |
|---|---|---|
| `map.ogg` | the exploring loop: 32 bars at 84 BPM (91.43 s, exactly 4,032,000 samples at 44.1 kHz), starting on a downbeat | Music generated with ElevenLabs (Eleven Music API, `music_v2_5`, 2026-11-29), then cut to whole bars and normalised to about −16 LUFS |
| `ar.ogg` | the AR-scanning loop: the same length, tempo and bar grid, conditioned on the map loop | Music generated with ElevenLabs, as above |
| `develop.ogg` | the swell as a print develops (9 s), blooming at about 6.0 s, where the Local pops out | Music generated with ElevenLabs, as above |

Under the [ElevenLabs Music Terms](https://elevenlabs.io/music-terms) (updated 9 October 2026), we keep the rights in the output. For media rights, the Free to Scale plans read "All online and offline commercial use permitted, except film, TV, radio, and Studio Games". A game earning under $500,000 counts as an Indie Game, not a Studio Game. Attribution is required only on the Free plan. These tracks came from a paid (pay-as-you-go) API plan, so the credit here is a courtesy, not an obligation.
