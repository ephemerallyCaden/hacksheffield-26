import { cellToLatLng, cellToLocalIj } from "h3-js";
import type { HexCover } from "../../../contracts/cover";
import type { HexTerrain } from "../../../contracts/terrain";
import type { Atlas, Board, BoardEdge, BoardHex, Side } from "./board";

/** What the board needs to know about a tile type, from its module's `meta` (design/map/README.md → A tile module). */
export type TileInfo = {
  variants: number;
  /** The height edge it drops to lower land with: `cliff`, `log` or `rise` (a soft grass bank, #378). */
  edge: string;
  /** The variant that shows a landmark, by landmark type (`church: 2`); kept for the hexes that show one. */
  landmarks?: Record<string, number>;
  /** Each variant's kind (`dense`, `sparse`, …), which a hex's ground cover picks (see `tileKind`). */
  kinds?: string[];
};

export type LayoutOptions = {
  name: string;
  /** By terrain. */
  tiles: Record<string, TileInfo>;
  /** Metres of mean elevation per height step. */
  terrace: number;
  /** The hexes whose landmark the board shows, as its tile's landmark variant. */
  landmarks: readonly string[];
  /** Picks each other hex's variant, with its id. */
  seed: number;
  /** Each hex's ground cover, which picks its tile (see `tileKind`). */
  cover?: readonly HexCover[];
  /** The variant made for a particular hex, by its id, which it shows instead of picking one. */
  pieces?: Readonly<Record<string, number>>;
  /** The sides a street or path crosses, by hex: a height edge there is a flight of steps, and one by town a wall. */
  streets?: ReadonlyMap<string, readonly Side[]>;
};

// Ground cover thresholds (shares of a hex; `busy` in metres of street), set against the demo area's OSM data
// (fixtures/cover/demo.v1.json): woods and parks with few buildings; the densest sixth of town; the most paved few, as
// squares;
// sparse or leafy streets; and busy ones.
const COVER = { woods: 0.2, park: 0.45, open: 0.25, dense: 0.47, paved: 0.13, sparse: 0.25, leafy: 0.2, busy: 2500 };

/**
 * The tile a hex shows from its terrain and its ground cover: a green town (or path) hex becomes `grass`, or `woodland`
 * under trees, and a town hex takes the `kind` of town its buildings, paving and streets make. Other terrain stays as
 * it is.
 */
export function tileKind(terrain: string, cover: HexCover | undefined): { terrain: string; kind?: string } {
  // A path hex is read by its cover as town is (#399): the terrain pack's paths are the walkable parts of town.
  if (!cover || (terrain !== "town" && terrain !== "path")) return { terrain };
  terrain = "town";
  if (cover.trees >= COVER.woods && cover.buildings < COVER.woods) return { terrain: "woodland" };
  if (cover.green >= COVER.park && cover.buildings < COVER.open) return { terrain: "grass" };
  if (cover.buildings >= COVER.dense) return { terrain, kind: "dense" };
  if (cover.paved >= COVER.paved) return { terrain, kind: "square" };
  if (cover.buildings < COVER.sparse || cover.green >= COVER.leafy) return { terrain, kind: "sparse" };
  if (cover.streets >= COVER.busy) return { terrain, kind: "street" };
  return { terrain, kind: "mid" };
}


const SIDES: Side[] = ["n", "ne", "se", "s", "sw", "nw"];
/** The neighbour across each side, in board steps: columns east and half-rows south. */
const STEPS: Record<Side, [number, number]> = { n: [0, -2], ne: [1, -1], se: [1, 1], s: [0, 2], sw: [-1, 1], nw: [-1, -1] };
const WATER = "water";
/** How many steps re-picking a clashing patch's variants may take before it keeps the first pick. */
const REPICK_STEPS = 20000;
const DEGREES = Math.PI / 180;

/** FNV-1a, as tools/creatures/seed.mjs, so a hex keeps its variant. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The least-squares fit t ≈ c + m₀a + m₁b, for `a` and `b` centred on 0. */
function leastSquares(a: number[], b: number[], t: number[]): { c: number; m: [number, number] } {
  const dot = (u: number[], v: number[]) => u.reduce((sum, value, i) => sum + value * v[i], 0);
  const [aa, ab, bb, at, bt] = [dot(a, a), dot(a, b), dot(b, b), dot(a, t), dot(b, t)];
  const det = aa * bb - ab * ab;
  return { c: mean(t), m: [(at * bb - bt * ab) / det, (bt * aa - at * ab) / det] };
}

/**
 * The board for a map pack: its H3 res-9 cells laid out as flat-top hexes from their H3 local IJ coordinates, turned
 * so north is as near up as a flat-top grid allows, each raised by its elevation, with its tile variant and the edge
 * pieces along its sides.
 */
