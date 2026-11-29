/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { ViroDetectedObject, ViroDetectionEvent } from "@reactvision/react-viro";
import { describe, expect, it } from "vitest";
import { DetectionRecording } from "../../../contracts/detection";
import { Marker } from "../../../contracts/marker";
import {
  createMarkerTracker,
  hitTestPoint,
  labelForTap,
  MARKER_CANDIDATES,
  MARKER_EXPIRY_EVENTS,
  selectMarker,
  speciesIdForClass,
} from "./markers";

const DETECT_DIR = path.join(import.meta.dirname, "..", "..", "..", "fixtures", "detect");
const recordings = readdirSync(DETECT_DIR)
  .filter((name) => name.endsWith(".json"))
  .map((name) => ({ name, recording: DetectionRecording.parse(JSON.parse(readFileSync(path.join(DETECT_DIR, name), "utf8"))) }));

// The demo objects the detector gives a "!", by detector class name, and the catalogue species they hold (#228: no rubber duck).
const DEMO_SPECIES: Record<string, string> = {
  "traffic cone": "traffic-cone",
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

/** A traffic cone 80 dp wide on the 400 dp test screen, its box centred at `centre` (normalised x). */
const coneAt = (centre: number, confidence: number) =>
  detection("traffic cone", { x: (centre - 0.1) * 400, y: 500, width: 80, height: 120 }, confidence);

describe("deciding when a detected object gets a '!' (#44)", () => {
  it("gives a label a marker only once it appears in 3 of the last 5 detections, one each for the cone and the plant", () => {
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
      expect(all.map((m) => (m as { label: string }).label).sort(), name).toEqual(["potted-plant", "traffic-cone"]);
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

describe("only a confident detection near the middle of the view gets a '!' (#228)", () => {
  it("a detection below its class's floor never counts toward 3-of-5", () => {
    const floor = MARKER_CANDIDATES.floors["traffic-cone"];
    const sure = { detections: [coneAt(0.5, floor)] };
    const faint = { detections: [coneAt(0.5, floor - 0.01)] };
    const tracker = createMarkerTracker();
    const created = [faint, faint, faint, faint, faint, sure, faint, sure, sure].map((e) => tracker.push(e).length);
    // Only the 6th, 8th and 9th events count, so the third count in the last 5 comes at the 9th.
    expect(created).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 1]);
  });

  it("a box whose centre is outside the band never creates a '!'", () => {
    const [min, max] = MARKER_CANDIDATES.band;
    const tracker = createMarkerTracker();
    const edges = [min - 0.01, max + 0.01, min - 0.01, max + 0.01, min - 0.01].map((centre) => ({ detections: [coneAt(centre, 0.9)] }));
    expect(edges.flatMap((e) => tracker.push(e))).toEqual([]);
    const middle = { detections: [coneAt(0.5, 0.9)] };
    const created = [middle, middle, middle].flatMap((e) => tracker.push(e));
    expect(created.map((m) => [m.label, m.box.x])).toEqual([["traffic-cone", 160]]);
  });
});

/** A detection of `className` 80 dp wide on the 400 dp test screen, centred in the view. */
const centred = (className: string, confidence: number) => detection(className, { x: 160, y: 300, width: 80, height: 120 }, confidence);

describe("the v2 detector's classes: the cone's two prompts, the plant, the Cathedral and the river (#310, #327)", () => {
  it("church and heritage building place a '!' for the church family (Gargle), and river for the grindylow species", () => {
    expect(speciesIdForClass("church")).toBe("church-chapel");
    expect(speciesIdForClass("heritage building")).toBe("church-chapel");
    expect(speciesIdForClass("river")).toBe("grindylow");
    expect(speciesIdForClass("traffic cone")).toBe("traffic-cone");
    expect(speciesIdForClass("potted plant")).toBe("potted-plant");

    const tracker = createMarkerTracker();
    // Heritage building outscores church on every Cathedral photo, so it's the one that counts here.
    const cathedral = { detections: [centred("heritage building", 0.84), centred("church", 0.4)] };
    const river = { detections: [centred("river", 0.5)] };
    const created = [cathedral, river, cathedral, river, cathedral, river].flatMap((e) => tracker.push(e));
    expect(created.map((m) => [m.label, m.confidence])).toEqual([
      ["church-chapel", 0.84],
      ["grindylow", 0.5],
    ]);
  });

  it("each species counts only at or above its floor (traffic-cone 0.25, potted-plant 0.35, church-chapel 0.25, grindylow 0.3), and the band stays [0.2, 0.8]", () => {
    expect(MARKER_CANDIDATES.band).toEqual([0.2, 0.8]);
    const floors: [className: string, id: string, floor: number][] = [
      ["traffic cone", "traffic-cone", 0.25],
      ["potted plant", "potted-plant", 0.35],
      ["church", "church-chapel", 0.25],
      ["heritage building", "church-chapel", 0.25],
      ["river", "grindylow", 0.3],
    ];
    for (const [className, id, floor] of floors) {
      const tracker = createMarkerTracker();
      const at = (confidence: number) => ({ detections: [centred(className, confidence)] });
      const faint = [at(floor - 0.01), at(floor - 0.01), at(floor - 0.01)].flatMap((e) => tracker.push(e));
      expect(faint, `${className} just below ${floor}`).toEqual([]);
      const sure = [at(floor), at(floor), at(floor)].flatMap((e) => tracker.push(e));
      expect(sure.map((m) => m.label), `${className} at ${floor}`).toEqual([id]);
    }
  });

  it("two same-named classes (the cone's visual prompt and its text prompt) both count toward the cone's 3-of-5", () => {
    // The phone reports each row by its class's name, so both prompts arrive as "traffic cone".
    const plush = detection("traffic cone", { x: 100, y: 400, width: 80, height: 120 }, 0.3);
    const road = detection("traffic cone", { x: 200, y: 380, width: 90, height: 150 }, 0.6);
    const tracker = createMarkerTracker();
    const created = [{ detections: [plush] }, { detections: [road] }, { detections: [plush, road] }].map((e) => tracker.push(e));
    expect(created.map((ms) => ms.map((m) => [m.label, m.confidence]))).toEqual([[], [], [["traffic-cone", 0.6]]]);
  });
});

describe("a '!' whose object is gone is removed (#310)", () => {
  const cone = { detections: [coneAt(0.5, 0.8)] };
  const faint = { detections: [coneAt(0.5, 0.1)] };
  const nothing = { detections: [] };

  it("a '!' whose species isn't a filtered detection for MARKER_EXPIRY_EVENTS (10, 2 s at 5 fps) events in a row expires", () => {
    expect(MARKER_EXPIRY_EVENTS).toBe(10);
    const tracker = createMarkerTracker();
    expect([cone, cone, cone].flatMap((e) => tracker.push(e)).map((m) => m.label)).toEqual(["traffic-cone"]);
    // A faint cone is filtered out, so it's a miss like an empty event; a candidate in between restarts the count.
    for (let i = 1; i < MARKER_EXPIRY_EVENTS; i++) tracker.push(i % 2 ? faint : nothing);
    tracker.push(cone);
    for (let i = 1; i < MARKER_EXPIRY_EVENTS; i++) tracker.push(nothing);
    expect(tracker.has("traffic-cone"), `${MARKER_EXPIRY_EVENTS - 1} misses in a row`).toBe(true);
    tracker.push(faint);
    expect(tracker.has("traffic-cone"), `${MARKER_EXPIRY_EVENTS} misses in a row`).toBe(false);
  });

  it("an expired species gets a new '!' later through the normal 3-of-5 rule", () => {
    const tracker = createMarkerTracker();
    [cone, cone, cone].forEach((e) => tracker.push(e));
    for (let i = 0; i < MARKER_EXPIRY_EVENTS; i++) tracker.push(nothing);
    expect(tracker.has("traffic-cone")).toBe(false);
    const again = [cone, nothing, cone, cone].map((e) => tracker.push(e).map((m) => m.label));
    expect(again).toEqual([[], [], [], ["traffic-cone"]]);
    expect(tracker.has("traffic-cone")).toBe(true);
  });

  it("a '!' whose find is in progress is kept however long its object is unseen, and expires as usual once released", () => {
    const tracker = createMarkerTracker();
    [cone, cone, cone].forEach((e) => tracker.push(e));
    tracker.hold("traffic-cone");
    expect([cone, cone, cone].flatMap((e) => tracker.push(e)), "still its one '!'").toEqual([]);
    for (let i = 0; i < 3 * MARKER_EXPIRY_EVENTS; i++) tracker.push(nothing);
    expect(tracker.has("traffic-cone"), "held through the find").toBe(true);
    tracker.release("traffic-cone");
    for (let i = 1; i < MARKER_EXPIRY_EVENTS; i++) tracker.push(nothing);
    expect(tracker.has("traffic-cone"), "the misses count from the release").toBe(true);
    tracker.push(nothing);
    expect(tracker.has("traffic-cone")).toBe(false);
  });
});
