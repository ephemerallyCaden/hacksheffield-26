// The world layer's pixel-and-ink post-process (#241): its defaults, and its parameters in the layer's own pixels.
// No imports: tools/post/preview.mjs loads this module through Node's type stripping.

/** The post-process's defaults. The ink is the map's (design/map/map-style.json → `ink`). */
export const POST_DEFAULTS = {
  /** Art pixels across a hex: the density the tiles and the player sprite are drawn at (MAP-STYLE.md rule 9). */
  artPixelsPerHex: 128,
  /** The ink's width, in art pixels (at most 2). */
  outlineWidth: 1,
  /** How far apart two colours are (RGB distance, 0 to √3) before the edge between them is inked. */
  edgeThreshold: 0.34,
};

export type PostParams = {
  /** The art pixel, in dp. */
  pixelSize: number;
  outlineWidth: number;
  edgeThreshold: number;
  /** "#rrggbb". */
  ink: string;
};

/** The fog of war's look (#312): its paper, and the real streets showing through it in soft grey, at up to `strength`. */
export const FOG_DEFAULTS = { paper: "#f2ede4", street: "#a9a49b", strength: 0.3 };
/** The fog's look, how long it has been moving (seconds, #386; 0 holds it still) and the board's origin in art pixels. */
export type FogParams = typeof FOG_DEFAULTS & { time?: number; boardCell?: [number, number] };

type Point = { x: number; y: number };

/** The art pixel in layer pixels: a whole number of them, at least one. */
const layerPixels = (pixelSize: number, ratio: number) => Math.max(1, Math.round(pixelSize * ratio));

/** The art pixel in dp for a hex `hexWidth` dp across: about `artPixelsPerHex` across it, in whole device pixels. */
export function artPixelSize(hexWidth: number, ratio: number, artPixelsPerHex = POST_DEFAULTS.artPixelsPerHex): number {
  return layerPixels(hexWidth / artPixelsPerHex, ratio) / ratio;
}

/** `value` (dp) on the nearest whole art pixel, so the world pans in art-pixel steps and the grid stays put. */
export function snapToArtPixel(value: number, pixelSize: number, ratio: number): number {
  const pixel = layerPixels(pixelSize, ratio);
  return (Math.round((value * ratio) / pixel) * pixel) / ratio;
}

/**
 * The art-pixel grid's corner in layer pixels (dp × `ratio`), each in [0, art pixel): `anchor`, a point of the world
 * on screen in dp (the board's origin), always lies on a grid corner, so the grid moves with the world.
 */
export function gridOrigin(anchor: Point, pixelSize: number, ratio: number): [number, number] {
  const pixel = layerPixels(pixelSize, ratio);
  const corner = (at: number) => ((Math.round(at * ratio) % pixel) + pixel) % pixel;
  return [corner(anchor.x), corner(anchor.y)];
}

/** A map from one pixel space to another: `to = from × scale + translate`, the same on both axes' scale. */
export type Mapping = { scale: number; translate: [number, number] };

/**
 * The world's layer at art-pixel resolution: one layer pixel per art pixel, over every art-pixel block a `size` dp
 * canvas touches, with the grid anchored as `gridOrigin` anchors it. `toLayer` draws the world (dp) into it, so each
 * layer pixel samples the world where the full-resolution pass sampled its block (the centre of the block's middle
 * device pixel, shader.ts → `centreOf`); `toScreen` blows it up to device pixels, each layer pixel over its block.
 * `boardCell` is the board's origin (`anchor`) in layer pixels, for the fog's noise.
 */
