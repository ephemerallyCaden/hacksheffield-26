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
  /** Its real streets (#332), in its own metres: laid instead of streets from its sides, and lined with its houses. */
  paths?: TownPlan["paths"];
};

/**
 * The forms of house: a narrow, tall `tall` house, a `house`, and a wide, low `cottage` under a long gabled or hipped
 * roof, each with its widths (metres), storeys and roof shapes.
 */
export type Form = "tall" | "house" | "cottage";
export const FORMS: Record<Form, { width: [number, number]; storeys: number[]; shapes: string[] }> = {
  tall: { width: [0.038, 0.044], storeys: [3], shapes: ["hat", "hip"] },
  house: { width: [0.046, 0.056], storeys: [2, 2, 3], shapes: ["hat", "gable", "hip"] },
  cottage: { width: [0.068, 0.082], storeys: [1], shapes: ["gable", "hip"] },
};

/** Each kind of town's mix of house forms, as shares. */
const MIX: Record<string, [Form, number][]> = {
  dense: [["tall", 0.45], ["house", 0.45], ["cottage", 0.1]],
  street: [["tall", 0.35], ["house", 0.5], ["cottage", 0.15]],
  square: [["tall", 0.35], ["house", 0.5], ["cottage", 0.15]],
  mid: [["tall", 0.2], ["house", 0.5], ["cottage", 0.3]],
  sparse: [["house", 0.45], ["cottage", 0.55]],
};

/** `count` houses as clusters of 2–5, seeded: one cluster of up to three, else a few, none of a single house. */
function clusterSizes(count: number, random: () => number): number[] {
  if (count <= 3) return [count];
  const sizes: number[] = [];
  for (let left = count; left > 0; ) {
    if (left <= 3 || (left <= 5 && random() < 0.5)) {
      sizes.push(left);
      break;
    }
    const size = 2 + Math.floor(random() * (Math.min(5, left - 2) - 1));
    sizes.push(size);
    left -= size;
  }
  return sizes;
}

/** How often a cluster takes each roof colour: brown and terracotta on most, slate and moss as accents. */
const ROOF_MIX: [string, number][] = [["town-roof", 0.37], ["terracotta", 0.33], ["slate", 0.15], ["moss", 0.15]];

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

/** Points every `step` metres along `points` from `step / 2` in, each with the way it runs and the way across it. */
function alongPath(points: readonly Point[], step: number): { at: Point; angle: number; across: Point }[] {
  const spots: { at: Point; angle: number; across: Point }[] = [];
  let [walked, next] = [0, step / 2];
  for (let k = 0; k + 1 < points.length; k++) {
    const [a, b] = [points[k], points[k + 1]];
    const length = distance(a, b);
    if (!length) continue;
    const across: Point = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
    for (; next <= walked + length; next += step) {
      const t = (next - walked) / length;
      spots.push({ at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], angle: Math.atan2(b[1] - a[1], b[0] - a[0]), across });
    }
    walked += length;
  }
  return spots;
}

/**
 * The layout of a town hex of circumradius `radius` metres, seeded by its id: its streets run in from the middle of
 * each street side to a hub, its houses line them out to the hex's edges (or scatter, round a square, or pack in
 * rows, by its kind), and gardens, hedges and trees fill the gaps.
 */
export function townPlan(hex: TownHex, radius: number, seed: number): TownPlan {
  // A few seeded tries, keeping the first where no house stands alone in a hex of several.
  let tried: { plan: TownPlan; alone: boolean } | undefined;
  for (let attempt = 0; attempt < 6 && (!tried || tried.alone); attempt++) {
    tried = layTown(hex, radius, seeded(hash(attempt ? `${seed}:${hex.h3}:${attempt}` : `${seed}:${hex.h3}`)));
  }
  return tried!.plan;
}

