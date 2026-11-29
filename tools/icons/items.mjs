import { encodeRgbaPng } from "../creatures/png.mjs";
import { opaqueBounds } from "./cards.mjs";
import { drawCosmetic } from "./cosmetics.mjs";

// The shop's item icons (#440): each cosmetic by itself, from the same design and palette as its worn sprite
// (cosmetics.mjs), centred and scaled to fill the shop row's square, smooth and with no baked ink like the sprite.

/** The side of an item icon, px: the shop row's 56 dp art at 3 px a dp. */
export const ITEM_ICON_SIZE = 168;
/** The clear margin round the item, px (4 dp). */
const MARGIN = 12;

/** The palette the cosmetics are drawn in: style.json's, plus the map's with each colour named `map-<colour>`. */
export function cosmeticPalette(style, mapStyle) {
  const mapPalette = Object.entries(mapStyle.kitStyle.palette).map(([name, colour]) => [`map-${name}`, colour]);
  return { ...style.palette, ...Object.fromEntries(mapPalette) };
}

/**
 * The item icon of cosmetic `design` as a PNG: the cosmetic drawn by itself, its longer side filling the icon less its
 * margin. `frame` is the side of the player's frame the design is drawn on, `supersample` its sprites' supersampling.
 */
export function itemIconPng(palette, design, { frame, supersample: k }) {
  // Where the item lies on the frame, to 1/k px: drawn at k px a frame pixel, unaveraged.
  const fine = drawCosmetic(palette, design, { size: frame * k, supersample: 1, view: { x: 0, y: 0, scale: k }, worn: false });
  const box = opaqueBounds(fine, frame * k, frame * k);
  const [x, y, width, height] = [box.x0 / k, box.y0 / k, (box.x1 - box.x0) / k, (box.y1 - box.y0) / k];
  const scale = (ITEM_ICON_SIZE - 2 * MARGIN) / Math.max(width, height);
  const view = { x: x - (ITEM_ICON_SIZE / scale - width) / 2, y: y - (ITEM_ICON_SIZE / scale - height) / 2, scale };
  const rgba = drawCosmetic(palette, design, { size: ITEM_ICON_SIZE, supersample: k, view, worn: false });
  return encodeRgbaPng(ITEM_ICON_SIZE, ITEM_ICON_SIZE, rgba);
}
