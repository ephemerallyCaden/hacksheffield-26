import type { Atlas, Board, BoardHex, Rect, Side } from "./board";
import type { GrassClump } from "./grass";

/** One atlas frame drawn on the board: `rect` in the atlas, its top-left at (`x`, `y`) in board pixels, `scale` times its size. */
export type Sprite = {
  rect: Rect;
  x: number;
  y: number;
  scale?: number;
  /** A plant that sways in the wind (#403): its base on the board (its pivot) and its phase. */
  sway?: { x: number; y: number; base: number; phase: number };
};

export type BoardView = {
  revealed: ReadonlySet<string>;
  /** The player's hex, which glows. */
  current?: string | null;
  /** The player's `base` (from `locate`): hexes behind it are drawn before the player, the rest after. */
  player?: { base: number } | null;
  /** Hidden-gem hint hexes, which draw no mark of their own, and dead-zone hexes, washed on their ground (`GET /api/map`, MAP-STYLE rule 7). */
  hints?: ReadonlySet<string>;
  deadZones?: ReadonlySet<string>;
};

const WATER = "water";
/** The sides at a hex's back: an edge on one lies half a row behind its centre, and on any other half a row in front. */
const BACK: Side[] = ["nw", "n", "ne"];
/** The sides of the hexes in front, whose drop a fogged hex's fog fills down to. */
const FRONT: Side[] = ["sw", "s", "se"];
/** Pieces that lie flat at the water's edge, drawn with the grounds: a land hex's bank and a water hex's shoreline. */
const lowLying = (style: string) => style === "shore" || style.startsWith("bank-");

/**
 * The board's sprites, back to front, in two passes (design/map/README.md → The atlas): every revealed hex's ground
 * (with its dead-zone wash and the player's glow, all on the ground), then every hex's height edges and props, or fog
 * over a hex not yet revealed, washed on the fog. `behind` is drawn before the player and `front` after. `hints` is
 * each hint hex's point on the board, fogged or not, where #386's fireflies gather: a hint has no mark of its own.
 */
export function drawBoard(
  board: Board,
  atlas: Atlas,
  view: BoardView,
): { behind: Sprite[]; front: Sprite[]; grass: { behind: GrassClump[]; front: GrassClump[] }; hints: { x: number; y: number }[] } {
  const [ax, ay] = atlas.anchor;
  const at = (rect: Rect, x: number, y: number): Sprite => ({ rect, x: x - ax, y: y - ay });
  const sideOf = (side: Side) => atlas.sides.indexOf(side);
  const byCell = new Map(board.hexes.map((hex) => [hex.h3, hex]));
  const neighbours = (hex: BoardHex) => Object.entries(hex.neighbours).map(([side, h3]) => [side as Side, byCell.get(h3)!] as const);
  // Each hex's trees (#403), drawn right after its props, swaying about their base.
  const trees = atlas.sprites?.tree;
  const plantsOf = new Map<string, NonNullable<Board["plants"]>>();
  for (const plant of trees ? (board.plants ?? []) : []) plantsOf.set(plant.h3, [...(plantsOf.get(plant.h3) ?? []), plant]);
  const behind: Sprite[] = [];
  const front: Sprite[] = [];

  // A dead-zone hex's wash (MAP-STYLE rule 7) lies on its ground, or on its fog, under every prop.
  const marks = (hex: BoardHex, into: Sprite[]) => {
    if (view.deadZones?.has(hex.h3) && atlas.overlays.deadzone) into.push(at(atlas.overlays.deadzone[0], hex.x, hex.y));
  };

  // 1. Grounds: land, then water a step below it, each with its pieces at the water's edge, its wash and the player's
  // glow.
  const shown = board.hexes.filter((hex) => view.revealed.has(hex.h3));
  for (const hex of [...shown.filter((h) => h.terrain !== WATER), ...shown.filter((h) => h.terrain === WATER)]) {
    behind.push(at(atlas.layers.ground[hex.terrain][hex.variant], hex.x, hex.y));
    for (const edge of hex.edges.filter((e) => lowLying(e.style))) behind.push(at(atlas.edges[edge.style][sideOf(edge.side)], hex.x, hex.y));
    marks(hex, behind);
    if (hex.h3 === view.current) behind.push(at(atlas.overlays.highlight[0], hex.x, hex.y));
  }

  // 2. Height edges and props, or fog, split at the player.
  for (const hex of board.hexes) {
    const into = view.player && hex.base > view.player.base ? front : behind;
    if (view.revealed.has(hex.h3)) {
      // Each height edge by where it lies (#378): one at the hex's back stays behind a player standing in the hex.
      for (const edge of hex.edges.filter((e) => !lowLying(e.style))) {
        const depth = hex.base + (BACK.includes(edge.side) ? -0.5 : 0.5) * atlas.board.row;
        const side = view.player && depth > view.player.base ? front : behind;
        for (let step = 0; step < edge.drop; step++) side.push(at(atlas.edges[edge.style][sideOf(edge.side)], hex.x, Math.round(hex.y + step * board.rise)));
      }
      into.push(at(atlas.layers.props[hex.terrain][hex.variant], hex.x, hex.y));
      for (const { x, y, base, variant, scale, phase } of plantsOf.get(hex.h3) ?? []) {
        into.push({ rect: trees![variant], x: x - ax * scale, y: y - ay * scale, scale, sway: { x, y, base, phase } });
      }
      continue;
    }
    // Fog fills down to the lowest hex in front, so a raised fogged hex shows no gap under it.
    const drop = Math.max(0, ...neighbours(hex).filter(([side]) => FRONT.includes(side)).map(([, next]) => hex.height - next.height));
    for (let step = drop; step >= 0; step--) into.push(at(atlas.overlays.fog[step ? 1 : 0], hex.x, Math.round(hex.y + step * board.rise)));
    for (const [side, next] of neighbours(hex)) {
      if (view.revealed.has(next.h3)) into.push(at(atlas.overlays["fog-edge"][sideOf(side)], hex.x, hex.y));
    }
    marks(hex, into);
  }
  // The tall grass on revealed hexes, split at the player too; it leans, so it's drawn apart from the board.
  const shownGrass = (board.grass ?? []).filter((clump) => view.revealed.has(clump.h3));
  const ahead = (clump: GrassClump) => Boolean(view.player && clump.base > view.player.base);
  const hints = board.hexes.filter((hex) => view.hints?.has(hex.h3)).map((hex) => ({ x: hex.x, y: hex.y }));
  return { behind, front, grass: { behind: shownGrass.filter((c) => !ahead(c)), front: shownGrass.filter(ahead) }, hints };
}

