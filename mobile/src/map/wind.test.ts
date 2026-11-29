import { describe, expect, it } from "vitest";
import { gust, MAX_SWAY, windAngle } from "./grass";

const tree = (x: number, phase: number) => ({ x, base: 100, phase });
const times = Array.from({ length: 160 }, (_, k) => k * 0.25);

describe("trees in the wind (#403)", () => {
  it("sways each tree gently, never past MAX_SWAY, on its own seeded phase", () => {
    const a = times.map((t) => windAngle(tree(50, 0.3), t, false));
    const b = times.map((t) => windAngle(tree(50, 2.1), t, false));
    for (const angle of [...a, ...b]) expect(Math.abs(angle)).toBeLessThanOrEqual(MAX_SWAY);
    expect(Math.max(...a) - Math.min(...a)).toBeGreaterThan(MAX_SWAY * 0.5);
    expect(a.some((angle, k) => Math.abs(angle - b[k]) > MAX_SWAY * 0.2)).toBe(true);
  });

  it("rolls its gusts across the board from west to east", () => {
    const peak = (x: number) => times.filter((t) => t < 12).reduce((best, t) => (gust(x, t) > gust(x, best) ? t : best), 0);
    expect(peak(300)).toBeGreaterThan(peak(0));
    for (const t of times) expect(gust(100, t)).toBeGreaterThanOrEqual(0);
  });

  it("holds every tree still under reduce motion", () => {
    for (const t of times) expect(windAngle(tree(50, 1.2), t, true)).toBe(0);
  });
});
