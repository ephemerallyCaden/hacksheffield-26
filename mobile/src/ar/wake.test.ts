import { describe, expect, it } from "vitest";
import { createInteractWake } from "./wake";

describe("waking Interact (#20)", () => {
  it("wakes Interact as soon as a '!' is on screen, and keeps it awake through gaps of up to 1 s", () => {
    const wake = createInteractWake();
    expect(wake.update(false, 0)).toBe(false);

    expect(wake.update(true, 1_000)).toBe(true);
    // A projection or detection gap: the "!" is still there, the phone just lost it for a moment.
    expect(wake.update(false, 1_250)).toBe(true);
    expect(wake.update(false, 2_000)).toBe(true);
    expect(wake.update(false, 2_001)).toBe(false);

    expect(wake.update(true, 2_250)).toBe(true);
  });
});
