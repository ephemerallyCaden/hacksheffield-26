# Icons, card sprites, cosmetics and avatars

`node tools/icons/build.mjs [icons|cards|cosmetics|avatars]` draws them; its header says what each target writes.

The cosmetics are placeholders (#237), drawn in code in `cosmetics.mjs`; the art owner replaces them. Each one is drawn on the player sprite's idle frame (its size and anchor), smooth with no baked ink, so it layers over the character.

The avatars (#439) are cropped in `avatars.mjs` from the player sheet and the cosmetic sprites as shipped, so rebuild them (`avatars`) after either changes; `avatars.test.ts` fails until you do. Each colourway repaints the hood and the jumper in two of the house ramps, and every bust and layer is pixelated and inked like the map's world layer.
