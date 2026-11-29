import { describe, expect, it } from "vitest";
import progression from "../../../fixtures/progression/default.v1.json";
import { findHud, hudModel } from "./hud";

const { levelThresholds } = progression;

describe("the one-line HUD (#39)", () => {
  it("shows the level, the title, the XP towards the next level and the Waypoints balance, with the bar filled by the share of this level earned", () => {
    const hud = hudModel({ level: 3, title: "Naturalist-Architect", xp: 224, waypoints: 15 }, levelThresholds);
    expect(hud).toEqual({
      level: 3,
      title: "Naturalist-Architect",
      figure: "224 / 300 XP",
      fill: (224 - 150) / (300 - 150),
      waypoints: 15,
      label: "Level 3, Naturalist-Architect, 224 of 300 XP, 15 Waypoints",
    });
  });

  it("shows a phase-1 profile, which has no XP, level, title or Waypoints yet, as a level-1 explorer with an empty bar and 0 Waypoints", () => {
    expect(hudModel({}, levelThresholds)).toEqual({
      level: 1,
      title: "Explorer",
      figure: "0 / 50 XP",
      fill: 0,
      waypoints: 0,
      label: "Level 1, Explorer, 0 of 50 XP, 0 Waypoints",
    });
  });

  it("+N XP fills the bar during a find: the find's whole +N XP shows, and what has landed so far fills in amber after the ink earned before it (#69)", () => {
    // Level 4 runs from 300 to 500 XP. The player had 340; the find pays 40.
    const before = { level: 4, title: "Engineer-Naturalist", xp: 340, waypoints: 15 };
    const halfway = findHud({ ...before, xp: 360 }, 340, 40, levelThresholds);
    expect(halfway).toMatchObject({ level: 4, figure: "360 / 500 XP", fill: (340 - 300) / 200, gained: "+40 XP" });
    expect(halfway.gain).toBeCloseTo(20 / 200);
    expect(findHud({ ...before, xp: 380 }, 340, 40, levelThresholds).gain).toBeCloseTo(40 / 200);
    // Once the level-up beat moves the HUD on to level 5 (from 500), none of it was earned before the find.
    const levelled = findHud({ ...before, level: 5, xp: 540 }, 480, 60, levelThresholds);
    expect(levelled).toMatchObject({ fill: 0, gained: "+60 XP" });
    expect(levelled.gain).toBeCloseTo(40 / 300);
    expect(findHud(before, 340, 0, levelThresholds)).toEqual(hudModel(before, levelThresholds));
  });
});
