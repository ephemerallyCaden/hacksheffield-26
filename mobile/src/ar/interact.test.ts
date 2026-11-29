import type { ViroDetectedObject } from "@reactvision/react-viro";
import { describe, expect, it } from "vitest";
import type { Marker } from "../../../contracts/marker";
import { flatTarget, interactMarker } from "./placement";

/** A 400 × 800 dp screen at pixel ratio 3, so `project()` answers in a 1200 × 2400 px frame. */
const SCREEN = { width: 400, height: 800 };
const RATIO = 3;

const marker = (label: string, box: Marker["box"]): Marker => ({ label, confidence: 0.8, box, anchor: [0, 0, -1], source: "detected" });

/** `arSceneNavigator.project()`'s Android answer for a point at (x, y) dp. */
const at = (x: number, y: number) => ({ screenPosition: [x * RATIO, y * RATIO] });

/** A detection of `label` with its box in dp, and the same box normalised to the camera frame (here the screen). */
function detection(label: string, box: Marker["box"], confidence = 0.8): ViroDetectedObject {
  const { width, height } = SCREEN;
  return {
    label,
    confidence,
    boundingBox: { x: box.x / width, y: box.y / height, width: box.width / width, height: box.height / height },
    screenBoundingBox: box,
  };
}

describe("choosing the marker Interact acts on (#20)", () => {
  it("picks the '!' that projects nearest the screen centre now, not where its object was first detected, and ignores ones off screen", () => {
    // The cone was detected at the centre, but the phone has since moved: its "!" now projects off to the left.
    const cone = marker("traffic-cone", { x: 160, y: 340, width: 80, height: 120 });
    const duck = marker("rubber-duck", { x: 0, y: 0, width: 40, height: 40 });
    const plant = marker("potted-plant", { x: 300, y: 600, width: 60, height: 90 });
    const projected = [
      { marker: cone, projection: at(-120, 400) },
      { marker: duck, projection: at(220, 380) },
      { marker: plant, projection: at(330, 700) },
    ];
    expect(interactMarker(projected, SCREEN, RATIO)).toBe(duck);
  });

  it("returns null when no '!' is in view", () => {
    const cone = marker("traffic-cone", { x: 160, y: 340, width: 80, height: 120 });
    expect(interactMarker([{ marker: cone, projection: at(500, 400) }], SCREEN, RATIO)).toBeNull();
    expect(interactMarker([{ marker: cone, projection: null }], SCREEN, RATIO)).toBeNull();
    expect(interactMarker([], SCREEN, RATIO)).toBeNull();
  });
});

describe("Interact with no surface, popped out flat (#20)", () => {
  it("acts on the '!' candidate detected nearest the screen centre, at its box's bottom-centre, and on nothing (never unknown) when none is detected", () => {
    const cone = detection("traffic cone", { x: 160, y: 340, width: 80, height: 120 }, 0.6);
    const plant = detection("potted plant", { x: 220, y: 600, width: 60, height: 90 }, 0.9);
    const door = detection("door", { x: 170, y: 350, width: 60, height: 100 }, 0.9);
    expect(flatTarget({ detections: [plant, door, cone] }, SCREEN)).toEqual({ label: "traffic-cone", at: { x: 200, y: 460 } });

    expect(flatTarget({ detections: [door] }, SCREEN), "only a class no Local lives in").toBeNull();
    expect(flatTarget({ detections: [] }, SCREEN), "nothing detected").toBeNull();
    expect(flatTarget(null, SCREEN), "no detection event yet").toBeNull();
  });
});
