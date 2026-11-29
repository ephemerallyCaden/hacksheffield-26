import { existsSync } from "node:fs";
import path from "node:path";
import type { ViroDetectedObject, ViroDetectionEvent } from "@reactvision/react-viro";
import { afterEach, describe, expect, it, vi } from "vitest";
import catalogue from "../../../catalogue/locals.v1.json";
import { FindRequest } from "../../../contracts/find-request";
import type { CatalogueEntry } from "../../../contracts/local-catalogue";
import type { Marker } from "../../../contracts/marker";
import { seeBoxes, type Sightings } from "./boxes";
import { createDemoMarker, DEMO_MARKERS, demoBang, demoTarget, forDemoMarker, type DemoBang } from "./demo-marker";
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

/** `n` detection events as AR's "!"s see them with the demo marker `id` on, the camera's view changing each time. */
const demoEvents = (id: string | null, n: number) => Array.from({ length: n }, (_, i) => forDemoMarker(SCENES[i % SCENES.length], id));

const centreOf = (box: Marker["box"]) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** A real cone in the middle of the view. */
const CONE = detection("traffic cone", { x: 140, y: 330, width: 80, height: 120 }, 0.9);

/** The demo marker's "!" for `id`, which must be showing. */
function bangOf(id: string): DemoBang {
  const bang = demoBang(id, VIEW);
  expect(bang, `${id}'s "!"`).not.toBeNull();
  return bang!;
}

/** Whether the demo "!"'s box is on the centre of the view. */
function expectCentred(bang: DemoBang, what = bang.label) {
  expect(centreOf(bang.box).x, what).toBeCloseTo(VIEW.width / 2);
  expect(centreOf(bang.box).y, what).toBeCloseTo(VIEW.height / 2);
}

/** A world position the hit test under the demo "!" might find. */
const SURFACE: Marker["anchor"] = [0.1, -0.4, -1.2];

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
  it("shows a '!' with its box on the centre of the view whatever the camera sees, keeps it while the phone moves, and (#493) suppresses the real detector's markers", () => {
    const bang = bangOf("grindylow");
    expect(bang.label).toBe("grindylow");
    expectCentred(bang);

    const events = demoEvents("grindylow", MARKER_EXPIRY_EVENTS * 3);
    expect(place(events), "no '!' from the detector, none pinned in the room").toEqual([]);
    expect(demoBang("grindylow", VIEW), "still the same '!' on the centre").toEqual(bang);

    const off = SCENES[1];
    expect(forDemoMarker(off, null), "Off: the camera's detections as they are").toEqual(off);
    expect(demoBang(null, VIEW), "Off: no demo '!'").toBeNull();
  });

  it("makes Interact on it send that marker, which the find request carries and the server resolves to that Local, for every choice", () => {
    expect(DEMO_MARKERS.length).toBeGreaterThan(0);
    for (const { id, name } of DEMO_MARKERS) {
      const target = demoTarget(bangOf(id), null);
      expect(target.label, id).toBe(id);
      expect(interactFind(target.label)?.name, id).toBe(name);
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

      const bang = demoBang(demo.current(), VIEW);
      expect(bang?.label, `${id}: its '!'`).toBe(id);
      expectCentred(bang!, id);

      const target = demoTarget(bang!, SURFACE);
      expect(target, `${id}: Interact pops it out at the surface`).toEqual({ label: id, anchor: SURFACE });
      expect(interactFind(target.label)?.name, id).toBe(name);
    }
  });

  it("leaves real detection as it was: nothing the detector reports places a flower, and a demo flower is the only '!' while it's on", () => {
    expect(MARKER_CANDIDATES.floors, "the detector's floors").toEqual({ "traffic-cone": 0.25, "potted-plant": 0.35, "church-chapel": 0.25, grindylow: 0.3 });

    const centred = { x: 90, y: 270, width: 180, height: 240 };
    const lookalikes = ["flower", "flower bed", "flower-plant", "flower plant", "flower-bluebell", "flower bluebell", "Flower Poppy", "bluebell", "Belle"];
    for (const label of lookalikes) {
      const events = Array.from({ length: MARKER_EXPIRY_EVENTS }, () => ({ detections: [detection(label, centred, 1)] }));
      expect(candidatesBySpecies(events[0]).size, `${label}: no candidate`).toBe(0);
      expect(place(events), `${label}: no '!'`).toEqual([]);
      expect(flatTarget(events[0], VIEW), `${label}: nothing to pop out`).toBeNull();
    }

    const withCone = Array.from({ length: 3 }, () => forDemoMarker({ detections: [CONE] }, "flower-daffodil"));
    expect(place(withCone), "no '!' for the real cone").toEqual([]);
    expect(bangOf("flower-daffodil").label, "only the demo flower's").toBe("flower-daffodil");
  });
});

describe("the demo marker's '!' stays on the centre of the view, with no surface and no competing '!' (#493)", () => {
  it("with no surface (every hit test fails), the demo '!' still shows with its box on the centre, and Interact sends the demo id, popping out flat at its box; with a surface it pops out there", () => {
    const bang = bangOf("grindylow");
    expectCentred(bang);
    expect(demoTarget(bang, null), "no surface: flat, at the box's bottom-centre").toEqual({
      label: "grindylow",
      anchor: null,
      at: { x: bang.box.x + bang.box.width / 2, y: bang.box.y + bang.box.height },
    });
    expect(demoTarget(bang, SURFACE), "a surface: in AR, there").toEqual({ label: "grindylow", anchor: SURFACE });
  });

  it("as the camera turns, the demo '!' stays on the centre of the view: the detector's sightings sweep across and out of the view, and no '!' or box is left pinned in the room", () => {
    // The phone turns: the cone sweeps from the left edge to the right edge of the view, then out of it.
    const frames = [0, 60, 120, 180, 240, 300, -1].map((x) => ({
      detections: x < 0 ? [] : [detection("traffic cone", { x, y: 330, width: 60, height: 120 }, 0.9)],
    }));
    const tracker = createMarkerTracker();
    const queue = createPlacementQueue();
    let sightings: Sightings = new Map();
    frames.forEach((frame, i) => {
      const event = forDemoMarker(frame, "grindylow");
      expect(queue.next(event, tracker.push(event)), `frame ${i}: no '!' to pin in the room`).toEqual([]);
      sightings = seeBoxes(sightings, event, i * 200);
      expectCentred(bangOf("grindylow"), `frame ${i}`);
    });
    expect(sightings.size, "no box but the demo '!''s").toBe(0);
  });

  it("a real cone detection while the demo marker is on Grindylow gives no competing '!', and Interact sends grindylow; Off, real detections place their '!' again", () => {
    const tracker = createMarkerTracker();
    const queue = createPlacementQueue();
    const labelsOf = (events: ViroDetectionEvent[]) => events.flatMap((event) => queue.next(event, tracker.push(event))).map(({ label }) => label);

    const on = Array.from({ length: 5 }, () => forDemoMarker({ detections: [CONE] }, "grindylow"));
    expect(labelsOf(on), "on: no '!' for the cone").toEqual([]);
    expect(flatTarget(on[on.length - 1], VIEW), "nor a cone to pop out flat").toBeNull();
    expect(demoTarget(bangOf("grindylow"), null).label, "Interact sends grindylow").toBe("grindylow");

    const off = Array.from({ length: 3 }, () => forDemoMarker({ detections: [CONE] }, null));
    expect(labelsOf(off), "Off: the real cone's '!'").toEqual(["traffic-cone"]);
    expect(flatTarget(off[off.length - 1], VIEW)?.label).toBe("traffic-cone");
  });
});