/** One try at townPlan's layout, with `random`; `alone` if a house of a hex of several ended up in no cluster. */
function layTown(hex: TownHex, radius: number, random: () => number): { plan: TownPlan; alone: boolean } {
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
  const paths = hex.paths ?? arms(hex.streets, hub, apothem, jitter);
  /** How far `p` is from the nearest street's edge. */
  const offStreet = (p: Point) =>
    Math.min(Infinity, ...paths.flatMap(({ points, width }) => points.slice(1).map((b, k) => fromSegment(p, points[k], b) - width / 2)));
  const onPlaza = (p: Point, margin: number) => plaza !== undefined && Math.abs(p[0] - plaza.at[0]) < plaza.x + margin && Math.abs(p[1] - plaza.at[1]) < plaza.z + margin;
  const nearChurch = (p: Point, margin: number) => church !== undefined && distance(p, church.at) < margin;

  // Where a cluster may start, best first, with the way its row runs: over the south-facing sides into the town in
  // front (along the side, clear of the street across its middle), near other edges, along the streets out from the
  // edges, round the square, then anywhere.
  const style = hex.kind === "sparse" ? "scatter" : hex.kind === "square" ? "court" : hex.kind === "dense" || hex.kind === "street" ? "rows" : ["rows", "rows", "scatter", "court"][Math.floor(random() * 4)];
  const anchors: { at: Point; angle: number }[] = [];
  /** A spot `depth` in from side `k`, `along` it from its middle. */
  const bySide = (k: number, depth: number, along: number): Point => {
    const [normal, tangent] = [out(SIDES[k]), [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)]];
    return [normal[0] * (apothem - depth) + tangent[0] * along, normal[1] * (apothem - depth) + tangent[1] * along];
  };
  for (const side of spill) {
    const k = SIDES.indexOf(side);
    const inward = Math.atan2(-out(side)[1], -out(side)[0]);
    for (const hand of random() < 0.5 ? [1, -1, 1, -1] : [-1, 1, -1, 1]) {
      const at = bySide(k, 0.036 + random() * 0.006, hand * (0.035 + random() * 0.06));
      anchors.push({ at, angle: (k * Math.PI) / 3 + (hand < 0 ? Math.PI : 0) }, { at, angle: inward });
    }
  }
  for (let i = 0; i < 3; i++) {
    const k = Math.floor(random() * 6);
    anchors.push({ at: bySide(k, 0.045 + random() * 0.025, jitter(0.16)), angle: (k * Math.PI) / 3 + (random() < 0.5 ? Math.PI : 0) });
  }
  // Along real streets (#332), whose segments are short, every 0.07 m of the whole street; along laid ones, each arm.
  for (const { points, width } of style === "scatter" || !hex.paths ? [] : paths) {
    for (const { at, angle, across } of alongPath(points, 0.07)) {
      for (const hand of [1, -1]) {
        const reach = width / 2 + 0.04 + random() * 0.01;
        anchors.push({ at: [at[0] + hand * across[0] * reach, at[1] + hand * across[1] * reach], angle });
      }
    }
  }
  for (const { points, width } of style === "scatter" || hex.paths ? [] : paths) {
    for (let k = 0; k + 1 < points.length; k++) {
      const [a, b] = [points[k], points[k + 1]];
      const length = distance(a, b);
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const across: Point = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
      for (let t = k === 0 ? 0.05 : 0.04; t < length; t += 0.07) {
        for (const hand of [1, -1]) {
          const reach = width / 2 + 0.04 + random() * 0.01;
          anchors.push({ at: [a[0] + ((b[0] - a[0]) * t) / length + hand * across[0] * reach, a[1] + ((b[1] - a[1]) * t) / length + hand * across[1] * reach], angle });
        }
      }
    }
  }
  if (style === "court") {
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * 2 * Math.PI + random() * 0.3;
      anchors.push({ at: [hub[0] + Math.cos(angle) * 0.12, hub[1] + Math.sin(angle) * 0.1], angle: angle + Math.PI / 2 });
    }
  }
  for (let i = 0; i < 300; i++) {
    const [angle, far] = [random() * 2 * Math.PI, apothem * Math.sqrt(random())];
    anchors.push({ at: [Math.cos(angle) * far, Math.sin(angle) * far], angle: random() * Math.PI });
  }

  // Each house's form, seeded by the hex's kind; a lone house is a cottage.
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const mix = MIX[hex.kind ?? "mid"] ?? MIX.mid;
  const forms: Form[] = Array.from({ length: hex.houses }, () => {
    if (hex.houses === 1) return "cottage";
    let roll = random();
    return (mix.find(([, share]) => (roll -= share) < 0) ?? mix[0])[0];
  });

  // Houses in clusters and terraces of 2–5 along the streets, their walls touching and roofs overlapping, with gaps
  // between the clusters. A cluster that fits nowhere splits in two.
  const houses: TownPlan["houses"] = [];
  const fits = (at: Point, width: number, others: readonly TownPlan["houses"][number][]) =>
    room(at) >= 0 && offStreet(at) >= 0.03 && !onPlaza(at, 0.02) && !nearChurch(at, 0.11) &&
    others.every((other) => distance(other.at, at) >= Math.max(0.058, (other.width + width) / 2 + 0.035));
  type House = TownPlan["houses"][number];
  /** A house of `form` with its walls `spacing` on from `prev` along `angle` (or at `at`), if it fits clear of `others`. */
  const build = (form: Form, angle: number, at: Point, others: readonly House[], prev?: House, stagger = 0): House | null => {
    const shape = FORMS[form];
    const width = Number((shape.width[0] + random() * (shape.width[1] - shape.width[0])).toFixed(5));
    const spacing = prev ? Math.max(0.0505, (prev.width + width) / 2 + 0.002) : 0;
    const base: Point = prev ? [prev.at[0] + Math.cos(angle) * spacing, prev.at[1] + Math.sin(angle) * spacing] : at;
    const placed: Point = [base[0] - Math.sin(angle) * stagger, base[1] + Math.cos(angle) * stagger];
    if (!fits(placed, width, others)) return null;
    return { at: placed, turn: alongStreet(angle) + jitter(0.08), form, storeys: pick(shape.storeys), width, roof: pick(ROOFS), shape: pick(shape.shapes) };
  };
  /**
   * As much of the cluster of `kinds` as fits, laid from `start` along its row (turning a corner after three, as an
   * L, if `bend`): at least `least` houses, or none.
   */
  const lay = (start: { at: Point; angle: number }, kinds: Form[], bend: number, least: number) => {
    const row: House[] = [];
    let angle = start.angle;
    for (const [i, form] of kinds.entries()) {
      if (bend && i === 3) angle += bend;
      const house = build(form, angle, start.at, houses, row[i - 1], (i % 2 ? 1 : -1) * 0.004);
      if (!house) break;
      row.push(house);
    }
    return row.length >= least ? { row, angle } : null;
  };
  const clusters: { row: House[]; angle: number }[] = [];
  /** Adds a house of `form` to either end of a cluster with room, if one fits: true if it did. */
  const join = (form: Form) => {
    for (const cluster of clusters.filter((c) => c.row.length < 5)) {
      const others = houses.filter((h) => !cluster.row.includes(h));
      // Its two ends first, then behind or in front of any of its houses, roofs overlapping back to front.
      const spots: [House, number, boolean][] = [[cluster.row.at(-1)!, cluster.angle, true], [cluster.row[0], cluster.angle + Math.PI, false]];
      for (const member of cluster.row) spots.push([member, cluster.angle - Math.PI / 2, true], [member, cluster.angle + Math.PI / 2, true]);
      for (const [end, angle, last] of spots) {
        const house = build(form, angle, end.at, others, end);
        if (!house || cluster.row.some((member) => member !== end && distance(member.at, house.at) < 0.0505)) continue;
        house.turn = alongStreet(cluster.angle) + jitter(0.08);
        if (last) cluster.row.push(house);
        else cluster.row.unshift(house);
        houses.push(house);
        return true;
      }
    }
    return false;
  };
  const sizes = clusterSizes(hex.houses, random);
  for (let next = 0; sizes.length; ) {
    const size = sizes.shift()!;
    const kinds = forms.slice(next, next + size);
    const bend = size >= 4 && random() < 0.4 ? (random() < 0.5 ? 1 : -1) * (Math.PI / 2) : 0;
    // A single house (but a hex's only one) joins the end of a cluster with room; failing that it stands alone.
    if (size === 1 && hex.houses > 1 && join(kinds[0])) {
      next += 1;
      continue;
    }
    let cluster: { row: House[]; angle: number } | null = null;
    for (const anchor of anchors) if ((cluster = lay(anchor, kinds, bend, Math.min(2, size)))) break;
    if (!cluster) {
      if (join(kinds[0])) {
        next += 1;
        if (size > 1) sizes.unshift(size - 1);
      } else if (size > 1) sizes.unshift(Math.ceil(size / 2), Math.floor(size / 2));
      else next += 1;
      continue;
    }
    clusters.push(cluster);
    houses.push(...cluster.row);
    next += cluster.row.length;
    // What didn't fit goes on in a cluster of its own, or a single house joins the next cluster, or this one's far end.
    const rest = size - cluster.row.length;
    if (rest >= 2) sizes.unshift(rest);
    else if (rest === 1 && sizes.length && sizes[0] < 5) sizes[0] += 1;
    else if (rest === 1) sizes.unshift(1);
  }
  // A house left standing alone moves to join a cluster, if one has room for it.
  for (const lone of clusters.filter((c) => c.row.length === 1 && hex.houses > 1)) {
    const [house] = lone.row;
    houses.splice(houses.indexOf(house), 1);
    clusters.splice(clusters.indexOf(lone), 1);
    if (!join(house.form)) {
      houses.push(house);
      clusters.push(lone);
    }
  }
  // One roof colour per cluster. A house beside another of the same roof, shape and height takes its form's next roof
  // shape, then its next height.
  for (const cluster of clusters) {
    let roll = random();
    const roof = (ROOF_MIX.find(([, share]) => (roll -= share) < 0) ?? ROOF_MIX[0])[0];
    for (const house of cluster.row) house.roof = roof;
  }
  for (const house of houses) {
    const twin = () => houses.some((o) => o !== house && distance(o.at, house.at) < 0.075 && o.roof === house.roof && o.shape === house.shape && o.storeys === house.storeys);
    const { shapes, storeys } = FORMS[house.form];
    for (let k = 0; k < shapes.length && twin(); k++) house.shape = shapes[(shapes.indexOf(house.shape) + 1) % shapes.length];
    const heights = [...new Set(storeys)];
    for (let k = 0; k < heights.length && twin(); k++) house.storeys = heights[(heights.indexOf(house.storeys) + 1) % heights.length];
  }

  // Lawns and garden grass in the gaps, a few large patches, more where the hex is green.
  const lawns: TownPlan["lawns"] = [];
  const wantLawns = Math.min(5, (hex.kind === "dense" ? 1 : 3) + Math.round(hex.green * 6));
  for (let i = 0; i < 300 && lawns.length < wantLawns; i++) {
    const [angle, far] = [random() * 2 * Math.PI, apothem * Math.sqrt(random())];
    const at: Point = [Math.cos(angle) * far, Math.sin(angle) * far];
    const [x, z] = [0.03 + random() * 0.035, 0.022 + random() * 0.022];
    const size = Math.min(x, z);
    if (inside(at) < 0 || offStreet(at) < size || onPlaza(at, size) || nearChurch(at, 0.09 + size)) continue;
    if (houses.some((house) => distance(house.at, at) < house.width / 2 + size + 0.006) || lawns.some((lawn) => distance(lawn.at, at) < 0.06)) continue;
    lawns.push({ at, x, z, turn: random() * Math.PI });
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
  const plan = { paths, ...(plaza ? { plaza, centre } : {}), ...(church ? { church } : {}), houses, lawns, trees, bushes, hedges };
  return { plan, alone: hex.houses > 1 && clusters.some((cluster) => cluster.row.length === 1) };
}
