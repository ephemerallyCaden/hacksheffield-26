import { describe, expect, it } from "vitest";
import { followStep, followTarget, RESUME_MS } from "./follow";

const FRAME = 1 / 60;

describe("the camera follows the walk (#386)", () => {
  it("eases after the player with a slight lag and never overshoots", () => {
    let camera = followStep(null, { x: 0, y: 0 }, FRAME, false);
    const target = { x: 100, y: -40 };
    camera = followStep(camera, target, FRAME, false);
    expect(camera.x).toBeGreaterThan(0);
    expect(camera.x).toBeLessThan(100);
    let last = camera.x;
    for (let i = 0; i < 120; i++) {
      camera = followStep(camera, target, FRAME, false);
      expect(camera.x).toBeGreaterThanOrEqual(last);
      expect(camera.x).toBeLessThanOrEqual(100);
      last = camera.x;
    }
    expect(camera.x).toBeCloseTo(100, 0);
    expect(camera.y).toBeCloseTo(-40, 0);
  });

  it("pauses after a drag, and follows the player again after a few seconds idle", () => {
    const player = { x: 10, y: 10 };
    const manual = { at: { x: 500, y: 300 }, since: 1_000 };
    expect(followTarget(player, manual, 1_000 + RESUME_MS - 1)).toEqual(manual.at);
    expect(followTarget(player, manual, 1_000 + RESUME_MS + 1)).toEqual(player);
    expect(followTarget(player, null, 1_000)).toEqual(player);
  });

  it("cuts rather than eases with reduce motion", () => {
    const camera = followStep(followStep(null, { x: 0, y: 0 }, FRAME, false), { x: 100, y: 50 }, FRAME, true);
    expect(camera).toEqual({ x: 100, y: 50, vx: 0, vy: 0 });
  });
});