export function artLayer(
  size: { width: number; height: number },
  anchor: Point,
  pixelSize: number,
  ratio: number,
): { pixel: number; size: [number, number]; toLayer: Mapping; toScreen: Mapping; boardCell: [number, number] } {
  const pixel = layerPixels(pixelSize, ratio);
  // The first block on screen starts at the grid's corner, or a block before it when the corner is inside the screen.
  const start = gridOrigin(anchor, pixelSize, ratio).map((corner) => (corner > 0 ? corner - pixel : 0));
  const across = (dp: number, axis: number) => Math.ceil((dp * ratio - start[axis]) / pixel);
  // A block's middle device pixel, from the block's corner: its centre is where the full-resolution pass sampled it.
  const middle = Math.floor(pixel / 2) + 0.5;
  const shift = (axis: number) => 0.5 - (start[axis] + middle) / pixel;
  return {
    pixel,
    size: [across(size.width, 0), across(size.height, 1)],
    toLayer: { scale: ratio / pixel, translate: [shift(0), shift(1)] },
    toScreen: { scale: pixel, translate: [start[0], start[1]] },
    boardCell: [Math.round((anchor.x * ratio - start[0]) / pixel), Math.round((anchor.y * ratio - start[1]) / pixel)],
  };
}

/** "#rrggbb" as an opaque [r, g, b, a], each 0 to 1. */
function rgba(colour: string, name: string): number[] {
  if (!/^#[0-9a-f]{6}$/i.test(colour)) throw new Error(`the ${name} must be a colour as #rrggbb, got ${JSON.stringify(colour)}`);
  return [...[1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16) / 255), 1];
}

/**
 * The shader's uniforms by name (shader.ts), in layer pixels: a layer `size` dp, its grid's corner at `origin`,
 * whether its `ids` child is an ID layer, and the fog of war's look if its `fog` and `streets` children are set.
 */
export function postUniforms(
  size: { width: number; height: number },
  origin: [number, number],
  params: PostParams,
  ratio: number,
  withIds = false,
  fog: FogParams | null = null,
): Record<string, number[]> {
  const ink = rgba(params.ink, "ink").slice(0, 3);
  return {
    size: [size.width * ratio, size.height * ratio],
    origin,
    pixelSize: [layerPixels(params.pixelSize, ratio)],
    outlineWidth: [params.outlineWidth],
    edgeThreshold: [params.edgeThreshold],
    useIds: [withIds ? 1 : 0],
    ink: [...ink, 1],
    useFog: [fog ? 1 : 0],
    paper: rgba((fog ?? FOG_DEFAULTS).paper, "paper"),
    street: rgba((fog ?? FOG_DEFAULTS).street, "street"),
    streetStrength: [(fog ?? FOG_DEFAULTS).strength],
    time: [fog?.time ?? 0],
    boardCell: fog?.boardCell ?? [0, 0],
  };
}

/** The most objects an ID layer can tell apart: IDs 1 to this, as 24-bit RGB. */
const MAX_ID = 0xffffff;

/**
 * An object's colour in the ID layer: its ID as 24-bit RGB, [r, g, b] each 0 to 255. The ground is 0.
 *
 * IDs ascend in draw order: where two objects touch, the ink goes on the larger ID, the one drawn over the other.
 * Draw each object opaque and without antialiasing, since a blend of two IDs reads as a third. In an `Atlas` the
 * sprite is the blend's source and its colour the destination: `colorBlendMode="dstIn"` tints a sprite to its colour
 * and keeps its alpha, and `"modulate"` over a baked ID atlas of (255, 255, local ID) puts each object's local ID
 * under the sprite's. A `ColorMatrix` child, `[1,0,0,0,0, 0,1,0,0,0, 0,0,1,0,0, 0,0,0,255,-127]`, snaps the alpha.
 */
export function idColour(id: number): [number, number, number] {
  if (!Number.isInteger(id) || id < 0 || id > MAX_ID) throw new Error(`an object's ID is a whole number from 0 to ${MAX_ID}, got ${id}`);
  return [(id >> 16) & 0xff, (id >> 8) & 0xff, id & 0xff];
}

/** The ID an ID-layer colour stands for: `idColour` the other way. */
export function colourId([r, g, b]: readonly [number, number, number]): number {
  return (r << 16) | (g << 8) | b;
}
