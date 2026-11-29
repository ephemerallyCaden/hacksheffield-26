# Icons, card sprites and cosmetics

`node tools/icons/build.mjs [icons|cards|cosmetics]` draws them; its header says what each target writes.

The cosmetics are placeholders (#237), drawn in code in `cosmetics.mjs`; the art owner replaces them. Each one is drawn on the player sprite's idle frame (its size and anchor), smooth with no baked ink, so it layers over the character.
