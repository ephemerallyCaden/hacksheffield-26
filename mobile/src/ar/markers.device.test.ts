/// <reference types="node" />
import { readFileSync } from "node:fs";
import path from "node:path";
import type { ViroDetectionEvent } from "@reactvision/react-viro";
import { describe, expect, it } from "vitest";
import { DetectionRecording } from "../../../contracts/detection";
import { createMarkerTracker, type DetectedMarker } from "./markers";

// #228 run 2 on the demo phone: only the plush traffic cone was in the room, with orange office chairs around it.
const RUN2 = DetectionRecording.parse(
  JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "..", "..", "fixtures", "detect", "device", "run2-cone-only.v1.json"), "utf8")),
);

function markersFor(events: ViroDetectionEvent[]): DetectedMarker[] {
  const tracker = createMarkerTracker();
  return events.flatMap((event) => tracker.push(event));
}

describe("the '!' markers on a real device recording (#228)", () => {
  it("gives the cone-only room exactly one '!', the traffic cone's, and no phantom rubber duck", () => {
    expect(markersFor(RUN2.events).map((m) => m.label)).toEqual(["traffic-cone"]);
  });

  it("takes the cone's '!' from a box in the middle of the view, not from the orange chair at the frame's edge", () => {
    // From event 4 on, the chair at the left edge is the recording's highest-scoring "traffic cone" for 20 events.
    const cone = markersFor(RUN2.events.slice(3)).find((m) => m.label === "traffic-cone");
    expect(cone).toBeDefined();
    const centreX = cone!.box.x + cone!.box.width / 2;
    expect(centreX).toBeGreaterThan(RUN2.screen.width * 0.15);
    expect(centreX).toBeLessThan(RUN2.screen.width * 0.85);
  });
});
