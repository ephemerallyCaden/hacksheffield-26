import { describe, expect, test } from "vitest";
import cover from "../fixtures/cover/demo.v1.json";
import terrain from "../fixtures/terrain/sample.v1.json";
import { CoverPack, HexCover } from "./cover";
import { FIXTURE_CONTRACTS } from "./registry";

const VALID = { h3: "8919420cbb7ffff", buildings: 0.48, green: 0.23, trees: 0, paved: 0.08, streets: 1703 };

describe("HexCover (#16)", () => {
  test("HexCover is a contract with h3 (res 9), building, green, tree and paved shares (0–1) and street metres, registered with a fixture", () => {
    expect(HexCover.safeParse(VALID).success).toBe(true);
    expect(HexCover.safeParse({ ...VALID, green: 1.2 }).success).toBe(false);
    expect(HexCover.safeParse({ ...VALID, streets: -1 }).success).toBe(false);
    expect(HexCover.safeParse({ ...VALID, h3: "8819420cb9fffff" }).success).toBe(false);
    expect(HexCover.safeParse({ ...VALID, lat: 53.38 }).success).toBe(false);
    expect(FIXTURE_CONTRACTS).toContainEqual({ dir: "cover", schema: CoverPack });
  });

  test("fixtures/cover/demo.v1.json covers every hex of the terrain pack once", () => {
    const pack = CoverPack.parse(cover);
    expect(pack.map(({ h3 }) => h3).sort()).toEqual(terrain.map(({ h3 }) => h3).sort());
  });
});
