// The world layer's pixel-and-ink post-process (#241): its defaults, and its parameters in the layer's own pixels.
// No imports: tools/post/preview.mjs loads this module through Node's type stripping.

/** The post-process's defaults. The ink is the map's (design/map/map-style.json → `ink`). */
export const POST_DEFAULTS = {
  /** Art pixels across a hex: the density the tiles and the player sprite are drawn at (MAP-STYLE.md rule 9). */
  artPixelsPerHex: 128,
  /** The ink's width, in art pixels (at most 2). */
  outlineWidth: 1,
  /** How far apart two colours are (RGB distance, 0 to √3) before the edge between them is inked. */
  edgeThreshold: 0.3,
};

export type PostParams = {
  /** The art pixel, in dp. */
  pixelSize: number;
  outlineWidth: number;
  edgeThreshold: number;
  /** "#rrggbb". */
  ink: string;
};

type Point = { x: number; y: number };

/** The art pixel in dp for a hex `hexWidth` dp across: about `artPixelsPerHex` across it, in whole device pixels. */
export function artPixelSize(hexWidth: number, ratio: number, artPixelsPerHex = POST_DEFAULTS.artPixelsPerHex): number {
  throw new Error("not implemented");
}

/** `value` (dp) on the nearest whole art pixel, so the world pans in art-pixel steps and the grid stays put. */
export function snapToArtPixel(value: number, pixelSize: number, ratio: number): number {
  throw new Error("not implemented");
}

/**
 * The art-pixel grid's corner in layer pixels (dp × `ratio`), each in [0, art pixel): `anchor`, a point of the world
 * on screen in dp (the board's origin), always lies on a grid corner, so the grid moves with the world.
 */
export function gridOrigin(anchor: Point, pixelSize: number, ratio: number): [number, number] {
  throw new Error("not implemented");
}

/** The shader's uniforms by name, in layer pixels, for a layer `size` dp with the world's `anchor` at a grid corner. */
export function postUniforms(size: { width: number; height: number }, anchor: Point, params: PostParams, ratio: number): Record<string, number[]> {
  throw new Error("not implemented");
}

/** An object's colour in the ID layer: its ID as 24-bit RGB, [r, g, b] each 0 to 255. The ground is 0. */
export function idColour(id: number): [number, number, number] {
  throw new Error("not implemented");
}

/** The ID an ID-layer colour stands for: `idColour` the other way. */
export function colourId(colour: readonly [number, number, number]): number {
  throw new Error("not implemented");
}
