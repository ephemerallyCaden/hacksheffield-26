import { describe, expect, it } from "vitest";
import { createCameraFeed, createFacing, yawToward, type Vec3 } from "./facing";

/** A Local standing in AR, and the phone `metres` from it across the floor, `degrees` round from its +z, `above` it. */
const LOCAL: Vec3 = [0.4, -0.6, -1.5];
function phoneAt(degrees: number, metres = 1.2, above = 0.5): Vec3 {
  const r = (degrees * Math.PI) / 180;
  return [LOCAL[0] + Math.sin(r) * metres, LOCAL[1] + above, LOCAL[2] + Math.cos(r) * metres];
}

/** How far apart two yaws are (degrees), the short way round. */
const apart = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

describe("AR creatures face the camera (#496)", () => {
  it("yaws about the vertical axis only, staying upright, to face the camera as the player moves round it: smoothly rather than snapping, with a small dead zone so it doesn't jitter", () => {
    // Upright: only where the phone is across the floor counts, not how high it's held. The Local's +z faces it.
    expect(yawToward(LOCAL, phoneAt(0))).toBeCloseTo(0, 6);
    expect(yawToward(LOCAL, phoneAt(90, 0.8, 1.4))).toBeCloseTo(90, 6);
    expect(yawToward(LOCAL, phoneAt(-90, 2, -0.2))).toBeCloseTo(-90, 6);
    expect(apart(yawToward(LOCAL, phoneAt(180))!, 180)).toBeCloseTo(0, 6);
    expect(yawToward(LOCAL, [LOCAL[0], LOCAL[1] + 1, LOCAL[2]]), "straight above it, no way is towards the phone").toBeNull();

    // It starts facing the phone, where the pop-out's billboard left it.
    const facing = createFacing(LOCAL);
    let now = 0;
    const start = facing.update(phoneAt(10), now)!;
    expect(start).toBeCloseTo(10, 6);

    // The phone wobbles in the hand, a few degrees either way: the Local holds still.
    for (const wobble of [12, 7, 13, 8, 11]) expect(facing.update(phoneAt(wobble), (now += 80)), `at ${wobble}°`).toBe(start);

    // The player steps a quarter of the way round: it turns after them a step at a time, never past them, and faces
    // them again within 1.5 s.
    const yaws: number[] = [];
    for (let t = 0; t < 1_500; t += 80) yaws.push(facing.update(phoneAt(100), (now += 80))!);
    expect(yaws[0], "the first step goes part of the way").toBeGreaterThan(start);
    expect(yaws[0], "the first step goes under a third of the way").toBeLessThan(start + 30);
    yaws.forEach((yaw, i) => {
      expect(yaw, `step ${i}`).toBeGreaterThanOrEqual(i === 0 ? start : yaws[i - 1]);
      expect(yaw, `step ${i}`).toBeLessThanOrEqual(100);
    });
    expect(apart(yaws.at(-1)!, 100)).toBeLessThanOrEqual(1);

    // Round the back it turns the short way: from 170° to -170° through 180°, not back through 0°.
    const behind = createFacing(LOCAL);
    behind.update(phoneAt(170), 0);
    const step = behind.update(phoneAt(-170), 80)!;
    expect(apart(step, 170)).toBeGreaterThan(0);
    expect(apart(step, 170) + apart(step, -170)).toBeCloseTo(20, 6);
  });

  it("passes the camera on to the Locals 10–15 times a second, however often Viro reports it", () => {
    for (const fps of [30, 60, 120]) {
      const feed = createCameraFeed();
      const heard: { at: Vec3; now: number }[] = [];
      const unsubscribe = feed.subscribe((at, now) => heard.push({ at, now }));
      for (let frame = 0; frame < fps * 2; frame++) feed.report(phoneAt(frame), (frame * 1_000) / fps);

      expect(heard.length, `${fps} fps for 2 s`).toBeGreaterThanOrEqual(20);
      expect(heard.length, `${fps} fps for 2 s`).toBeLessThanOrEqual(30);
      expect(heard[0]).toEqual({ at: phoneAt(0), now: 0 });

      const count = heard.length;
      unsubscribe();
      feed.report(phoneAt(0), 5_000);
      expect(heard.length, "nothing after unsubscribing").toBe(count);
    }
  });
});
