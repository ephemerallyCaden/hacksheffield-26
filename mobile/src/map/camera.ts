/** The board px between neighbouring hex columns (`tiles.json` → board.column). */
export type HexMetrics = { column: number };

/** The map's zoom (screen dp per board px) when it opens: about six hexes across the screen, centred on the player. */
export function defaultZoom(width: number, hex: HexMetrics): number {
  void width;
  void hex;
  throw new Error("not implemented");
}

/** The zoom after a pinch from `startZoom` that has spread the fingers from `from` to `to` dp apart, within bounds. */
export function pinchZoom(startZoom: number, from: number, to: number, width: number, hex: HexMetrics): number {
  void startZoom;
  void from;
  void to;
  void width;
  void hex;
  throw new Error("not implemented");
}
