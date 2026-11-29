import { describe, expect, it } from "vitest";
import { primaryDisc } from "./primary-disc";

describe("the map's primary disc (#486)", () => {
  it("is AR at rest and during a demo walk, and the amber Open AR when something stirs; never Walk", () => {
    expect(primaryDisc("rest")).toEqual({ icon: "look", label: "AR", awake: false, opens: "ar" });
    expect(primaryDisc("walking")).toEqual({ icon: "look", label: "AR", awake: false, opens: "ar" });
    expect(primaryDisc("stirs")).toEqual({ icon: "look", label: "Open AR", awake: true, opens: "ar" });
  });
});
