import { describe, expect, it } from "vitest";
import { createSignalWatch } from "./signal";

const layers = { hints: new Set(["hint-a", "hint-b"]), deadZones: new Set(["dead"]) };

describe("the no-signal warning (#64)", () => {
  it("warns on entering a hint or dead-zone hex, and not again while the player stays in that area", () => {
    const watch = createSignalWatch();
    expect(watch.enter("street", layers)).toBeNull();
    expect(watch.enter("hint-a", layers)).toBe("hint");
    expect(watch.enter("hint-a", layers)).toBeNull();
    expect(watch.enter("hint-b", layers)).toBeNull();
    expect(watch.enter("dead", layers)).toBe("deadZone");
    expect(watch.enter("street", layers)).toBeNull();
    expect(watch.enter("hint-b", layers)).toBe("hint");
  });
});
