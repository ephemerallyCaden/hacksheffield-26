import { describe, expect, it } from "vitest";
import { screenshotUri, snapshotSize } from "./snapshot";

describe("the Interact snapshot (#20)", () => {
  it("resizes the grabbed AR view's longest side to 1024 px, keeping its aspect ratio", () => {
    expect(snapshotSize({ width: 1080, height: 2340 })).toEqual({ width: 473, height: 1024 });
    expect(snapshotSize({ width: 2340, height: 1080 })).toEqual({ width: 1024, height: 473 });
    expect(snapshotSize({ width: 800, height: 600 })).toEqual({ width: 800, height: 600 });
  });

  it("reads the JPEG's file URI from takeScreenshot's result, and null when the grab failed", () => {
    // The shape Viro's Android bridge resolves with (MediaCapture.encodeScreenshot): an absolute path, no scheme.
    const path = "/storage/emulated/0/Android/data/com.locals.mobile/files/Pictures/find-1.jpg";
    expect(screenshotUri({ success: true, url: path, errorCode: 0 })).toBe(`file://${path}`);
    expect(screenshotUri({ success: true, url: `file://${path}`, errorCode: 0 })).toBe(`file://${path}`);
    expect(screenshotUri({ success: false, errorCode: 6 })).toBeNull();
    expect(screenshotUri(undefined)).toBeNull();
  });
});
