import { describe, expect, it } from "vitest";
import { burstPlan, landedBy, splitReward } from "./burst";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe("the reward burst (#409)", () => {
  it("splits the value across the orbs and coins so it sums exactly, scaling with the amount and capped", () => {
    for (const total of [1, 7, 40, 137, 1000]) {
      const shares = splitReward(total, 10, 12);
      expect(sum(shares)).toBe(total);
      expect(shares.length).toBeLessThanOrEqual(12);
      expect(shares.every((share) => share > 0)).toBe(true);
    }
    expect(splitReward(40, 10, 12)).toHaveLength(4);
    expect(splitReward(0, 10, 12)).toEqual([]);
  });

  it("lands them one after another, orbs into the XP bar before coins into Waypoints, each after a scatter", () => {
    const plan = burstPlan({ xp: 85, waypoints: 6 }, false);
    const lands = plan.flights.map(({ land }) => land);
    expect(lands).toEqual([...lands].sort((a, b) => a - b));
    expect(new Set(lands).size).toBe(lands.length);
    const kinds = plan.flights.map(({ kind }) => kind);
    expect(kinds.lastIndexOf("xp")).toBeLessThan(kinds.indexOf("waypoints"));
    for (const flight of plan.flights) expect(flight.launch).toBeLessThan(flight.magnet);
    expect(plan.flights.filter(({ kind }) => kind === "xp").map(({ rate }) => rate)).toEqual(
      [...plan.flights.filter(({ kind }) => kind === "xp").map(({ rate }) => rate)].sort((a, b) => a - b),
    );
    expect(plan.sounds).toBe(plan.flights.length);

    expect(landedBy(plan, 0)).toEqual({ xp: 0, waypoints: 0 });
    expect(landedBy(plan, plan.flights[0]!.land)).toEqual({ xp: plan.flights[0]!.value, waypoints: 0 });
    expect(landedBy(plan, plan.totalMs)).toEqual({ xp: 85, waypoints: 6 });
  });

  it("with reduce motion, nothing flies: the HUD counts up to the exact totals with one sound", () => {
    const plan = burstPlan({ xp: 85, waypoints: 6 }, true);
    expect(plan.flights).toEqual([]);
    expect(plan.sounds).toBe(1);
    const half = landedBy(plan, plan.totalMs / 2);
    expect(half.xp).toBeGreaterThan(0);
    expect(half.xp).toBeLessThan(85);
    expect(landedBy(plan, plan.totalMs)).toEqual({ xp: 85, waypoints: 6 });
  });
});
