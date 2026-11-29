// Each town hex's own layout for the demo board (#16): how many houses its density gives it, which of its sides a
// street crosses (matched with the hex across), and where its streets, houses, gardens and trees stand. Imported by
// tools/map/demo.mjs through Node's type stripping, so it imports other modules for types only.
import type { Side } from "./board";

type Point = [number, number];

/** A town hex's layout in its own metres (x east, z south, from its centre), as design/map/src/town.mjs builds it. */
export type TownPlan = {
  paths: { points: Point[]; width: number }[];
  plaza?: { at: Point; x: number; z: number };
  /** What stands in the middle of the square. */
  centre?: { at: Point; kind: "fountain" | "tree" | "well" };
  church?: { at: Point; turn: number };
  /** Each house: its `form`, its walls `width` wide and `storeys` tall, under a `shape` of roof in the `roof` ramp. */
  houses: { at: Point; turn: number; form: Form; storeys: number; width: number; roof: string; shape: string }[];
  /** Lawns and garden grass on the town floor, half-sizes `x` and `z`, turned by `turn`. */
  lawns: { at: Point; x: number; z: number; turn: number }[];
  trees: { at: Point; size: number }[];
  bushes: { at: Point; colour: string; size: number }[];
  hedges: { from: Point; to: Point }[];
};

/** A street across one side of a hex, `width` metres wide, the same on both hexes that share the side. */
export type Street = { side: Side; width: number };

export type TownHex = {
  h3: string;
  /** From `tileKind`: dense, mid, sparse, square or street. */
  kind?: string;
  /** The hex shows its church. */
  church?: boolean;
  houses: number;
  streets: Street[];
  /** Its share of green space. */
  green: number;
  /** The sides with town across them. Houses and gardens may reach over its south-facing ones, and keep clear of the
   * others, which belong to the town beside it. */
  town?: Side[];
};

/**
 * The forms of house: a narrow, tall `tall` house, a `house`, and a wide, low `cottage` under a long roof, each with
 * its widths (metres), storeys and roof shapes.
 */
export type Form = "tall" | "house" | "cottage";
export const FORMS: Record<Form, { width: [number, number]; storeys: number[]; shapes: string[] }> = {
  tall: { width: [0.038, 0.044], storeys: [3], shapes: ["hat", "hip"] },
  house: { width: [0.046, 0.056], storeys: [2, 2, 3], shapes: ["hat", "gable", "hip"] },
  cottage: { width: [0.068, 0.082], storeys: [1], shapes: ["gable"] },
};

/** The roof ramps and shapes a house can have (map-style.json, design/map/src/town.mjs). */
export const ROOFS = ["town-roof", "terracotta", "slate", "moss"];
export const SHAPES = ["hat", "gable", "hip"];
/** The sides whose strip a town hex may build over, into the town in front of it; the town behind owns the others. */
export const SPILL: Side[] = ["se", "s", "sw"];

const SIDES: Side[] = ["n", "ne", "se", "s", "sw", "nw"];
const OPPOSITE: Record<Side, Side> = { n: "s", ne: "sw", se: "nw", s: "n", sw: "ne", nw: "se" };
// A lane's width, and a broad street's where both hexes average BUSY metres of street; the odds a street crosses a side
// between two town hexes run from QUIET to SURE as their street metres reach FULL.
const [LANE, BROAD, BUSY] = [0.042, 0.058, 2400];
const [QUIET, SURE, FULL] = [0.3, 0.9, 2600];
const GARDEN = ["woodland-canopy", "shrub", "flower"];

/** FNV-1a and mulberry32, as tools/creatures/seed.mjs, so a hex always gets the same layout. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
function seeded(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * How many houses each town hex gets, from its density (any measure; higher is denser), by rank: 1–3 for the sparser
 * half, 4–6 for the next third or so, and 7–10 only for the densest few.
 */
