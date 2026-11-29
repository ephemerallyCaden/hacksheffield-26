import { latLngToCell } from "h3-js";
import { describe, expect, it } from "vitest";
import { CoverPack } from "../../../contracts/cover";
import { TerrainPack } from "../../../contracts/terrain";
import { DemoTrack } from "../../../contracts/track";
import coverJson from "../../../fixtures/cover/demo.v1.json";
import terrainJson from "../../../fixtures/terrain/sample.v1.json";
import walkJson from "../../../fixtures/tracks/demo-walk.json";
import type { Atlas, Side } from "./board";
import { layoutBoard } from "./layout";
import { houseCounts, ROOFS, SHAPES, SPILL, streetSides, townPlan, type TownPlan } from "./plan";

const RADIUS = 0.2778;
const APOTHEM = (RADIUS * Math.sqrt(3)) / 2;
const SEED = 99;
const OUT: Record<Side, [number, number]> = {
  n: [0, -1],
  ne: [Math.sqrt(3) / 2, -0.5],
  se: [Math.sqrt(3) / 2, 0.5],
  s: [0, 1],
  sw: [-Math.sqrt(3) / 2, 0.5],
  nw: [-Math.sqrt(3) / 2, -0.5],
};
const OPPOSITE: Record<Side, Side> = { n: "s", ne: "sw", se: "nw", s: "n", sw: "ne", nw: "se" };
/** How far (x, z) lies in from `side`, in metres. */
const fromSide = ([x, z]: [number, number], side: Side) => APOTHEM - (x * OUT[side][0] + z * OUT[side][1]);
const TOWN_KINDS = ["dense", "mid", "mid", "church", "sparse", "square", "street", "sparse"];
const TILES = {
  field: { variants: 2, edge: "log" },
  grass: { variants: 3, edge: "log" },
  moor: { variants: 2, edge: "cliff" },
  path: { variants: 2, edge: "cliff" },
  town: { variants: 8, edge: "cliff", landmarks: { church: 3 }, kinds: TOWN_KINDS },
  water: { variants: 1, edge: "cliff" },
  woodland: { variants: 3, edge: "log" },
};
const ATLAS: Pick<Atlas, "frame" | "anchor" | "board"> = { frame: [146, 121], anchor: [73, 67], board: { column: 96, row: 63.582, rise: 15.099 } };
const WALK = ["8919420cbabffff", "8919420cbbbffff", "8919420cba3ffff", "8919420cbb7ffff"];

/** The demo board as tools/map/demo.mjs makes it: its walk, streets, town plans and the board with their pieces. */
function demo() {
  const cover = CoverPack.parse(coverJson);
  const pack = TerrainPack.parse(terrainJson);
  const options = { name: "demo", tiles: TILES, terrace: 25, landmarks: ["8919420c973ffff"], seed: SEED, cover };
  const lattice = layoutBoard(pack, ATLAS, options);
  const route = DemoTrack.parse(walkJson)
    .map(({ lat, lng }) => latLngToCell(lat, lng, 9))
    .filter((cell, i, cells) => cell !== cells[i - 1]);
  const streets = streetSides(lattice.hexes, new Map(cover.map((c) => [c.h3, c.streets])), SEED, route);
  const town = lattice.hexes.filter((hex) => hex.terrain === "town");
  const covers = new Map(cover.map((c) => [c.h3, c]));
  const counts = houseCounts(town.map((hex) => covers.get(hex.h3)!.buildings));
  const plans = new Map<string, TownPlan>();
  town.forEach((hex, n) => {
    const plan = townPlan(
      {
        h3: hex.h3,
        kind: TOWN_KINDS[hex.variant],
        church: hex.variant === 3,
        houses: counts[n],
        streets: streets.get(hex.h3) ?? [],
        green: covers.get(hex.h3)!.green,
        town: (Object.entries(hex.neighbours) as [Side, string][]).filter(([, h3]) => town.some((t) => t.h3 === h3)).map(([side]) => side),
      },
      RADIUS,
      SEED,
    );
    plans.set(hex.h3, plan);
  });
  // Every town hex and every hex on the walk gets a piece of its own.
  const pieces = Object.fromEntries([...new Set([...plans.keys(), ...route])].map((h3, n) => [h3, 20 + n]));
  const sides = new Map([...streets].map(([h3, list]) => [h3, list.map(({ side }) => side)]));
  const board = layoutBoard(pack, ATLAS, { ...options, pieces, streets: sides });
  return { lattice, route, streets, town, plans, board };
}

