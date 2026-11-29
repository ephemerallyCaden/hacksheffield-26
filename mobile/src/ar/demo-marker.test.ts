import { existsSync } from "node:fs";
import path from "node:path";
import type { ViroDetectedObject, ViroDetectionEvent } from "@reactvision/react-viro";
import { afterEach, describe, expect, it, vi } from "vitest";
import catalogue from "../../../catalogue/locals.v1.json";
import { FindRequest } from "../../../contracts/find-request";
import type { CatalogueEntry } from "../../../contracts/local-catalogue";
import type { Marker } from "../../../contracts/marker";
import { markerBoxes, seeBoxes, type Sightings } from "./boxes";
import { createDemoMarker, DEMO_MARKERS, withDemoMarker } from "./demo-marker";
import { candidatesBySpecies, createMarkerTracker, MARKER_CANDIDATES, MARKER_EXPIRY_EVENTS, type DetectedMarker } from "./markers";
import { createPlacementQueue, flatTarget } from "./placement";

/** The demo phone's AR view, in dp (`fixtures/detect/device`). */
const VIEW = { width: 361, height: 780 };

const CATALOGUE = catalogue as readonly CatalogueEntry[];

/** The app's bundled art: `models/<model>.glb` and `sprites/<sprite>.png`. */
const ASSETS_DIR = path.join(import.meta.dirname, "..", "..", "assets");

/** The flower Locals with a model and a sprite (#493), in catalogue order: the flower family's Sprigling, then the flowers. */
const FLOWERS = [
  { id: "flower-plant", name: "Sprigling" },
  { id: "flower-bluebell", name: "Belle" },
  { id: "flower-daffodil", name: "Daffy" },
  { id: "flower-dandelion", name: "Dandy" },
  { id: "flower-foxglove", name: "Foxy" },
  { id: "flower-poppy", name: "Pip" },
];

/** A detection on `VIEW`: `box` is its dp `screenBoundingBox`, and `boundingBox` the same box normalised. */
function detection(label: string, box: Marker["box"], confidence = 0.8): ViroDetectedObject {
  const { width, height } = VIEW;
  return {
    label,
    confidence,
    boundingBox: { x: box.x / width, y: box.y / height, width: box.width / width, height: box.height / height },
    screenBoundingBox: box,
  };
}

/** What the camera might see as the phone moves: nothing, an object no Local lives in, or only a faint cone at the edge. */
const SCENES: ViroDetectionEvent[] = [
  { detections: [] },
  { detections: [detection("door", { x: 100, y: 200, width: 150, height: 300 }, 0.9)] },
  { detections: [detection("sky", { x: 0, y: 0, width: 361, height: 300 }, 0.7), detection("traffic cone", { x: 0, y: 600, width: 30, height: 40 }, 0.1)] },
];

/** `n` detection events as AR sees them with the demo marker `id` on, the camera's view changing each time. */
const demoEvents = (id: string | null, n: number) => Array.from({ length: n }, (_, i) => withDemoMarker(SCENES[i % SCENES.length], id, VIEW));

const centreOf = (box: Marker["box"]) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** Feeds events to a tracker and the placement queue, as `onDetection` does; returns the "!"s sent to be hit-tested. */
function place(events: ViroDetectionEvent[], tracker = createMarkerTracker()): DetectedMarker[] {
  const queue = createPlacementQueue();
  return events.flatMap((event) => queue.next(event, tracker.push(event)));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Debug's Demo marker section (#475)", () => {
  it("has one choice per Local the detector can name, read from MARKER_CANDIDATES, then the flower Locals (#493), each named from the catalogue, and Off, with the active choice known", () => {
    expect(DEMO_MARKERS.map(({ id }) => id)).toEqual([...Object.keys(MARKER_CANDIDATES.floors), ...FLOWERS.map(({ id }) => id)]);
    for (const { id, name } of DEMO_MARKERS) expect(name, id).toBe(CATALOGUE.find((entry) => entry.id === id)?.name);
    expect(DEMO_MARKERS).toEqual(
      expect.arrayContaining([
        { id: "church-chapel", name: "Gargle" },
        { id: "grindylow", name: "Grindylow" },
        { id: "traffic-cone", name: "Conekin" },
        { id: "potted-plant", name: "Pottle" },
      ]),
    );

    const demo = createDemoMarker();
    expect(demo.current(), "Off until a Local is chosen").toBeNull();
    demo.choose("grindylow");
    expect(demo.current(), "the active choice").toBe("grindylow");
    demo.choose(null);
    expect(demo.current(), "Off").toBeNull();
  });
});

