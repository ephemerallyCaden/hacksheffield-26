import type { ViroDetectionEvent } from "@reactvision/react-viro";
import catalogue from "../../../catalogue/locals.v1.json";
import type { CatalogueEntry } from "../../../contracts/local-catalogue";
import type { Marker } from "../../../contracts/marker";
import { MARKER_CANDIDATES, type Box, type Point, type ScreenSize } from "./markers";

/** A Local Debug can force AR's "!" to (#475): the marker id Interact sends, and the Local's catalogue name. */
export type DemoMarkerChoice = { id: string; name: string };

const CATALOGUE = catalogue as readonly CatalogueEntry[];

const DETECTABLE = Object.keys(MARKER_CANDIDATES.floors);

/** The flower Locals with a model (#493), in catalogue order: the detector has no class for them, so only the demo marker shows their "!". */
const FLOWERS = CATALOGUE.filter(
  (entry) => entry.family === "flower-plant" && entry.model !== "family-fallback" && !DETECTABLE.includes(entry.id),
).map((entry) => entry.id);

/** One choice per marker id the detector can name (`MARKER_CANDIDATES`), then per flower, each named from the catalogue. */
export const DEMO_MARKERS: readonly DemoMarkerChoice[] = [...DETECTABLE, ...FLOWERS].map((id) => ({
  id,
  name: CATALOGUE.find((entry) => entry.id === id)?.name ?? id,
}));

const nameOf = (id: string) => DEMO_MARKERS.find((choice) => choice.id === id)?.name ?? id;

/** The demo "!"'s box, normalised to the view: half its width and 30% of its height, centred. */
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

/** The demo marker's "!" as AR shows it (#493): the chosen marker id, and its box on the centre of the view (dp). */
export type DemoBang = { label: string; box: Box };

/**
 * The demo marker's "!" while `id` is on, or `null` when Off: drawn over the centre of the `view` (dp), so it stays there
 * however the phone turns, with no detection, hit test or surface (#493).
 */
export function demoBang(id: string | null, view: ScreenSize): DemoBang | null {
  if (id === null) return null;
  const { x, y, width, height } = DEMO_BOX;
  return { label: id, box: { x: x * view.width, y: y * view.height, width: width * view.width, height: height * view.height } };
}

/**
 * What Interact acts on while the demo marker is on (#493): its marker id, popping out at `anchor` (the hit test under
 * its box) when there's a surface, else flat at its box's bottom-centre.
 */
export function demoTarget(bang: DemoBang, anchor: Marker["anchor"] | null): { label: string; anchor: Marker["anchor"] } | { label: string; anchor: null; at: Point } {
  const { label, box } = bang;
  if (anchor) return { label, anchor };
  return { label, anchor: null, at: { x: box.x + box.width / 2, y: box.y + box.height } };
}

/** The detector's `event` as AR's "!"s use it: while the demo marker `id` is on, with none of its detections, so no real "!" competes (#493). */
export function forDemoMarker(event: ViroDetectionEvent, id: string | null): ViroDetectionEvent {
  return id === null ? event : { ...event, detections: [] };
}