export function layoutBoard(pack: readonly HexTerrain[], atlas: Pick<Atlas, "frame" | "anchor" | "board">, options: LayoutOptions): Board {
  const { column, row, rise } = atlas.board;
  const centres = pack.map((hex) => cellToLatLng(hex.h3));
  const [lat0, lng0] = [mean(centres.map(([lat]) => lat)), mean(centres.map(([, lng]) => lng))];
  const dLat = centres.map(([lat]) => lat - lat0);
  const dLng = centres.map(([, lng]) => lng - lng0);

  // Each cell's centre on H3's IJ plane (neighbours 1 apart; H3's _ijkToHex2d), and on the ground (east, north).
  const plane = pack.map(({ h3 }) => {
    const { i, j } = cellToLocalIj(pack[0].h3, h3);
    return [i - j / 2, (j * Math.sqrt(3)) / 2];
  });
  const east = dLng.map((d) => d * Math.cos(lat0 * DEGREES));
  const [px, py] = [plane.map(([x]) => x), plane.map(([, y]) => y)];
  const [mx, my] = [mean(px), mean(py)];
  const [cx, cy] = [px.map((x) => x - mx), py.map((y) => y - my)];
  const [toEast, toNorth] = [leastSquares(cx, cy, east), leastSquares(cx, cy, dLat)];
  // Mirror the plane if H3's turns the other way round from the ground's; then the plane's turn onto the ground.
  const mirror = toEast.m[0] * toNorth.m[1] - toEast.m[1] * toNorth.m[0] < 0 ? -1 : 1;
  const turn = Math.atan2(toNorth.m[0] - mirror * toEast.m[1], toEast.m[0] + mirror * toNorth.m[1]);
  // Flat-top hexes have neighbours due north and south, so the grid's directions land on 30° + k·60° from east.
  const snapped = 30 * DEGREES + Math.round((turn - 30 * DEGREES) / (60 * DEGREES)) * 60 * DEGREES;
  const [cos, sin] = [Math.cos(snapped), Math.sin(snapped)];
  const cells = plane.map(([x, y]) => {
    const [e, north] = [cos * x - sin * mirror * y, sin * x + cos * mirror * y];
    return { q: Math.round(e / (Math.sqrt(3) / 2)), half: Math.round(-2 * north) };
  });

  // Each hex's neighbours, by side, as indices into the pack.
  const at = new Map(cells.map(({ q, half }, n) => [`${q},${half}`, n]));
  const neighbours = cells.map(({ q, half }) =>
    SIDES.flatMap((side) => {
      const next = at.get(`${q + STEPS[side][0]},${half + STEPS[side][1]}`);
      return next === undefined ? [] : [[side, next] as const];
    }),
  );
  // Each hex's tile from its ground cover. Heights in whole terraces from the lowest hex; water sits a step below the
  // land round it.
  const covers = new Map((options.cover ?? []).map((cover) => [cover.h3, cover]));
  const shown = pack.map(({ h3, terrain }) => tileKind(terrain, covers.get(h3)));
  const lowest = Math.min(...pack.map((hex) => hex.elevation));
  const terraces = pack.map((hex) => Math.floor((hex.elevation - lowest) / options.terrace));
  const wet = (n: number) => shown[n].terrain === WATER;
  const levels = terraces.map((height, n) =>
    wet(n) ? Math.min(height, ...neighbours[n].filter(([, m]) => !wet(m)).map(([, m]) => terraces[m] - 1)) : height,
  );
  const heights = levels.map((level) => level - Math.min(...levels));

  // A hex's own piece; a landmark's variant where the board shows it; else, seeded, one of the variants of the hex's
  // kind, or of any kind.
  // No hex shows the same variant as a neighbour of the same terrain picked before it, where its choices allow.
  const variants: number[] = [];
  const choices = pack.map(({ h3, landmark }, n) => choicesOf(h3, landmark, n));
  const alike = (n: number) => neighbours[n].filter(([, m]) => shown[m].terrain === shown[n].terrain).map(([, m]) => m);
  pack.forEach(({ h3 }, n) => {
    const used = new Set(alike(n).filter((m) => m < n).map((m) => variants[m]));
    const fresh = choices[n].filter((v) => !used.has(v));
    const pool = fresh.length ? fresh : choices[n];
    variants[n] = pool[hash(`${options.seed}:${h3}`) % pool.length];
  });
  // A hex its earlier neighbours left no fresh variant (in a wide wood or park, #399): its terrain's patch of the board
  // is re-picked as a whole, by backtracking in seeded order, so no two side by side share a variant where any way of
  // picking allows it.
  const clashes = (n: number) => alike(n).some((m) => variants[m] === variants[n]);
  const settled = new Set<number>();
  for (const start of pack.keys()) {
    if (settled.has(start) || choices[start].length < 2 || !clashes(start)) continue;
    const patch = [start];
    for (let i = 0; i < patch.length; i++) {
      for (const m of alike(patch[i])) if (choices[m].length > 1 && !patch.includes(m)) patch.push(m);
    }
    for (const n of patch) settled.add(n);
    const before = patch.map((n) => variants[n]);
    let steps = 0;
    const pick = (i: number): boolean => {
      if (i === patch.length) return true;
      if (++steps > REPICK_STEPS) return false;
      const n = patch[i];
      const taken = new Set(alike(n).filter((m) => choices[m].length < 2 || patch.indexOf(m) < i).map((m) => variants[m]));
      const turn = hash(`${options.seed}:${pack[n].h3}`);
      const order = choices[n].map((_, k) => choices[n][(turn + k) % choices[n].length]);
      for (const v of order.filter((v) => !taken.has(v))) {
        variants[n] = v;
        if (pick(i + 1)) return true;
      }
      return false;
    };
    if (!pick(0)) patch.forEach((n, k) => (variants[n] = before[k]));
  }
  /** The variants a hex may show: its own piece, or its landmark's, or those of its kind, or of any kind. */
  function choicesOf(h3: string, landmark: string | undefined, n: number): number[] {
    const own = options.pieces?.[h3];
    if (own !== undefined) return [own];
    const { terrain, kind } = shown[n];
    const tile = options.tiles[terrain];
    const marked = landmark && options.landmarks.includes(h3) ? tile.landmarks?.[landmark] : undefined;
    if (marked !== undefined) return [marked];
    const reserved = new Set(Object.values(tile.landmarks ?? {}));
    const free = Array.from({ length: tile.variants }, (_, v) => v).filter((v) => !reserved.has(v));
    const kinded = free.filter((v) => tile.kinds?.[v] === kind);
    return kinded.length ? kinded : free.length ? free : [0];
  }

  const raw = cells.map(({ q, half }) => ({ x: q * column, base: (half / 2) * row }));
  const ox = Math.ceil(atlas.anchor[0] - Math.min(...raw.map(({ x }) => x)));
  // A pixel spare at the top, as `y` is rounded twice (from the rounded `base`).
  const oy = Math.ceil(atlas.anchor[1] - Math.min(...raw.map(({ base }, n) => base - heights[n] * rise))) + 1;
  // A height edge hangs from the raised hex's rim and takes its look. With the board's streets known, a town hex's edge
  // a street or path crosses is a flight of steps, and its others a low stone retaining wall; open country keeps its
  // tile's own edge, a path crossing it or not (#378: a grass bank, not town steps or a fence).
  const heightEdge = (n: number, side: Side) => {
    if (!options.streets || shown[n].terrain !== "town") return options.tiles[shown[n].terrain].edge;
    return options.streets.get(pack[n].h3)?.includes(side) ? "steps" : "wall";
  };
  const hexes: BoardHex[] = pack.map(({ h3, landmark }, n) => {
    const { terrain } = shown[n];
    const height = heights[n];
    const base = Math.round(raw[n].base + oy);
    const edges: BoardEdge[] = [];
    for (const [side, m] of neighbours[n]) {
      if (wet(n) && !wet(m)) edges.push({ style: "shore", side, drop: 1 });
      else if (!wet(n) && wet(m)) edges.push({ style: `bank-${terrain}-${variants[n]}`, side, drop: 1 });
      else if (!wet(n) && heights[m] < height) edges.push({ style: heightEdge(n, side), side, drop: height - heights[m] });
    }
    return {
      h3,
      terrain,
      variant: variants[n],
      height,
      ...(landmark ? { landmark } : {}),
      x: Math.round(raw[n].x + ox),
      y: Math.round(base - height * rise),
      base,
      neighbours: Object.fromEntries(neighbours[n].map(([side, m]) => [side, pack[m].h3])),
      edges,
    };
  });
  // How far below its frame a hex's height edges or fog can stack: down to its lowest neighbour.
  const depth = heights.map((height, n) => Math.max(0, ...neighbours[n].map(([, m]) => height - heights[m])));
  const bottom = Math.max(...hexes.map((hex, n) => hex.y + depth[n] * rise));
  hexes.sort((a, b) => a.base - b.base || a.x - b.x);

  const gx = leastSquares(dLat, dLng, raw.map(({ x }) => x + ox));
  const gy = leastSquares(dLat, dLng, raw.map(({ base }) => base + oy));
  return {
    name: options.name,
    size: [Math.max(...hexes.map((hex) => hex.x)) + atlas.frame[0] - atlas.anchor[0], Math.ceil(bottom) + atlas.frame[1] - atlas.anchor[1]],
    rise,
    hexes,
    geo: { origin: [lat0, lng0], matrix: [gx.m, gy.m], offset: [gx.c, gy.c] },
  };
}