/**
 * How one sprite goes into the ID layer, for the post-process's ink (design/map/README.md → The object-ID atlas), with
 * IDs as `idColour` makes them (mobile/src/render/post.ts): a piece of several objects from `tiles-ids.png` tinted
 * `modulate` by `colour`, which gives each object `colour − 255 +` its number; one object from its own image tinted
 * `dstIn` by `colour`, its alpha snapped; the fog from its own image drawn `dstOut`, clearing the IDs under it. Null:
 * not in the ID layer (a ground, whose ID is 0, or a wash).
 */
export type IdDraw = { source: "ids" | "image"; colour: number; colorBlend: "modulate" | "dstIn" } | { source: "image"; blend: "dstOut" } | null;

/** The most sprites the ID layer tells apart: each takes 256 IDs of the 24-bit range. */
const MAX_SPRITES = 0xffff;

/**
 * The ID layer's plan for drawBoard's `layers` and the player, entry for entry, in the order MapBoard draws them:
 * behind, the grass behind, the player, the grass in front, front. Each sprite drawn gets the next draw position `p`
 * from 1, and its objects the IDs `p · 256 +` their number, so IDs rise back to front and the post-process inks the
 * one in front where two meet. A run of edge pieces (one hex's cliff sides and the steps stacked under them) shares
 * one position, so an edge inks only round its outline.
 */
export function drawIds(
  atlas: Atlas,
  layers: { behind: Sprite[]; front: Sprite[]; grass: { behind: GrassClump[]; front: GrassClump[] } },
): { behind: IdDraw[]; grass: { behind: IdDraw[]; front: IdDraw[] }; player: IdDraw; front: IdDraw[] } {
  const key = ({ x, y }: Rect) => `${x},${y}`;
  // tiles.json leaves a hole (null) for each variant the board never draws.
  const keys = (groups: Record<string, (Rect | null)[]> | undefined) =>
    new Set(Object.values(groups ?? {}).flat().flatMap((rect) => (rect ? [key(rect)] : [])));
  const [props, edges, fog] = [keys(atlas.layers.props), keys(atlas.edges), new Set(atlas.overlays.fog.map(key))];
  let [p, edgeRun] = [0, false];
  const next = () => {
    if (++p > MAX_SPRITES) throw new Error(`the ID layer tells ${MAX_SPRITES} sprites apart; the board draws more`);
    return p;
  };
  const one = (): IdDraw => ({ source: "image", colour: next() * 256 + 1, colorBlend: "dstIn" });
  const sprite = ({ rect, sway }: Sprite): IdDraw => {
    // A tree (#403) is one object of its own.
    if (sway) {
      edgeRun = false;
      return { source: "image", colour: next() * 256 + 1, colorBlend: "dstIn" };
    }
    const edge = edges.has(key(rect));
    const shared = edge && edgeRun;
    edgeRun = edge;
    if (edge || props.has(key(rect))) return { source: "ids", colour: (shared ? p : next()) * 256 + 255, colorBlend: "modulate" };
    return fog.has(key(rect)) ? { source: "image", blend: "dstOut" } : null;
  };
  const behind = layers.behind.map(sprite);
  const grassBehind = layers.grass.behind.map(one);
  const player = one();
  const grassFront = layers.grass.front.map(one);
  edgeRun = false;
  return { behind, grass: { behind: grassBehind, front: grassFront }, player, front: layers.front.map(sprite) };
}
