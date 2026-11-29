import type { ViroDetectedObject } from "@reactvision/react-viro";
import { describe, expect, it } from "vitest";
import type { Marker } from "../../../contracts/marker";
import { markerBoxes, seeBoxes, type Sightings } from "./boxes";
import { MARKER_CANDIDATES } from "./markers";

/** A detection on a 400 × 800 dp screen: `box` is its dp `screenBoundingBox`, and `boundingBox` the same box normalised. */
function detection(label: string, box: Marker["box"], confidence = 0.8): ViroDetectedObject {
  return {
    label,
    confidence,
    boundingBox: { x: box.x / 400, y: box.y / 800, width: box.width / 400, height: box.height / 800 },
    screenBoundingBox: box,
  };
}

const marker = (label: string, source: Marker["source"]): Marker => ({
  label,
  confidence: 0.8,
  box: { x: 0, y: 0, width: 0, height: 0 },
  anchor: [0, 0, -1],
  source,
});

/** Feeds `onDetection` events, each at its time in ms, from no sightings. */
const see = (events: [number, ViroDetectedObject[]][]): Sightings =>
  events.reduce<Sightings>((sightings, [at, detections]) => seeBoxes(sightings, { detections }, at), new Map());

const CONE_FIRST = { x: 140, y: 400, width: 80, height: 120 };
const CONE_MOVED = { x: 170, y: 380, width: 84, height: 126 };
const PLANT = { x: 200, y: 500, width: 90, height: 160 };

describe("a box around each detected object in AR (#306)", () => {
  it("draws each detected '!' a box from its species' latest dp screen box, updated as detections arrive, and hides it once the species is unseen for about 1 s", () => {
    const scene = { markers: [marker("traffic-cone", "detected"), marker("rubber-duck", "detected")], markersVisible: true };
    const moving = see([
      [0, [detection("traffic cone", CONE_FIRST), detection("potted plant", PLANT)]],
      [200, [detection("traffic cone", CONE_MOVED), detection("potted plant", PLANT)]],
    ]);
    // The duck's "!" has no detection behind it, and the plant has no "!", so neither gets a box.
    expect(markerBoxes(scene, moving, 200)).toEqual([{ label: "traffic-cone", box: CONE_MOVED }]);

    const gone = [400, 600, 800, 1000, 1200, 1400].reduce((sightings, at) => seeBoxes(sightings, { detections: [] }, at), moving);
    expect(markerBoxes(scene, gone, 1000)).toEqual([{ label: "traffic-cone", box: CONE_MOVED }]);
    expect(markerBoxes(scene, gone, 1400)).toEqual([]);
  });

  it("hides the boxes whenever the markers hide (the Interact grab, #20), so neither is in the snapshot", () => {
    const sightings = see([[0, [detection("traffic cone", CONE_FIRST)]]]);
    const markers = [marker("traffic-cone", "detected")];
    expect(markerBoxes({ markers, markersVisible: true }, sightings, 100)).toEqual([{ label: "traffic-cone", box: CONE_FIRST }]);
    expect(markerBoxes({ markers, markersVisible: false }, sightings, 100)).toEqual([]);
  });

  it("takes the box from the latest detection that passes #228's candidate filter, the most confident in its event", () => {
    const floor = MARKER_CANDIDATES.floors["traffic-cone"];
    const [, max] = MARKER_CANDIDATES.band;
    const outside = { x: (max + 0.05) * 400 - 40, y: 400, width: 80, height: 120 };
    const scene = { markers: [marker("traffic-cone", "detected")], markersVisible: true };
    const sightings = see([
      [0, [detection("traffic cone", CONE_FIRST, 0.5), detection("traffic cone", CONE_MOVED, 0.9)]],
      [200, [detection("traffic cone", PLANT, floor - 0.01), detection("traffic cone", outside, 0.95)]],
    ]);
    expect(markerBoxes(scene, sightings, 200)).toEqual([{ label: "traffic-cone", box: CONE_MOVED }]);
  });
});
