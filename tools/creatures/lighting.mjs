/**
 * Lighting for painted art, in world space: a high ambient and a soft key light from the upper front-right. kit.tone
 * paints by the same key, and the software renderer and the gallery light by it, so the painted tones read as paint
 * and nothing goes near-black.
 */
export const LIGHTING = { ambient: 0.75, key: { direction: [0.35, 0.8, 0.5], strength: 0.35 } };
