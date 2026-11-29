import { describe, expect, it } from "vitest";
import { createSurfaceWatch } from "./surface";

describe("falling back to the flat pop-out (#20)", () => {
  it("falls back after 8 s of NORMAL tracking with no surface, counting only the time tracking is NORMAL", () => {
    const watch = createSurfaceWatch();
    expect(watch.expired(60_000)).toBe(false);

    watch.tracking(true, 0);
    expect(watch.expired(5_000)).toBe(false);
    watch.tracking(false, 5_000);
    expect(watch.expired(20_000)).toBe(false);
    watch.tracking(true, 20_000);
    expect(watch.expired(22_999)).toBe(false);
    expect(watch.expired(23_000)).toBe(true);
  });

  it("never falls back once a hit test has found a surface", () => {
    const watch = createSurfaceWatch();
    watch.tracking(true, 0);
    watch.found();
    expect(watch.expired(60_000)).toBe(false);
  });
});
