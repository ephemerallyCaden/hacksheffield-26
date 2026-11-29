import type { ViroDetectedObject, ViroDetectionEvent } from "@reactvision/react-viro";
import { describe, expect, it } from "vitest";
import { Marker } from "../../../contracts/marker";
import { createMarkerTracker, MARKER_CANDIDATES } from "./markers";
import { addMarker, anchorFromHitTest, createPlacementQueue, isTap, LOCAL_SIZE, markerAtTap, markerPosition, popoutSpot, tappedMarker } from "./placement";

function detection(label: string, box: { x: number; y: number; width: number; height: number }, confidence = 0.8): ViroDetectedObject {
  return {
    label,
    confidence,
    boundingBox: { x: box.x / 400, y: box.y / 800, width: box.width / 400, height: box.height / 800 },
    screenBoundingBox: box,
  };
}

/** A `performARHitTestWithPoint` result as Viro's Android bridge builds it (`ARUtils.mapFromARHitTestResult`). */
function hit(type: string, position: [number, number, number]) {
  return { type, transform: { position, rotation: [0, 0, 0], scale: [1, 1, 1] }, hasDepthData: false, _hitResultId: `${type}-1` };
}

const marker = (label: string, anchor: [number, number, number], source: "detected" | "tapped" = "detected"): Marker => ({
  label,
  confidence: 0.8,
  box: { x: 100, y: 400, width: 80, height: 120 },
  anchor,
  source,
});

describe("placing '!' markers in AR (#19)", () => {
  it("anchors a marker at the nearest hit-test result, and its '!' floats 0.15 m above that anchor", () => {
    const anchor = anchorFromHitTest([hit("DepthPoint", [0.12, -0.42, -1.3]), hit("ExistingPlaneUsingExtent", [0.2, -0.45, -1.6])]);
    expect(anchor).toEqual([0.12, -0.42, -1.3]);
    const [x, y, z] = markerPosition([0.12, -0.42, -1.3]);
    expect(x).toBe(0.12);
    expect(y).toBeCloseTo(-0.27, 10);
    expect(z).toBe(-1.3);
    expect(anchorFromHitTest([])).toBeNull();
    expect(anchorFromHitTest(undefined)).toBeNull();
  });

  it("hit-tests a label once it passes the debounce, and retries a missed hit test on the label's next detection", () => {
    const tracker = createMarkerTracker();
    const queue = createPlacementQueue();
    const cone = (x: number): ViroDetectionEvent => ({ detections: [detection("traffic cone", { x, y: 500, width: 80, height: 120 })] });
    const toHitTest = (event: ViroDetectionEvent) => queue.next(event, tracker.push(event)).map((m) => [m.label, m.box.x]);

    expect(toHitTest(cone(40))).toEqual([]);
    expect(toHitTest(cone(40))).toEqual([]);
    expect(toHitTest(cone(40))).toEqual([["traffic-cone", 40]]);
    expect(toHitTest(cone(42)), "a hit test is already in flight").toEqual([]);
    queue.settle("traffic-cone", false);
    expect(toHitTest({ detections: [] }), "out of view: waits for the next detection").toEqual([]);
    expect(toHitTest(cone(44)), "retried with the newest box").toEqual([["traffic-cone", 44]]);
    queue.settle("traffic-cone", true);
    expect(toHitTest(cone(46)), "placed: never hit-tested again").toEqual([]);
  });

  it("after a no-surface miss, the queue's retry hit-tests only a filtered box", () => {
    const tracker = createMarkerTracker();
    const queue = createPlacementQueue();
    const toHitTest = (...detections: ViroDetectedObject[]) => {
      const event: ViroDetectionEvent = { detections };
      return queue.next(event, tracker.push(event)).map((m) => [m.label, m.box.x]);
    };
    const cone = detection("traffic cone", { x: 160, y: 500, width: 80, height: 120 }, 0.6);
    // An orange office chair at the view's left edge, scored as a traffic cone (#228 run 2).
    const chair = detection("traffic cone", { x: 0, y: 450, width: 40, height: 200 }, 0.83);
    const faintCone = detection("traffic cone", { x: 120, y: 500, width: 80, height: 120 }, MARKER_CANDIDATES.floors["traffic-cone"] - 0.01);
    const movedCone = detection("traffic cone", { x: 180, y: 500, width: 80, height: 120 }, 0.4);

    expect(toHitTest(cone)).toEqual([]);
    expect(toHitTest(cone)).toEqual([]);
    expect(toHitTest(cone)).toEqual([["traffic-cone", 160]]);
    queue.settle("traffic-cone", false);
    expect(toHitTest(chair), "never retried on the chair").toEqual([]);
    expect(toHitTest(faintCone), "never retried on a detection under the floor").toEqual([]);
    expect(toHitTest(chair, movedCone), "retried on the cone, not the more confident chair").toEqual([["traffic-cone", 180]]);
  });

  it("drops a tapped marker labelled by labelForTap, with that object's latest box, or unknown at the tap", () => {
    const recent: ViroDetectionEvent[] = [{ detections: [detection("rubber duck", { x: 170, y: 380, width: 60, height: 50 }, 0.7)] }];

    const duck = tappedMarker({ x: 200, y: 400 }, recent, [0, -0.4, -1]);
    expect(Marker.parse(duck)).toEqual({
      label: "rubber-duck",
      confidence: 0.7,
      box: { x: 170, y: 380, width: 60, height: 50 },
      anchor: [0, -0.4, -1],
      source: "tapped",
    });

    const unknown = tappedMarker({ x: 20, y: 20 }, recent, [0.3, -0.4, -1]);
    expect(Marker.parse(unknown)).toEqual({
      label: "unknown",
      confidence: 0,
      box: { x: 20, y: 20, width: 0, height: 0 },
      anchor: [0.3, -0.4, -1],
      source: "tapped",
    });
  });

  it("adds a marker only where its object doesn't have one yet", () => {
    const cone = marker("traffic-cone", [0, -0.4, -1]);
    const markers = addMarker([], cone);
    expect(markers).toEqual([cone]);

    expect(addMarker(markers, marker("traffic-cone", [0.5, -0.4, -1], "tapped")), "the cone already has a '!'").toBe(markers);
    expect(addMarker(markers, marker("unknown", [0.05, -0.4, -1], "tapped")), "a repeat tap on the same spot").toBe(markers);
    expect(addMarker(markers, marker("unknown", [0.4, -0.4, -1], "tapped"))).toHaveLength(2);
    expect(addMarker(markers, marker("rubber-duck", [0.05, -0.4, -1])), "a different species right next to it").toHaveLength(2);
  });

  it("treats a tap on a '!' as a tap on that marker, not a new one", () => {
    const cone = marker("traffic-cone", [0, -0.4, -1]);
    const duck = marker("rubber-duck", [0.3, -0.4, -1]);
    const projected = [
      { marker: cone, projection: { screenPosition: [520, 880] } },
      { marker: duck, projection: { screenPosition: [505, 905] } },
      { marker: marker("potted-plant", [0.6, -0.4, -1]), projection: null },
    ];
    expect(markerAtTap({ x: 500, y: 900 }, projected, 100)).toBe(duck);
    expect(markerAtTap({ x: 100, y: 100 }, projected, 100)).toBeNull();
  });

  it("counts a short, still touch as a tap, but not a drag or a long press", () => {
    const start = { x: 100, y: 100, time: 0 };
    expect(isTap(start, { x: 104, y: 103, time: 150 })).toBe(true);
    expect(isTap(start, { x: 160, y: 100, time: 150 })).toBe(false);
    expect(isTap(start, { x: 100, y: 100, time: 1200 })).toBe(false);
  });
});