describe("the demo marker in AR (#475)", () => {
  it("shows a '!' with its box on the centre of the view whatever the camera sees, keeps it while the phone moves, and leaves the real detector's markers alongside", () => {
    const tracker = createMarkerTracker();
    const events = demoEvents("grindylow", 3);
    const placed = place(events, tracker);
    expect(placed.map(({ label }) => label), "one '!', hit-tested on the box").toEqual(["grindylow"]);
    const centre = centreOf(placed[0].box);
    expect(centre.x).toBeCloseTo(VIEW.width / 2);
    expect(centre.y).toBeCloseTo(VIEW.height / 2);

    const sightings = events.reduce<Sightings>((seen, event, i) => seeBoxes(seen, event, i * 200), new Map());
    const drawn = markerBoxes({ markers: [{ ...placed[0], anchor: [0, 0, -1] }], markersVisible: true }, sightings, 400);
    expect(drawn.map(({ label }) => label), "its box is drawn").toEqual(["grindylow"]);
    expect(centreOf(drawn[0].box).x).toBeCloseTo(VIEW.width / 2);
    expect(centreOf(drawn[0].box).y).toBeCloseTo(VIEW.height / 2);

    for (const event of demoEvents("grindylow", MARKER_EXPIRY_EVENTS * 3)) tracker.push(event);
    expect(tracker.has("grindylow"), "never expires while it's on").toBe(true);

    const cone = detection("traffic cone", { x: 50, y: 500, width: 80, height: 120 });
    const withCone = Array.from({ length: 3 }, () => withDemoMarker({ detections: [cone] }, "grindylow", VIEW));
    expect(place(withCone).map(({ label }) => label).sort(), "the real cone's '!' too").toEqual(["grindylow", "traffic-cone"]);

    const off = SCENES[1];
    expect(withDemoMarker(off, null, VIEW), "Off: the camera's detections as they are").toEqual(off);
  });

  it("makes Interact on it send that marker, which the find request carries and the server resolves to that Local, for every choice", () => {
    const ids = Object.keys(MARKER_CANDIDATES.floors);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const events = demoEvents(id, 3);
      const [marker] = place(events);
      expect(marker?.label, id).toBe(id);
      expect(flatTarget(events[2], VIEW)?.label, `${id}, popped out flat with no surface`).toBe(id);

      const request = FindRequest.parse({
        clientId: "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c",
        h3: "89195da49b7ffff",
        takenAt: "2026-11-29T12:00:00Z",
        simulated: true,
        marker: marker.label,
      });
      // As the server's `detectedLocal` does: the catalogue species or family with the marker's id.
      const local = CATALOGUE.find((entry) => (entry.kind === "species" || entry.kind === "family") && entry.id === request.marker);
      expect(local?.name, id).toBe(DEMO_MARKERS.find((choice) => choice.id === id)?.name);
    }
  });
});

describe("the demo marker's choice and log lines (#475)", () => {
  it("lasts until Off, and logs one 'demo marker: …' line when switched on and each time Interact uses it", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const lines = () => log.mock.calls.map(([line]) => String(line));
    const demo = createDemoMarker();

    demo.choose("grindylow");
    expect(lines()).toHaveLength(1);
    expect(lines()[0]).toMatch(/^demo marker: .*Grindylow/);

    demo.used("grindylow");
    demo.used("traffic-cone");
    demo.used("grindylow");
    expect(lines(), "one line per Interact on the demo marker, none for a real one").toHaveLength(3);
    expect(lines()[1]).toMatch(/^demo marker: .*grindylow/);
    expect(demo.current(), "still on after use").toBe("grindylow");

    demo.choose(null);
    expect(demo.current()).toBeNull();
    const afterOff = lines().length;
    demo.used("grindylow");
    expect(lines(), "Off: Interact logs nothing for it").toHaveLength(afterOff);
  });
});

/** The Local the find request Interact makes for `marker` resolves to, as the server's `detectedLocal` resolves it. */
function interactFind(marker: string) {
  const request = FindRequest.parse({
    clientId: "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c",
    h3: "89195da49b7ffff",
    takenAt: "2026-11-29T12:00:00Z",
    simulated: true,
    marker,
  });
  // As the server's `detectedLocal` does: the catalogue species or family with the marker's id.
  return CATALOGUE.find((entry) => (entry.kind === "species" || entry.kind === "family") && entry.id === request.marker);
}

