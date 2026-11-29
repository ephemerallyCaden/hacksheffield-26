# Icons, card sprites, cosmetics, item icons and avatars

`node tools/icons/build.mjs [icons|cards|cosmetics|items|avatars]` draws them; its header says what each target writes.

The cosmetics are placeholders (#237), drawn in code in `cosmetics.mjs`; the art owner replaces them. Each one is drawn on the player sprite's idle frame (its size and anchor), smooth with no baked ink, so it layers over the character.

The shop's item icons (#440, `items`) are the same designs drawn by themselves (`worn: false`, so an outfit closes the gaps the player's head and body leave), cropped to the cosmetic and scaled to fill the shop row's 56 dp square at 3 px a dp. `items.test.ts` rebuilds each one and checks it matches the committed PNG byte for byte.

The avatars (#439) are cropped in `avatars.mjs` from the player sheet and the cosmetic sprites as shipped, so rebuild them (`avatars`) after either changes; `avatars.test.ts` fails until you do. Each colourway repaints the hood and the jumper in two of the house ramps, and every bust and layer is pixelated and inked like the map's world layer.
