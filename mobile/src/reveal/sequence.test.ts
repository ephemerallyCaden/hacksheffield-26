import { describe, expect, it } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import localRepeatCone from "../../../fixtures/find-result/local-repeat-cone.v1.json";
import { FindResult } from "../../../contracts/find-result";
import { revealedBy, revealPlan } from "./sequence";

const newCone = FindResult.parse(localCone).local!;
const repeatCone = FindResult.parse(localRepeatCone).local!;
const levelledUp = { ...newCone, xpGained: 40, totalXp: 340, level: 7, levelUp: true, role: "Engineer" as const, roleCount: 4, title: "Engineer-Naturalist", titleChanged: true };

describe("the reveal's beats after the reward burst (#69)", () => {
  it("shows the level-up, then +1 role, then the new title, one after another, and never the XP the burst already showed", () => {
    const plan = revealPlan(levelledUp);
    const ats = plan.map(({ at }) => at);
    expect(ats[0]).toBe(0);
    expect(new Set(ats).size).toBe(ats.length);
    expect(ats).toEqual([...ats].sort((a, b) => a - b));

    expect(revealedBy(plan, -1).beats).toEqual([]);
    expect(revealedBy(plan, 0).beats.map(({ text }) => text)).toEqual(["Level 7"]);
    expect(revealedBy(plan, ats[1]! - 1).beats.map(({ text }) => text)).toEqual(["Level 7"]);
    expect(revealedBy(plan, ats[1]!).beats.map(({ text }) => text)).toEqual(["Level 7", "+1 Engineer"]);
    expect(revealedBy(plan, ats[2]!).beats.map(({ text }) => text)).toEqual(["Level 7", "+1 Engineer", "Engineer-Naturalist"]);
    expect(plan.map(({ beat }) => beat.kind)).toEqual(["levelUp", "role", "title"]);
  });

  it("ends the HUD on the new level and title once their beats show, and keeps the old ones when neither happened", () => {
    const plan = revealPlan(levelledUp);
    expect(revealedBy(plan, -1)).toMatchObject({ level: undefined, title: undefined });
    expect(revealedBy(plan, plan[0]!.at)).toMatchObject({ level: 7, title: undefined });
    expect(revealedBy(plan, plan[plan.length - 1]!.at)).toMatchObject({ level: 7, title: "Engineer-Naturalist" });

    const quiet = revealPlan({ ...newCone, xpGained: 10, totalXp: 50, level: 2, levelUp: false, role: "Wanderer", roleCount: 1, title: "Wanderer", titleChanged: false });
    expect(quiet.map(({ beat }) => beat.text)).toEqual(["+1 Wanderer"]);
    expect(revealedBy(quiet, quiet[0]!.at)).toEqual({ beats: [quiet[0]!.beat], level: undefined, title: undefined });
  });

  it("plays nothing for a repeat meeting, or for a result with no progress fields", () => {
    expect(revealPlan(repeatCone)).toEqual([]);
    expect(revealPlan(newCone)).toEqual([]);
    expect(revealedBy(revealPlan(repeatCone), 60_000)).toEqual({ beats: [], level: undefined, title: undefined });
  });
});
