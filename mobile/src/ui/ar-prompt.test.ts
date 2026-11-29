import { describe, expect, it } from "vitest";
import { arPrompt } from "./ar-prompt";

describe("AR's prompt and Interact (#39)", () => {
  it("says what to do next, and Interact wakes only while a ! is in view", () => {
    expect(arPrompt({ markers: 0, interactEnabled: false })).toEqual({
      title: "Looking for Locals…",
      detail: "Move the phone slowly around you",
      interact: "No Local in view",
    });
    expect(arPrompt({ markers: 1, interactEnabled: false })).toEqual({
      title: "Point at a !",
      detail: "1 stirs here · centre it in the brackets",
      interact: "No Local in view",
    });
    expect(arPrompt({ markers: 3, interactEnabled: false })).toEqual({
      title: "Point at a !",
      detail: "3 stir here · centre one in the brackets",
      interact: "No Local in view",
    });
    expect(arPrompt({ markers: 3, interactEnabled: true })).toEqual({
      title: "A Local is in view",
      detail: "Press Interact",
      interact: "Interact",
    });
  });
});
