import { describe, expect, it } from "vitest";
import progression from "../../../fixtures/progression/default.v1.json";
import { hudModel } from "./hud";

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
});