describe("flower Locals in Debug's demo marker (#493)", () => {
  it("lists, after the cone, plant, Gargle and Grindylow (unchanged), every flower Local with a model and a sprite: Sprigling, Belle, Daffy, Dandy, Foxy and Pip", () => {
    const detectable = Object.keys(MARKER_CANDIDATES.floors);
    expect(DEMO_MARKERS.slice(0, detectable.length), "the detector's Locals first, as #475 made them").toEqual([
      { id: "traffic-cone", name: "Conekin" },
      { id: "potted-plant", name: "Pottle" },
      { id: "church-chapel", name: "Gargle" },
      { id: "grindylow", name: "Grindylow" },
    ]);
    expect(DEMO_MARKERS.slice(detectable.length), "then the flowers").toEqual(FLOWERS);

    const hasArt = ({ model, sprite }: CatalogueEntry) =>
      existsSync(path.join(ASSETS_DIR, "models", `${model}.glb`)) && existsSync(path.join(ASSETS_DIR, "sprites", `${sprite}.png`));
    const flowersWithArt = CATALOGUE.filter((entry) => entry.family === "flower-plant" && !detectable.includes(entry.id) && hasArt(entry));
    expect(flowersWithArt.map(({ id }) => id), "every flower Local with a model and a sprite, and only those").toEqual(FLOWERS.map(({ id }) => id));
  });

  it("choosing a flower puts its '!' with its box on the centre of AR's view, and Interact on it sends that flower's catalogue id, which resolves to its Local", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    for (const { id, name } of FLOWERS) {
      const demo = createDemoMarker();
      demo.choose(id);
      expect(demo.current(), id).toBe(id);

      const events = demoEvents(demo.current(), 3);
      const placed = place(events);
      expect(placed.map(({ label }) => label), `${id}: one '!'`).toEqual([id]);
      const centre = centreOf(placed[0].box);
      expect(centre.x, id).toBeCloseTo(VIEW.width / 2);
      expect(centre.y, id).toBeCloseTo(VIEW.height / 2);
      expect(flatTarget(events[2], VIEW)?.label, `${id}, popped out flat with no surface`).toBe(id);

      const local = interactFind(placed[0].label);
      expect(local?.name, id).toBe(name);
    }
  });

  it("leaves real detection as it was: nothing the detector reports places a flower, not even a copy of the demo marker's own detection, and a real cone's '!' still shows beside a demo flower", () => {
    expect(MARKER_CANDIDATES.floors, "the detector's floors").toEqual({ "traffic-cone": 0.25, "potted-plant": 0.35, "church-chapel": 0.25, grindylow: 0.3 });

    const centred = { x: 90, y: 270, width: 180, height: 240 };
    const lookalikes = ["flower", "flower bed", "flower-plant", "flower plant", "flower-bluebell", "flower bluebell", "Flower Poppy", "bluebell", "Belle"];
    for (const label of lookalikes) {
      const events = Array.from({ length: MARKER_EXPIRY_EVENTS }, () => ({ detections: [detection(label, centred, 1)] }));
      expect(candidatesBySpecies(events[0]).size, `${label}: no candidate`).toBe(0);
      expect(place(events), `${label}: no '!'`).toEqual([]);
      expect(flatTarget(events[0], VIEW), `${label}: nothing to pop out`).toBeNull();
    }

    // The native detector's events cross the bridge as plain data: a copy of the demo detection is just a detection.
    for (const { id } of FLOWERS) {
      const copied = withDemoMarker({ detections: [] }, id, VIEW).detections.map((d) => JSON.parse(JSON.stringify(d)) as ViroDetectedObject);
      const events = Array.from({ length: MARKER_EXPIRY_EVENTS }, () => ({ detections: copied }));
      expect(place(events), `a copy of ${id}'s demo detection`).toEqual([]);
    }

    const cone = detection("traffic cone", { x: 50, y: 500, width: 80, height: 120 });
    const withCone = Array.from({ length: 3 }, () => withDemoMarker({ detections: [cone] }, "flower-daffodil", VIEW));
    expect(place(withCone).map(({ label }) => label).sort(), "the real cone's '!' and the demo flower's").toEqual(["flower-daffodil", "traffic-cone"]);
  });
});
