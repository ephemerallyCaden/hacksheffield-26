import { describe, expect, it } from "vitest";
import tokens from "../../../design/ui/tokens.json";
import { chromeInsets } from "./safe-area";

describe("the chrome clears the system bars (#39)", () => {
  it("lifts the sheets, the Interact pill and the bar labels clear of a 3-button navigation bar", () => {
    expect(chromeInsets({ top: 36, bottom: 48 })).toEqual({ top: 36, bottom: 48 });
  });

  it("keeps the design's status bar and gesture area when the system reports less", () => {
    expect(chromeInsets({ top: 0, bottom: 16 })).toEqual({ top: tokens.layout.statusBar, bottom: tokens.layout.gestureBar });
  });
});
