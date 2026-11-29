import { describe, expect, it } from "vitest";
import tokens from "../../../design/ui/tokens.json";
import { motionFor, type DurationName } from "./motion";

const names = Object.keys(tokens.motion.duration) as DurationName[];

describe("UI motion (#39)", () => {
  it("respects the system's reduce-motion setting: loops stop and one-shots jump to their end", () => {
    const full = motionFor(false);
    expect(full.loops).toBe(true);
    for (const name of names) expect(full.duration(name)).toBe(tokens.motion.duration[name]);

    const reduced = motionFor(true);
    expect(reduced.loops).toBe(false);
    for (const name of names) expect(reduced.duration(name)).toBe(0);
  });
});
