import { describe, expect, it } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import localRepeatCone from "../../../fixtures/find-result/local-repeat-cone.v1.json";
import progression from "../../../fixtures/progression/default.v1.json";
import { FindResult } from "../../../contracts/find-result";
import { levelUpMoment } from "./levelup";

const { levelThresholds } = progression;
const newCone = FindResult.parse(localCone).local!;
const repeatCone = FindResult.parse(localRepeatCone).local!;
/** Level 7 runs from 1200 to 1700 XP: this find paid 60 and left the player 40 into it. */
const levelledUp = { ...newCone, xpGained: 60, totalXp: 1240, level: 7, levelUp: true, role: "Engineer" as const, roleCount: 4, title: "Engineer-Naturalist", titleChanged: true };

describe("the level-up moment after a pop-out (#69)", () => {
  it("a levelUp plays the level-up moment: Level N, the find's +N XP filling the new level's bar, the new title with the one it replaces, and +1 <Role>", () => {
    const moment = levelUpMoment(levelledUp, "Naturalist-Engineer", levelThresholds);
    expect(moment).toMatchObject({
      level: 7,
      gained: "+60 XP",
      figure: "40 / 500 to level 8",
      role: "+1 Engineer",
      title: { now: "Engineer-Naturalist", was: "Naturalist-Engineer" },
    });
    expect(moment!.fill).toBeCloseTo(40 / 500);
    expect(moment!.label).toBe("Level up: Level 7. +60 XP, 40 of 500 XP to level 8. New title: Engineer-Naturalist, was Naturalist-Engineer. +1 Engineer");
  });

  it("without a title change shows no new title, and at the top level fills the bar under the total", () => {
    expect(levelUpMoment({ ...levelledUp, title: "Engineer-Naturalist", titleChanged: false }, "Engineer-Naturalist", levelThresholds)).toMatchObject({
      title: undefined,
      role: "+1 Engineer",
    });
    expect(levelUpMoment({ ...levelledUp, xpGained: 150, totalXp: 3050, level: 10 }, undefined, levelThresholds)).toMatchObject({
      level: 10,
      figure: "3050 XP",
      fill: 1,
      title: { now: "Engineer-Naturalist", was: undefined },
    });
  });

  it("plays no level-up moment without a levelUp, for a repeat meeting, or for an old result with no progress fields", () => {
    expect(levelUpMoment({ ...levelledUp, levelUp: false }, undefined, levelThresholds)).toBeNull();
    expect(levelUpMoment(repeatCone, undefined, levelThresholds)).toBeNull();
    expect(levelUpMoment({ ...levelledUp, repeat: true }, undefined, levelThresholds)).toBeNull();
    expect(levelUpMoment(newCone, undefined, levelThresholds)).toBeNull();
  });
});
