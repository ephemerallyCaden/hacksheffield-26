/** The board px between neighbouring hex columns (`tiles.json` → board.column). */
export type HexMetrics = { column: number };

/** Hex columns across the screen when the map opens (#386), and the most and fewest a pinch allows. */
const OPENING = 4;
const WIDEST = 16;
const CLOSEST = 2;

const zoomFor = (width: number, columns: number, hex: HexMetrics) => width / (columns * hex.column);

/** The map's zoom (screen dp per board px) when it opens: about four hexes across the screen, centred on the player. */
export function defaultZoom(width: number, hex: HexMetrics): number {
  return zoomFor(width, OPENING, hex);
}

/**
 * The camera after a zoom from `from` to `to` that keeps the board point under `focus` (dp from the screen's centre,
 * the pinch's midpoint) where it is.
 */
export function zoomAbout(
  camera: { x: number; y: number },
  focus: { x: number; y: number },
  from: number,
  to: number,
): { x: number; y: number } {
  return { x: camera.x + focus.x / from - focus.x / to, y: camera.y + focus.y / from - focus.y / to };
}

/** The zoom after a pinch from `startZoom` that has spread the fingers from `from` to `to` dp apart, within bounds. */
export function pinchZoom(startZoom: number, from: number, to: number, width: number, hex: HexMetrics): number {
  const zoom = from > 0 ? (startZoom * to) / from : startZoom;
  return Math.min(zoomFor(width, CLOSEST, hex), Math.max(zoomFor(width, WIDEST, hex), zoom));
}