describe("where a Local stands when it pops out (#20)", () => {
  const camera: [number, number, number] = [0, 0, 0];
  /** In AR a Local shows at half its native size (the art owner, 2026-11-29): 25 cm tall and 17.5 cm across. */
  const size = { height: 0.25, footprint: 0.175 };
  /** At that size the pop-out's 0.1 m settle step towards the camera is 5 cm. */
  const restStep = 0.05;
  /** A lower bound on how far the resting Local's front is from the camera. */
  const front = (spot: [number, number, number]) => Math.hypot(...spot.map((v, i) => v - camera[i])) - restStep - size.footprint / 2;
  const across = (a: [number, number, number], b: [number, number, number]) => Math.hypot(a[0] - b[0], a[2] - b[2]);

  it("stands a 25 cm Local away from the camera along the floor, its front about 0.35-0.4 m from the lens", () => {
    expect(LOCAL_SIZE.height).toBeCloseTo(size.height, 10);
    expect(LOCAL_SIZE.footprint).toBeCloseTo(size.footprint, 10);

    const spot = popoutSpot([0, -0.1, -0.3], camera, [], size);
    expect(spot[1], "on the anchor's floor height").toBe(-0.1);
    expect(spot[0], "straight on, away from the camera").toBeCloseTo(0, 10);
    expect(spot[2]).toBeLessThan(-0.3);
    expect(front(spot)).toBeGreaterThanOrEqual(0.35);
    expect(front(spot), "no further than a 25 cm Local needs").toBeLessThanOrEqual(0.45);

    expect(popoutSpot([0.2, -0.4, -1.5], camera, [], size), "an anchor already far enough away").toEqual([0.2, -0.4, -1.5]);
  });

  it("keeps a new Local at least its 17.5 cm footprint across the floor from a Local already standing", () => {
    const first = popoutSpot([0, -0.1, -0.3], camera, [], size);
    const beside = popoutSpot([first[0] + 0.1, first[1], first[2]], camera, [first], size);
    const behind = popoutSpot([first[0], first[1], first[2] - 0.1], camera, [first], size);
    for (const spot of [beside, behind]) {
      expect(across(spot, first)).toBeGreaterThanOrEqual(0.175);
      expect(spot[1]).toBe(first[1]);
      expect(front(spot)).toBeGreaterThanOrEqual(0.35);
    }
  });
});
