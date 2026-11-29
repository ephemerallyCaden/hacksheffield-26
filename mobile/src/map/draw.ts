import type { Atlas, Board, BoardHex, Rect, Side } from "./board";
import type { GrassClump } from "./grass";

/** One atlas frame drawn on the board: `rect` in the atlas, its top-left at (`x`, `y`) in board pixels, `scale` times its size. */
export type Sprite = { rect: Rect; x: number; y: number; scale?: number };

export type BoardView = {
  revealed: ReadonlySet<string>;
  /** The player's hex, which glows. */
  current?: string | null;
  /** The player's `base` (from `locate`): hexes behind it are drawn before the player, the rest after. */
  player?: { base: number } | null;
  /** Hidden-gem hint hexes and dead-zone hexes (`GET /api/map`), each washed faintly over (MAP-STYLE rule 7). */
  hints?: ReadonlySet<string>;
  deadZones?: ReadonlySet<string>;
};

const WATER = "water";
/** The sides of the hexes in front, whose drop a fogged hex's fog fills down to. */
const FRONT: Side[] = ["sw", "s", "se"];
/** Pieces that lie flat at the water's edge, drawn with the grounds: a land hex's bank and a water hex's shoreline. */
const lowLying = (style: string) => style === "shore" || style.startsWith("bank-");

/**
 * The board's sprites, back to front, in two passes (design/map/README.md → The atlas): every revealed hex's ground
 * (and the player's glow), then every hex's height edges and props, or fog over a hex not yet revealed. `behind` is
 * drawn before the player and `front` after.
 */
export function drawBoard(board: Board, atlas: Atlas, view: BoardView): { behind: Sprite[]; front: Sprite[]; grass: { behind: GrassClump[]; front: GrassClump[] } } {
  const [ax, ay] = atlas.anchor;
  const at = (rect: Rect, x: number, y: number): Sprite => ({ rect, x: x - ax, y: y - ay });
  const sideOf = (side: Side) => atlas.sides.indexOf(side);
  const byCell = new Map(board.hexes.map((hex) => [hex.h3, hex]));
  const neighbours = (hex: BoardHex) => Object.entries(hex.neighbours).map(([side, h3]) => [side as Side, byCell.get(h3)!] as const);
  const behind: Sprite[] = [];
  const front: Sprite[] = [];

  // 1. Grounds: land, then water a step below it, each with its pieces at the water's edge, and the player's glow.
  const shown = board.hexes.filter((hex) => view.revealed.has(hex.h3));
  for (const hex of [...shown.filter((h) => h.terrain !== WATER), ...shown.filter((h) => h.terrain === WATER)]) {
    behind.push(at(atlas.layers.ground[hex.terrain][hex.variant], hex.x, hex.y));
    for (const edge of hex.edges.filter((e) => lowLying(e.style))) behind.push(at(atlas.edges[edge.style][sideOf(edge.side)], hex.x, hex.y));
    if (hex.h3 === view.current) behind.push(at(atlas.overlays.highlight[0], hex.x, hex.y));
  }

  // 2. Height edges and props, or fog, split at the player, each hex with its hint or dead-zone wash over it.
  const washes = (hex: BoardHex, into: Sprite[]) => {
    if (view.hints?.has(hex.h3) && atlas.overlays.hint) into.push(at(atlas.overlays.hint[0], hex.x, hex.y));
    if (view.deadZones?.has(hex.h3) && atlas.overlays.deadzone) into.push(at(atlas.overlays.deadzone[0], hex.x, hex.y));
  };
  for (const hex of board.hexes) {
    const into = view.player && hex.base > view.player.base ? front : behind;
    if (view.revealed.has(hex.h3)) {
      for (const edge of hex.edges.filter((e) => !lowLying(e.style))) {
        for (let step = 0; step < edge.drop; step++) into.push(at(atlas.edges[edge.style][sideOf(edge.side)], hex.x, Math.round(hex.y + step * board.rise)));
      }
      into.push(at(atlas.layers.props[hex.terrain][hex.variant], hex.x, hex.y));
      washes(hex, into);
      continue;
    }
    // Fog fills down to the lowest hex in front, so a raised fogged hex shows no gap under it.
    const drop = Math.max(0, ...neighbours(hex).filter(([side]) => FRONT.includes(side)).map(([, next]) => hex.height - next.height));
    for (let step = drop; step >= 0; step--) into.push(at(atlas.overlays.fog[step ? 1 : 0], hex.x, Math.round(hex.y + step * board.rise)));
    for (const [side, next] of neighbours(hex)) {
      if (view.revealed.has(next.h3)) into.push(at(atlas.overlays["fog-edge"][sideOf(side)], hex.x, hex.y));
    }
    washes(hex, into);
  }
  // The tall grass on revealed hexes, split at the player too; it leans, so it's drawn apart from the board.
  const shownGrass = (board.grass ?? []).filter((clump) => view.revealed.has(clump.h3));
  const ahead = (clump: GrassClump) => Boolean(view.player && clump.base > view.player.base);
  return { behind, front, grass: { behind: shownGrass.filter((c) => !ahead(c)), front: shownGrass.filter(ahead) } };
}

/**
 * How one sprite goes into the ID layer (design/map/README.md → The object-ID atlas), not drawn when null.
 */
export type IdDraw = { source: "ids" | "image"; colour: number; colorBlend: "modulate" | "dstIn" } | { source: "image"; blend: "dstOut" } | null;

/** The ID layer's plan for drawBoard's `layers` and the player, in draw order. */
export function drawIds(
  atlas: Atlas,
  layers: { behind: Sprite[]; front: Sprite[]; grass: { behind: GrassClump[]; front: GrassClump[] } },
): { behind: IdDraw[]; grass: { behind: IdDraw[]; front: IdDraw[] }; player: IdDraw; front: IdDraw[] } {
  throw new Error(`not implemented: drawIds for ${atlas.frame.join("×")}, ${layers.behind.length} sprites`);
}
