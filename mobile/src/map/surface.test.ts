import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// #381: on Android, RN Skia 2.14 backs a non-opaque <Canvas> with a TextureView, and before every draw of one it calls
// SurfaceTexture.updateTexImage() (android/cpp/rnskia-android/RNSkOpenGLCanvasProvider.cpp, renderToCanvas), which
// throws on the demo S24 and logs an `updateTexImage: LegacySurfaceTexture is not attached!` /
// `updateAndRelease() failed` pair. The map redraws about 38 times a second while it shows (the grass sway and the
// idle clip), so its TextureView floods logcat. An opaque canvas is backed by a SurfaceView, which skips that call.
const source = readFileSync(fileURLToPath(new URL("./MapBoard.tsx", import.meta.url)), "utf8");

/** The props of the first `<Canvas …>` opening tag in `code`, braces balanced so `=>` inside a prop doesn't end it. */
function canvasTag(code: string): string {
  const start = code.indexOf("<Canvas");
  if (start === -1) throw new Error("MapBoard.tsx has no <Canvas>");
  let depth = 0;
  for (let i = start; i < code.length; i++) {
    const ch = code[i];
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    else if (ch === ">" && depth === 0) return code.slice(start, i + 1);
  }
  throw new Error("MapBoard.tsx's <Canvas> tag doesn't close");
}

describe("the map's Skia canvas doesn't flood logcat after AR (#381)", () => {
  it("is opaque, so Android backs it with a SurfaceView and not a TextureView that logs on every redraw", () => {
    const tag = canvasTag(source);
    expect(tag, `MapBoard's canvas is ${tag}`).toMatch(/\sopaque(\s|=\{true\}|\/?>)/);
    expect(tag, "the map's canvas forces a TextureView").not.toMatch(/surfaceType:\s*["']TextureView["']/);
  });
});
