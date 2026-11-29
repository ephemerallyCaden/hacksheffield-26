import { describe, expect, it } from "vitest";
import { releaser } from "./release";

/** A stand-in for a Skia picture or image: counts its disposals. */
const object = () => {
  const made = { disposed: 0, dispose: () => void made.disposed++ };
  return made;
};

describe("releasing the map's Skia objects as they're replaced (#467)", () => {
  it("disposes each object once a new one replaces it, exactly once, and never one still held", () => {
    const held = releaser();
    const [first, second, kept] = [object(), object(), object()];
    held.hold([first, kept]);
    held.hold([second, kept]);
    held.hold([second, kept]);
    expect(first.disposed).toBe(1);
    expect(second.disposed).toBe(0);
    expect(kept.disposed).toBe(0);
    held.hold([null, kept]);
    expect(second.disposed).toBe(1);
    expect(first.disposed).toBe(1);
  });

  it("disposes the last objects it holds when the component unmounts, each once", () => {
    const held = releaser();
    const [replaced, last, alsoLast] = [object(), object(), object()];
    held.hold([replaced, undefined]);
    held.hold([last, alsoLast]);
    held.release();
    expect([replaced.disposed, last.disposed, alsoLast.disposed]).toEqual([1, 1, 1]);
  });
});
