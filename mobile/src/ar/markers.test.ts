/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { ViroDetectedObject, ViroDetectionEvent } from "@reactvision/react-viro";
import { describe, expect, it } from "vitest";
import { DetectionRecording } from "../../../contracts/detection";
import { Marker } from "../../../contracts/marker";
import { createMarkerTracker, hitTestPoint, labelForTap, selectMarker, speciesIdForClass } from "./markers";

const DETECT_DIR = path.join(import.meta.dirname, "..", "..", "..", "fixtures", "detect");
const recordings = readdirSync(DETECT_DIR)
  .filter((name) => name.endsWith(".json"))
  .map((name) => ({ name, recording: DetectionRecording.parse(JSON.parse(readFileSync(path.join(DETECT_DIR, name), "utf8"))) }));

// The demo objects' detector class names and the catalogue species they hold.
const DEMO_SPECIES: Record<string, string> = {
  "traffic cone": "traffic-cone",
  "rubber duck": "rubber-duck",
  "potted plant": "potted-plant",
};

/** For each demo species, the first event index at which it has appeared in 3 of the last 5 events. */
function expectedFirstMarkerAt(events: ViroDetectionEvent[]): Map<string, number> {
  const first = new Map<string, number>();
  events.forEach((_, i) => {
    const window = events.slice(Math.max(0, i - 4), i + 1);
    for (const [className, species] of Object.entries(DEMO_SPECIES)) {
      const seen = window.filter((e) => e.detections.some((d) => d.label === className)).length;
      if (seen >= 3 && !first.has(species)) first.set(species, i);
    }
  });
  return first;
}

function detection(label: string, box: { x: number; y: number; width: number; height: number }, confidence = 0.8): ViroDetectedObject {
  return {
    label,
    confidence,
    boundingBox: { x: box.x / 400, y: box.y / 800, width: box.width / 400, height: box.height / 800 },
    screenBoundingBox: box,
  };
}

const marker = (label: string, box: Marker["box"], confidence: number) => ({ label, box, confidence, source: "detected" as const });

describe("deciding when a detected object gets a '!' (#44)", () => {
  it("gives a label a marker only once it appears in 3 of the last 5 detections, one each for the cone, the duck and the plant", () => {
    expect(recordings.length).toBeGreaterThan(0);
    for (const { name, recording } of recordings) {
      const tracker = createMarkerTracker();
      const emittedAt = new Map<string, number>();
      const all: unknown[] = [];
      recording.events.forEach((event, i) => {
        for (const m of tracker.push(event)) {
          all.push(m);
          if (!emittedAt.has(m.label)) emittedAt.set(m.label, i);
        }
      });
      for (const m of all) {
        expect(Marker.omit({ anchor: true }).parse(m).source, name).toBe("detected");
      }
      expect(all.map((m) => (m as { label: string }).label).sort(), name).toEqual(["potted-plant", "rubber-duck", "traffic-cone"]);
      expect(Object.fromEntries(emittedAt), name).toEqual(Object.fromEntries(expectedFirstMarkerAt(recording.events)));
    }
  });

  it("doesn't create a second marker for a label that already has one", () => {
    const tracker = createMarkerTracker();
    const cone = { detections: [detection("traffic cone", { x: 40, y: 500, width: 80, height: 120 })] };
    const nothing = { detections: [] };
    const events: ViroDetectionEvent[] = [cone, cone, cone, cone, cone, nothing, nothing, nothing, nothing, nothing, cone, cone, cone, cone];
    const created = events.flatMap((e) => tracker.push(e));
    expect(created.map((m) => m.label)).toEqual(["traffic-cone"]);
  });

  it("hitTestPoint returns the box's bottom-centre in physical pixels, rounded to integers", () => {
    // Bottom-centre in dp is (124.5, 291); at 2.75 that's (342.375, 800.25).
    expect(hitTestPoint({ x: 101, y: 203, width: 47, height: 88 }, 2.75)).toEqual([342, 800]);
  });

  it("maps a detector class name to a catalogue species id and ignores a class with no species", () => {
    expect(speciesIdForClass("traffic cone")).toBe("traffic-cone");
    expect(speciesIdForClass("person")).toBeNull();
    const tracker = createMarkerTracker();
    const person = { detections: [detection("person", { x: 150, y: 100, width: 100, height: 300 })] };
    const created = [person, person, person, person, person].flatMap((e) => tracker.push(e));
    expect(created).toEqual([]);
  });

  it("selectMarker picks the marker whose box centre is nearest the screen centre", () => {
    const cone = marker("traffic-cone", { x: 40, y: 140, width: 80, height: 120 }, 0.95); // centre (80, 200)
    const duck = marker("rubber-duck", { x: 175, y: 385, width: 60, height: 50 }, 0.6); // centre (205, 410)
    const plant = marker("potted-plant", { x: 285, y: 520, width: 90, height: 160 }, 0.9); // centre (330, 600)
    expect(selectMarker([cone, duck, plant], { width: 400, height: 800 })).toBe(duck);
  });

  it("selectMarker breaks a distance tie by highest confidence", () => {
    const left = marker("traffic-cone", { x: 140, y: 380, width: 40, height: 40 }, 0.7); // centre (160, 400)
    const right = marker("rubber-duck", { x: 220, y: 380, width: 40, height: 40 }, 0.9); // centre (240, 400)
    expect(selectMarker([left, right], { width: 400, height: 800 })).toBe(right);
    expect(selectMarker([right, left], { width: 400, height: 800 })).toBe(right);
  });

  it("labelForTap returns the species id whose most recent box contains the tap, else unknown", () => {
    const recent: ViroDetectionEvent[] = [
      { detections: [detection("rubber duck", { x: 170, y: 380, width: 60, height: 50 }), detection("person", { x: 0, y: 0, width: 400, height: 800 })] },
    ];
    expect(labelForTap({ x: 200, y: 400 }, recent)).toBe("rubber-duck");
    expect(labelForTap({ x: 20, y: 20 }, recent)).toBe("unknown");
  });

  it("labelForTap ignores where an object used to be once a newer box has moved away", () => {
    const recent: ViroDetectionEvent[] = [
      { detections: [detection("traffic cone", { x: 40, y: 500, width: 80, height: 120 })] },
      { detections: [detection("traffic cone", { x: 250, y: 100, width: 80, height: 120 })] },
    ];
    expect(labelForTap({ x: 80, y: 560 }, recent)).toBe("unknown");
    expect(labelForTap({ x: 290, y: 160 }, recent)).toBe("traffic-cone");
  });
});
