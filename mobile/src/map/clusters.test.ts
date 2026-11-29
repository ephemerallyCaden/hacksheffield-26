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
import { FORMS, houseCounts, streetSides, townPlan, type TownPlan } from "./plan";

const RADIUS = 0.2778;
const SEED = 99;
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
type House = TownPlan["houses"][number];
const distance = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Two houses touch when their walls are within 2 cm, so their roofs overlap. */
const touch = (a: House, b: House) => distance(a.at, b.at) <= (a.width + b.width) / 2 + 0.02;

/** The demo board's town plans, as tools/map/demo.mjs makes them. */
function plans(): { plan: TownPlan; houses: number }[] {
  const cover = CoverPack.parse(coverJson);
  const lattice = layoutBoard(TerrainPack.parse(terrainJson), ATLAS, { name: "demo", tiles: TILES, terrace: 25, landmarks: ["8919420c973ffff"], seed: SEED, cover });
  const route = DemoTrack.parse(walkJson)
    .map(({ lat, lng }) => latLngToCell(lat, lng, 9))
    .filter((cell, i, cells) => cell !== cells[i - 1]);
  const streets = streetSides(lattice.hexes, new Map(cover.map((c) => [c.h3, c.streets])), SEED, route);
  const town = lattice.hexes.filter((hex) => hex.terrain === "town");
  const cells = new Set(town.map((hex) => hex.h3));
  const covers = new Map(cover.map((c) => [c.h3, c]));
  const counts = houseCounts(town.map((hex) => covers.get(hex.h3)!.buildings));
  return town.map((hex, n) => ({
    houses: counts[n],
    plan: townPlan(
      {
        h3: hex.h3,
        kind: TOWN_KINDS[hex.variant],
        church: hex.variant === 3,
        houses: counts[n],
        streets: streets.get(hex.h3) ?? [],
        green: covers.get(hex.h3)!.green,
        town: (Object.entries(hex.neighbours) as [Side, string][]).filter(([, h3]) => cells.has(h3)).map(([side]) => side),
      },
      RADIUS,
      SEED,
    ),
  }));
}

/** The groups of houses that touch, each as its houses. */
function clusters(houses: House[]): House[][] {
  const groups: House[][] = [];
  const seen = new Set<House>();
  for (const start of houses) {
    if (seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    for (let i = 0; i < group.length; i++) {
      for (const other of houses) {
        if (seen.has(other) || !touch(group[i], other)) continue;
        seen.add(other);
        group.push(other);
      }
    }
    groups.push(group);
  }
  return groups;
}

describe("a packed storybook village on the demo board, round 3 (#16)", () => {
  it("groups each hex's houses into clusters and terraces of 2–5 that touch, with gaps between the clusters; a hex of one house has a cottage", () => {
    for (const { plan, houses } of plans()) {
      expect(plan.houses).toHaveLength(houses);
      if (houses === 1) {
        expect(plan.houses[0].form).toBe("cottage");
        continue;
      }
      for (const group of clusters(plan.houses)) {
        expect(group.length, group.map((house) => house.at.join(",")).join(" ")).toBeGreaterThanOrEqual(2);
        expect(group.length).toBeLessThanOrEqual(5);
      }
    }
  });

  it("builds at least three forms of house, a narrow tall house, a house and a wide cottage under a long roof, each true to its form", () => {
    const houses = plans().flatMap(({ plan }) => plan.houses);
    expect(new Set(houses.map((house) => house.form))).toEqual(new Set(["tall", "house", "cottage"]));
    for (const house of houses) {
      const form = FORMS[house.form];
      expect(house.width).toBeGreaterThanOrEqual(form.width[0]);
      expect(house.width).toBeLessThanOrEqual(form.width[1]);
      expect(form.storeys).toContain(house.storeys);
      expect(form.shapes).toContain(house.shape);
    }
  });

  it("roofs each cluster in one colour, brown and terracotta on most clusters, slate and moss as accents on about one in four", () => {
    const groups = plans().flatMap(({ plan }) => clusters(plan.houses));
    for (const group of groups) expect(new Set(group.map((house) => house.roof)).size, group.map((house) => house.at.join(",")).join(" ")).toBe(1);
    const accents = groups.filter(([house]) => house.roof === "slate" || house.roof === "moss").length / groups.length;
    expect(accents).toBeGreaterThanOrEqual(0.1);
    expect(accents).toBeLessThanOrEqual(0.4);
  });

  it("lays lawns and garden grass between the clusters, clear of the streets and the houses", () => {
    for (const { plan, houses } of plans()) {
      if (houses <= 6) expect(plan.lawns.length).toBeGreaterThan(0);
      for (const lawn of plan.lawns) {
        for (const house of plan.houses) expect(distance(lawn.at, house.at)).toBeGreaterThanOrEqual(house.width / 2 + Math.min(lawn.x, lawn.z));
        for (const { points, width } of plan.paths) {
          for (const point of points.slice(1)) expect(distance(lawn.at, point)).toBeGreaterThanOrEqual(width / 2);
        }
      }
    }
  });
});