export function houseCounts(density: readonly number[]): number[] {
  const counts: number[] = new Array(density.length);
  const order = density.map((value, i) => [value, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  order.forEach(([, i], rank) => {
    const p = order.length > 1 ? rank / (order.length - 1) : 0;
    if (p < 0.5) counts[i] = 1 + Math.min(2, Math.floor((p / 0.5) * 3));
    else if (p < 0.85) counts[i] = 4 + Math.min(2, Math.floor(((p - 0.5) / 0.35) * 3));
    else counts[i] = 7 + Math.min(3, Math.floor(((p - 0.85) / 0.15) * 4));
  });
  return counts;
}

/**
 * The streets across each town hex's sides: between two neighbouring town hexes a street crosses the side they share
 * more often the more street both have (`streets`, metres per hex), seeded per side, and every town hex next to
 * another gets at least one. Busy sides get a broad street. A path also crosses every side between two hexes one after
 * the other on `route` (cells in walking order), whatever their terrain, so the walk reads as one path.
 */
export function streetSides(
  hexes: readonly { h3: string; terrain: string; neighbours: Partial<Record<Side, string>> }[],
  streets: ReadonlyMap<string, number>,
  seed: number,
  route: readonly string[] = [],
): Map<string, Street[]> {
  const town = new Map(hexes.filter((hex) => hex.terrain === "town").map((hex) => [hex.h3, hex]));
  const sides = new Map([...town.keys(), ...route].map((h3): [string, Street[]] => [h3, []]));
  const metres = (a: string, b: string) => ((streets.get(a) ?? 0) + (streets.get(b) ?? 0)) / 2;
  const link = (a: string, side: Side, b: string) => {
    const width = metres(a, b) >= BUSY ? BROAD : LANE;
    sides.get(a)!.push({ side, width });
    sides.get(b)!.push({ side: OPPOSITE[side], width });
  };
  for (const hex of town.values()) {
    for (const side of SIDES) {
      const next = hex.neighbours[side];
      if (!next || !town.has(next) || next < hex.h3) continue;
      const odds = Math.min(SURE, Math.max(QUIET, metres(hex.h3, next) / FULL));
      if (hash(`${seed}:street:${hex.h3}:${next}`) / 4294967296 < odds) link(hex.h3, side, next);
    }
  }
  for (const hex of town.values()) {
    if (sides.get(hex.h3)!.length) continue;
    const options = SIDES.filter((side) => town.has(hex.neighbours[side] ?? ""));
    const best = options.sort((a, b) => (streets.get(hex.neighbours[b]!) ?? 0) - (streets.get(hex.neighbours[a]!) ?? 0))[0];
    if (best) link(hex.h3, best, hex.neighbours[best]!);
  }
  const every = new Map(hexes.map((hex) => [hex.h3, hex]));
  for (let i = 0; i + 1 < route.length; i++) {
    const side = SIDES.find((s) => every.get(route[i])?.neighbours[s] === route[i + 1]);
    if (side && !sides.get(route[i])!.some((street) => street.side === side)) link(route[i], side, route[i + 1]);
  }
  for (const list of sides.values()) list.sort((a, b) => SIDES.indexOf(a.side) - SIDES.indexOf(b.side));
  return sides;
}

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function fromSegment(p: Point, a: Point, b: Point): number {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return distance(p, [a[0] + t * dx, a[1] + t * dz]);
}
/** A house's turn to line up with a street running at `angle`, kept within an eighth of a turn of facing south. */
const alongStreet = (angle: number) => {
  const turn = -angle;
  return turn - Math.round(turn / (Math.PI / 2)) * (Math.PI / 2);
};

/** The outward normal of `side` (x east, z south). */
const out = (side: Side): Point => {
  const k = SIDES.indexOf(side);
  return [Math.sin((k * Math.PI) / 3), -Math.cos((k * Math.PI) / 3)];
};

/**
 * A street or path for each of `streets` from the exact middle of its side, square to the edge (so it meets the one
 * in the hex across), curving in to `hub`.
 */
function arms(streets: readonly Street[], hub: Point, apothem: number, jitter: (size: number) => number): TownPlan["paths"] {
  return streets.map(({ side, width }) => {
    const [nx, nz] = out(side);
    const bend: Point = [nx * apothem * 0.35 + hub[0] * 0.5 + jitter(0.04), nz * apothem * 0.35 + hub[1] * 0.5 + jitter(0.04)];
    const points: Point[] = [[nx * apothem * 1.02, nz * apothem * 1.02], [nx * apothem * 0.7, nz * apothem * 0.7], bend, hub];
    return { points, width };
  });
}

/** The paths through a hex that isn't town but lies on a street or the walk, such as a park or a wood. */
export function pathPlan(h3: string, streets: readonly Street[], radius: number, seed: number): Pick<TownPlan, "paths"> {
  const random = seeded(hash(`${seed}:${h3}`));
  const jitter = (size: number) => (random() - 0.5) * size;
  return { paths: arms(streets, [jitter(0.05), jitter(0.05)], (radius * Math.sqrt(3)) / 2, jitter) };
}

/**
 * The layout of a town hex of circumradius `radius` metres, seeded by its id: its streets run in from the middle of
 * each street side to a hub, its houses line them out to the hex's edges (or scatter, round a square, or pack in
 * rows, by its kind), and gardens, hedges and trees fill the gaps.
 */
export function townPlan(hex: TownHex, radius: number, seed: number): TownPlan {
  const random = seeded(hash(`${seed}:${hex.h3}`));
  const jitter = (size: number) => (random() - 0.5) * size;
  const apothem = (radius * Math.sqrt(3)) / 2;
  /** How far `p` lies in from `side`, and inside the hex (from its nearest side), in metres (negative outside). */
  const fromSide = (p: Point, side: Side) => apothem - (p[0] * out(side)[0] + p[1] * out(side)[1]);
  const inside = (p: Point) => Math.min(...SIDES.map((side) => fromSide(p, side)));
  // Town across a south-facing side carries this hex's houses over it; town across any other side owns that strip.
  const spill = (hex.town ?? []).filter((side) => SPILL.includes(side));
  const kept = (hex.town ?? []).filter((side) => !SPILL.includes(side));
  const room = (p: Point) => Math.min(inside(p) - 0.034, ...kept.map((side) => fromSide(p, side) - 0.068));

  const hub: Point = [jitter(0.06), jitter(0.05)];
  const plaza = hex.kind === "square" ? { at: hub, x: 0.075, z: 0.058 } : undefined;
  const church = hex.church ? { at: [hub[0] - 0.02, hub[1] - 0.075] as Point, turn: 0.25 } : undefined;
  const paths = arms(hex.streets, hub, apothem, jitter);
  /** How far `p` is from the nearest street's edge. */
  const offStreet = (p: Point) =>
    Math.min(Infinity, ...paths.flatMap(({ points, width }) => points.slice(1).map((b, k) => fromSegment(p, points[k], b) - width / 2)));
  const onPlaza = (p: Point, margin: number) => plaza !== undefined && Math.abs(p[0] - plaza.at[0]) < plaza.x + margin && Math.abs(p[1] - plaza.at[1]) < plaza.z + margin;
  const nearChurch = (p: Point, margin: number) => church !== undefined && distance(p, church.at) < margin;

  // Where houses may go, best first: along the streets from the edge inwards, round the square, or anywhere.
  const style = hex.kind === "sparse" ? "scatter" : hex.kind === "square" ? "court" : hex.kind === "dense" || hex.kind === "street" ? "rows" : ["rows", "rows", "scatter", "court"][Math.floor(random() * 4)];
  const gap = style === "rows" ? 0.06 : 0.08;
  const spots: { at: Point; turn: number }[] = [];
  /** A spot `depth` in from side `k`, `along` it from its middle. */
  const bySide = (k: number, depth: number, along: number): Point => {
    const [normal, tangent] = [out(SIDES[k]), [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)]];
    return [normal[0] * (apothem - depth) + tangent[0] * along, normal[1] * (apothem - depth) + tangent[1] * along];
  };
  // Houses over the south-facing sides into the town in front first, clear of the street across the middle, then a
  // couple near other edges, so the town runs on into the next hex.
  for (const side of spill) {
    for (const hand of random() < 0.5 ? [1, -1] : [-1, 1]) {
      spots.push({ at: bySide(SIDES.indexOf(side), 0.034 + random() * 0.008, hand * (0.045 + random() * 0.05)), turn: 0.05 + random() * 0.4 });
    }
  }
  for (let i = 0; hex.houses >= 3 && i < 2; i++) {
    spots.push({ at: bySide(Math.floor(random() * 6), 0.045 + random() * 0.025, jitter(0.2)), turn: 0.05 + random() * 0.4 });
  }
  for (const { points, width } of style === "scatter" ? [] : paths) {
    for (let k = 0; k + 1 < points.length; k++) {
      const [a, b] = [points[k], points[k + 1]];
      const length = distance(a, b);
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const across: Point = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
      for (let t = k === 0 ? 0.05 : gap / 2; t < length; t += gap) {
        for (const hand of [1, -1]) {
          const reach = width / 2 + 0.042 + random() * 0.012;
          const at: Point = [a[0] + ((b[0] - a[0]) * t) / length + hand * across[0] * reach, a[1] + ((b[1] - a[1]) * t) / length + hand * across[1] * reach];
          spots.push({ at, turn: alongStreet(angle) + 0.15 + jitter(0.2) });
        }
      }
    }
  }
  if (style === "court") {
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * 2 * Math.PI + random() * 0.3;
      spots.push({ at: [hub[0] + Math.cos(angle) * 0.115, hub[1] + Math.sin(angle) * 0.1], turn: 0.1 + random() * 0.3 });
    }
  }
  for (let i = 0; i < 300; i++) {
    const [angle, far] = [random() * 2 * Math.PI, apothem * Math.sqrt(random())];
    spots.push({ at: [Math.cos(angle) * far, Math.sin(angle) * far], turn: 0.05 + random() * 0.4 });
  }

  const houses: TownPlan["houses"] = [];
  const storeys = () => (hex.kind === "sparse" ? 1 + (random() < 0.5 ? 1 : 0) : 2 + (random() < (hex.kind === "dense" || hex.kind === "street" ? 0.45 : 0.2) ? 1 : 0));
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  for (const { at, turn } of spots) {
    if (houses.length >= hex.houses) break;
    if (room(at) < 0 || offStreet(at) < 0.03 || onPlaza(at, 0.02) || nearChurch(at, 0.11)) continue;
    if (houses.some((house) => distance(house.at, at) < 0.058)) continue;
    // A seeded house; a roof unlike any house beside it.
    const house = { at, turn, form: "house" as Form, storeys: storeys(), width: Number((0.04 + random() * 0.018).toFixed(4)), roof: pick(ROOFS), shape: pick(SHAPES) };
    const beside = houses.filter((other) => distance(other.at, at) < 0.075);
    for (let turnRoof = 0; turnRoof < ROOFS.length && beside.some((o) => o.roof === house.roof && o.shape === house.shape && o.storeys === house.storeys); turnRoof++) {
      house.roof = ROOFS[(ROOFS.indexOf(house.roof) + 1) % ROOFS.length];
    }
    houses.push(house);
  }

  // Trees towards the edges, more where it's green and sparse; gardens and hedges by the quieter houses.
  const trees: TownPlan["trees"] = [];
  const wanted = Math.min(7, (hex.kind === "sparse" ? 3 : hex.kind === "dense" ? 0 : 1) + Math.round(hex.green * (hex.kind === "dense" ? 4 : 6)));
  for (let i = 0; i < 200 && trees.length < wanted; i++) {
    const [angle, far] = [random() * 2 * Math.PI, apothem * (0.45 + 0.55 * random())];
    const at: Point = [Math.cos(angle) * far, Math.sin(angle) * far];
    if (inside(at) < 0.012 || offStreet(at) < 0.03 || onPlaza(at, 0.01) || nearChurch(at, 0.1)) continue;
    if (houses.some((house) => distance(house.at, at) < 0.055) || trees.some((tree) => distance(tree.at, at) < 0.06)) continue;
    trees.push({ at, size: 0.024 + random() * 0.012 });
  }
  if (plaza) for (const hand of [-1, 1]) trees.push({ at: [plaza.at[0] + hand * plaza.x * 0.7, plaza.at[1] - plaza.z * 0.6], size: 0.026 });

  const bushes: TownPlan["bushes"] = [];
  const hedges: TownPlan["hedges"] = [];
  const clear = (p: Point, room: number) => inside(p) >= 0.01 && offStreet(p) >= room && !onPlaza(p, 0) && !nearChurch(p, 0.08);
  for (const house of hex.kind === "dense" ? [] : houses) {
    for (let i = 0; i < 1 + Math.floor(random() * 2); i++) {
      const angle = random() * 2 * Math.PI;
      const at: Point = [house.at[0] + Math.cos(angle) * 0.045, house.at[1] + Math.sin(angle) * 0.04];
      if (!clear(at, 0.012) || houses.some((other) => distance(other.at, at) < 0.034) || bushes.some((bush) => distance(bush.at, at) < 0.02)) continue;
      bushes.push({ at, colour: GARDEN[Math.floor(random() * GARDEN.length)], size: 0.011 + random() * 0.004 });
    }
    if (random() < (hex.kind === "sparse" ? 0.6 : 0.3)) {
      const [c, s] = [Math.cos(-house.turn), Math.sin(-house.turn)];
      const centre: Point = [house.at[0] - s * 0.05, house.at[1] + c * 0.05];
      const half = 0.025 + random() * 0.012;
      const [from, to]: Point[] = [[centre[0] - c * half, centre[1] - s * half], [centre[0] + c * half, centre[1] + s * half]];
      const crowded = [from, to, centre].some((p) => !clear(p, 0.015) || houses.some((other) => distance(other.at, p) < 0.035));
      if (!crowded) hedges.push({ from, to });
    }
  }
  // Gardens run on over the south-facing sides into the town in front: a hedge and a bush or two across each.
  for (const side of spill) {
    const k = SIDES.indexOf(side);
    const along = (random() < 0.5 ? 1 : -1) * (0.05 + random() * 0.03);
    const [from, to] = [bySide(k, 0.004, along - 0.025), bySide(k, 0.004, along + 0.025)];
    const near = (p: Point) => houses.some((house) => distance(house.at, p) < 0.035) || offStreet(p) < 0.015;
    if (![from, to].some(near)) hedges.push({ from, to });
    const at = bySide(k, -0.004, -along);
    if (!near(at)) bushes.push({ at, colour: GARDEN[Math.floor(random() * GARDEN.length)], size: 0.012 + random() * 0.004 });
  }
  // A square's centrepiece: a tree where the hex is green, else a fountain.
  const centre = plaza ? { at: hub, kind: hex.green >= 0.1 ? ("tree" as const) : ("fountain" as const) } : undefined;
  return { paths, ...(plaza ? { plaza, centre } : {}), ...(church ? { church } : {}), houses, lawns: [], trees, bushes, hedges };
}
