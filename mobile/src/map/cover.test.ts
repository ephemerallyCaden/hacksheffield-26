import { describe, expect, it } from "vitest";
import { CoverPack } from "../../../contracts/cover";
import { TerrainPack } from "../../../contracts/terrain";
import coverJson from "../../../fixtures/cover/demo.v1.json";
import terrainJson from "../../../fixtures/terrain/sample.v1.json";
import type { Atlas } from "./board";
import { layoutBoard, tileKind } from "./layout";

const ATLAS: Pick<Atlas, "frame" | "anchor" | "board"> = { frame: [146, 121], anchor: [73, 67], board: { column: 96, row: 63.582, rise: 15.099 } };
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
const cover = (buildings: number, green: number, trees: number, paved: number, streets: number) => ({ h3: "8919420cbb7ffff", buildings, green, trees, paved, streets });

describe("the board's tiles from each hex's OSM ground cover (#16)", () => {
  it("turns green town hexes into grass, or woodland under trees, and leaves other terrain alone", () => {
    expect(tileKind("town", cover(0.23, 0.58, 0.05, 0.03, 1079))).toEqual({ terrain: "grass" });
    expect(tileKind("town", cover(0.14, 0.38, 0.22, 0.03, 1502))).toEqual({ terrain: "woodland" });
    expect(tileKind("woodland", cover(0.21, 0.05, 0, 0, 1423))).toEqual({ terrain: "woodland" });
    expect(tileKind("grass", cover(0.45, 0.02, 0, 0.1, 2800))).toEqual({ terrain: "grass" });
  });

  it("picks a town hex's kind: a dense village for the densest, a square where it's paved, a high street on busy streets, cottages where it's sparse or leafy, else a mixed lane", () => {
    expect(tileKind("town", cover(0.53, 0.04, 0, 0.15, 2164))).toEqual({ terrain: "town", kind: "dense" });
    expect(tileKind("town", cover(0.41, 0.06, 0, 0.13, 2101))).toEqual({ terrain: "town", kind: "square" });
    expect(tileKind("town", cover(0.32, 0.04, 0, 0.08, 3237))).toEqual({ terrain: "town", kind: "street" });
    expect(tileKind("town", cover(0.21, 0.34, 0.09, 0.06, 892))).toEqual({ terrain: "town", kind: "sparse" });
    expect(tileKind("town", cover(0.3, 0.22, 0.04, 0.05, 2612))).toEqual({ terrain: "town", kind: "sparse" });
    expect(tileKind("town", cover(0.39, 0.04, 0, 0.07, 1521))).toEqual({ terrain: "town", kind: "mid" });
    expect(tileKind("town", undefined)).toEqual({ terrain: "town" });
  });

  it("lays the demo area out by its cover: Weston Park's grass, the walk's woods, leafy then dense town, the Cathedral's church, and mixed town between", () => {
    const board = layoutBoard(TerrainPack.parse(terrainJson), ATLAS, {
      name: "demo",
      tiles: TILES,
      terrace: 25,
      landmarks: ["8919420c973ffff"],
      seed: 99,
      cover: CoverPack.parse(coverJson),
    });
    const at = (h3: string) => board.hexes.find((hex) => hex.h3 === h3)!;
    const kind = (h3: string) => (at(h3).terrain === "town" ? TOWN_KINDS[at(h3).variant] : at(h3).terrain);
    expect(["8919420cbabffff", "8919420cbbbffff", "8919420cba3ffff", "8919420cbb7ffff"].map(kind)).toEqual(["grass", "woodland", "sparse", "dense"]);
    expect(kind("8919420c973ffff")).toBe("church");
    const kinds = new Set(board.hexes.filter((hex) => hex.terrain === "town").map((hex) => TOWN_KINDS[hex.variant]));
    expect([...kinds].sort()).toEqual(["church", "dense", "mid", "sparse", "square", "street"]);
  });

  it("reads a path hex by its cover as it reads a town hex: grass where it's leafy, else town (#399)", () => {
    expect(tileKind("path", cover(0.09, 0.5, 0.1, 0.003, 1518))).toEqual({ terrain: "grass" });
    expect(tileKind("path", cover(0.09, 0.39, 0.13, 0.003, 1518))).toEqual({ terrain: "town", kind: "sparse" });
    expect(tileKind("path", cover(0.09, 0.13, 0, 0.03, 978))).toEqual({ terrain: "town", kind: "sparse" });
    expect(tileKind("path", undefined)).toEqual({ terrain: "path" });
  });
});