describe("a continuous town on the demo board, round 2 (#16)", () => {
  it("joins the walk into one path: each step from Weston Park to the Diamond crosses a street or path on the side its two hexes share", () => {
    const { lattice, route, streets } = demo();
    expect(route).toEqual(WALK);
    const neighbours = new Map(lattice.hexes.map((hex) => [hex.h3, hex.neighbours]));
    for (let i = 0; i + 1 < route.length; i++) {
      const side = (Object.entries(neighbours.get(route[i])!) as [Side, string][]).find(([, h3]) => h3 === route[i + 1])![0];
      expect(streets.get(route[i]), route[i]).toContainEqual(expect.objectContaining({ side }));
      expect(streets.get(route[i + 1]), route[i + 1]).toContainEqual(expect.objectContaining({ side: OPPOSITE[side] }));
    }
  });

  it("never shows the same variant on two neighbouring hexes of the same terrain", () => {
    const { board } = demo();
    const byCell = new Map(board.hexes.map((hex) => [hex.h3, hex]));
    for (const hex of board.hexes) {
      for (const h3 of Object.values(hex.neighbours)) {
        const next = byCell.get(h3)!;
        if (next.terrain === hex.terrain) expect(next.variant, `${hex.h3} and ${h3}`).not.toBe(hex.variant);
      }
    }
  });

  it("steps down on steps wherever a street or path crosses a height edge, on a low stone retaining wall wherever either side is town, and keeps logs and cliffs for the open country", () => {
    const { board, streets } = demo();
    const byCell = new Map(board.hexes.map((hex) => [hex.h3, hex]));
    for (const hex of board.hexes) {
      for (const edge of hex.edges) {
        const next = byCell.get(hex.neighbours[edge.side]!)!;
        const crossed = (streets.get(hex.h3) ?? []).some(({ side }) => side === edge.side);
        const town = hex.terrain === "town" || next.terrain === "town";
        const want = crossed ? "steps" : town ? "wall" : TILES[hex.terrain as keyof typeof TILES].edge;
        expect(edge.style, `${hex.h3} ${edge.side}`).toBe(want);
      }
    }
  });

  it("varies the houses: no two side by side share roof colour, roof shape and height, and the board uses every roof colour and shape", () => {
    const { plans } = demo();
    const houses = [...plans.values()].flatMap((plan) => plan.houses);
    for (const plan of plans.values()) {
      for (const [i, house] of plan.houses.entries()) {
        for (const other of plan.houses.slice(i + 1)) {
          const close = Math.hypot(house.at[0] - other.at[0], house.at[1] - other.at[1]) < 0.075;
          if (close) expect([house.roof, house.shape, house.storeys]).not.toEqual([other.roof, other.shape, other.storeys]);
        }
      }
    }
    expect(new Set(houses.map((house) => house.roof))).toEqual(new Set(ROOFS));
    expect(new Set(houses.map((house) => house.shape))).toEqual(new Set(SHAPES));
    expect(new Set(houses.map((house) => house.width)).size).toBeGreaterThan(houses.length / 2);
  });

  it("builds over its south-facing sides into the town in front, and keeps its other town sides clear for the town behind", () => {
    const { plans, town } = demo();
    const townCells = new Set(town.map((hex) => hex.h3));
    for (const hex of town) {
      const plan = plans.get(hex.h3)!;
      const sides = (Object.entries(hex.neighbours) as [Side, string][]).filter(([, h3]) => townCells.has(h3)).map(([side]) => side);
      for (const house of plan.houses) {
        for (const side of sides.filter((s) => !SPILL.includes(s))) expect(fromSide(house.at, side), `${hex.h3} ${side}`).toBeGreaterThanOrEqual(0.065);
      }
      const spill = sides.filter((s) => SPILL.includes(s));
      if (spill.length && plan.houses.length >= 2) {
        const nearest = Math.min(...plan.houses.flatMap((house) => spill.map((side) => fromSide(house.at, side))));
        expect(nearest, hex.h3).toBeLessThanOrEqual(0.045);
      }
    }
  });

  it("keeps squares rare: one or two on the demo board, each round a different centrepiece", () => {
    const { plans } = demo();
    const squares = [...plans.values()].filter((plan) => plan.plaza);
    expect(squares.length).toBeGreaterThanOrEqual(1);
    expect(squares.length).toBeLessThanOrEqual(2);
    expect(new Set(squares.map((plan) => plan.centre?.kind)).size).toBe(squares.length);
  });
});
