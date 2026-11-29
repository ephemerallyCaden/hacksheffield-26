import { describe, expect, it } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import localRepeatCone from "../../../fixtures/find-result/local-repeat-cone.v1.json";
import { FindResult } from "../../../contracts/find-result";
import { dropLandedAt, dropLines } from "./drop";

const newCone = FindResult.parse(localCone).local!;
const repeatCone = FindResult.parse(localRepeatCone).local!;

describe("the loot drop's card (#305)", () => {
  it("on a repeat meeting shows Met ×N from timesMet, with no badge line and no Waypoints line", () => {
    expect(dropLines(repeatCone)).toEqual([{ kind: "met", text: "Met ×2" }]);
    expect(dropLines({ ...repeatCone, timesMet: 5 })).toEqual([{ kind: "met", text: "Met ×5" }]);
  });

  it("on a new Local shows each new badge, then the Waypoints it paid, and no Met line", () => {
    expect(dropLines(newCone)).toEqual([
      { kind: "badge", text: "Kerbkin Badge" },
      { kind: "waypoints", text: "+5 Waypoints" },
    ]);
    expect(dropLines({ ...newCone, timesMet: 1, repeat: false, waypoints: 0 })).toEqual([{ kind: "badge", text: "Kerbkin Badge" }]);
  });

  it("lets the reveal after the pop-out (#69) start only once its badges and Waypoints have landed, each line 150 ms after the last", () => {
    // The first line rises 200 ms after the card opens, for 400 ms; each next line starts 150 ms later.
    expect(dropLandedAt(dropLines(newCone))).toBe(200 + 150 + 400);
    expect(dropLandedAt(dropLines({ ...newCone, loot: [...newCone.loot, { kind: "badge", id: "cone-badge", name: "Cone Badge" }] }))).toBe(200 + 2 * 150 + 400);
    expect(dropLandedAt([])).toBe(0);
  });
});
