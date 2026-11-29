import { describe, expect, it } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import localRepeatCone from "../../../fixtures/find-result/local-repeat-cone.v1.json";
import { FindResult } from "../../../contracts/find-result";
import { revealSteps } from "./steps";

const newCone = FindResult.parse(localCone).local!;
const repeatCone = FindResult.parse(localRepeatCone).local!;

describe("the reveal steps after a pop-out (#69)", () => {
  it("shows +N XP, then the level-up, then +1 role, then the new title, in that order", () => {
    const local = { ...newCone, xpGained: 40, totalXp: 340, level: 7, levelUp: true, role: "Engineer" as const, roleCount: 4, title: "Engineer-Naturalist", titleChanged: true };
    expect(revealSteps(local)).toEqual([
      { kind: "xp", text: "+40 XP", gained: 40, totalXp: 340, level: 7 },
      { kind: "levelUp", text: "Level 7", level: 7 },
      { kind: "role", text: "+1 Engineer", role: "Engineer", roleCount: 4 },
      { kind: "title", text: "Engineer-Naturalist", title: "Engineer-Naturalist" },
    ]);
  });

  it("leaves out the level-up and the title when they did not happen", () => {
    const local = { ...newCone, xpGained: 10, totalXp: 50, level: 2, levelUp: false, role: "Wanderer" as const, roleCount: 1, title: "Wanderer", titleChanged: false };
    expect(revealSteps(local).map((step) => step.kind)).toEqual(["xp", "role"]);
  });

  it("shows nothing for a repeat meeting, which pays no XP and gives no role, and nothing for an old result with no XP fields", () => {
    expect(revealSteps(repeatCone)).toEqual([]);
    expect(revealSteps({ ...newCone, xpGained: undefined, role: undefined, levelUp: undefined, titleChanged: undefined })).toEqual([]);
    expect(revealSteps({ ...newCone, xpGained: 0, role: "Artist", repeat: true })).toEqual([]);
  });
});
