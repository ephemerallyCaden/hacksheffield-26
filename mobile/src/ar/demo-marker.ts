import type { ViroDetectionEvent } from "@reactvision/react-viro";
import catalogue from "../../../catalogue/locals.v1.json";
import type { CatalogueEntry } from "../../../contracts/local-catalogue";
import { demoDetection, MARKER_CANDIDATES, type ScreenSize } from "./markers";

/** A Local Debug can force AR's "!" to (#475): the marker id Interact sends, and the Local's catalogue name. */
export type DemoMarkerChoice = { id: string; name: string };

const CATALOGUE = catalogue as readonly CatalogueEntry[];

const DETECTABLE = Object.keys(MARKER_CANDIDATES.floors);

/** The flower Locals with a model (#493), in catalogue order: the detector has no class for them, so only the demo marker places their "!". */
const FLOWERS = CATALOGUE.filter(
  (entry) => entry.family === "flower-plant" && entry.model !== "family-fallback" && !DETECTABLE.includes(entry.id),
).map((entry) => entry.id);

/** One choice per marker id the detector can name (`MARKER_CANDIDATES`), then per flower, each named from the catalogue. */
export const DEMO_MARKERS: readonly DemoMarkerChoice[] = [...DETECTABLE, ...FLOWERS].map((id) => ({
  id,
  name: CATALOGUE.find((entry) => entry.id === id)?.name ?? id,
}));

const nameOf = (id: string) => DEMO_MARKERS.find((choice) => choice.id === id)?.name ?? id;

/** The demo detection's box, normalised to the view: half its width and 30% of its height, centred. */
const DEMO_BOX = { x: 0.25, y: 0.35, width: 0.5, height: 0.3 };

/** Debug's demo marker choice: a marker id, or `null` for Off. */
export interface DemoMarker {
  /** The chosen marker id, or `null` when Off. */
  current(): string | null;
  /** Switches the demo marker to `id`, or Off with `null`. */
  choose(id: string | null): void;
  /** Interact is acting on the "!" labelled `label`: logs it when that's the demo marker. */
  used(label: string): void;
}

export function createDemoMarker(): DemoMarker {
  let chosen: string | null = null;
  return {
    current: () => chosen,
    choose(id) {
      chosen = id;
      console.log(id === null ? "demo marker: off" : `demo marker: on, ${nameOf(id)} (${id}): AR shows its "!" on the centre of the view`);
    },
    used(label) {
      if (label === chosen) console.log(`demo marker: Interact sends ${label} (${nameOf(label)})`);
    },
  };
}

/** The app's demo marker. Module scope: the choice lasts until Off or an app restart, across AR sessions. */
export const demoMarker = createDemoMarker();

/**
 * `event`, plus (while `id` is on) a detection of it on the centre of the `view` (dp), made by `demoDetection`: so its
 * "!", box, hit test and find go the way a real detection's do, next to the camera's own.
 */
export function withDemoMarker(event: ViroDetectionEvent, id: string | null, view: ScreenSize): ViroDetectionEvent {
  if (id === null) return event;
  const demo = demoDetection(id, {
    confidence: 1,
    boundingBox: DEMO_BOX,
    screenBoundingBox: {
      x: DEMO_BOX.x * view.width,
      y: DEMO_BOX.y * view.height,
      width: DEMO_BOX.width * view.width,
      height: DEMO_BOX.height * view.height,
    },
  });
  return { ...event, detections: [...event.detections, demo] };
}
