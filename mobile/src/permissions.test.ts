import { describe, expect, it } from "vitest";
import { describePermissions } from "./permissions";

describe("a mobile/src logic test runs under the root suite (#36)", () => {
  it("reports location access granted when only coarse location is granted", () => {
    expect(describePermissions({ camera: "granted", fineLocation: "denied", coarseLocation: "granted" })).toBe(
      "Camera access granted. Location access granted.",
    );
  });

  it("reports camera and location access unavailable when they are refused", () => {
    expect(describePermissions({ camera: "never_ask_again", fineLocation: "denied", coarseLocation: "denied" })).toBe(
      "Camera access unavailable. Location access unavailable.",
    );
  });
});
