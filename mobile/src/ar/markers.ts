import type { ViroDetectedObject, ViroDetectionEvent } from "@reactvision/react-viro";
import catalogue from "../../../catalogue/locals.v1.json";
import type { Marker } from "../../../contracts/marker";

/** A "!" the tracker has decided to place; #19 adds `anchor` from `performARHitTestWithPoint`. */
export type DetectedMarker = Omit<Marker, "anchor">;

export type Box = Marker["box"];
export type Point = { x: number; y: number };
export type ScreenSize = { width: number; height: number };

export interface MarkerTracker {
  /** Feed one `onDetections` event; returns only the markers this event newly created. */
  push(event: ViroDetectionEvent): DetectedMarker[];
  /** Whether a label has a "!" now: created, and not expired since. */
  has(label: string): boolean;
  /** Keeps a label's "!" from expiring until `release`: while its find is in progress, and for good once its Local has popped out. */
  hold(label: string): void;
  /** Lets a held label's "!" expire again; its misses count from here. */
  release(label: string): void;
}

/** A species needs to be seen in this many of the last `WINDOW` events to get a marker. */
const HITS = 3;
const WINDOW = 5;

/** A "!" whose species isn't a candidate in this many events in a row expires (#310): 2 s at the detector's 5 fps. */
export const MARKER_EXPIRY_EVENTS = 10;

/**
 * Which detections can become a "!" (#228, #310): each marker id's confidence floor (an id not listed never gets one
 * from the detector), and the band the box centre's x, normalised to the camera frame, must lie in. Tuned with
 * `tools/detector/eval-frames.py` on the demo phone's frames and `eval-photos.py` on the Commons photo sets.
 */
export const MARKER_CANDIDATES: { floors: Readonly<Record<string, number>>; band: readonly [number, number] } = {
  floors: { "traffic-cone": 0.25, "potted-plant": 0.35, "church-chapel": 0.25, grindylow: 0.3 },
  band: [0.2, 0.8],
};

const ENTRIES = catalogue as readonly { id: string; kind: string }[];

const SPECIES_IDS: ReadonlySet<string> = new Set(ENTRIES.filter((e) => e.kind === "species").map((e) => e.id));

/** The ids a "!" may carry: a species, or a family through `CLASS_ALIASES`; never a unique, whose place is server-only. */
const MARKER_IDS: ReadonlySet<string> = new Set(ENTRIES.filter((e) => e.kind === "species" || e.kind === "family").map((e) => e.id));

/**
 * Detector classes whose Local isn't the species of the same name (#327). The Cathedral scores higher as
 * `heritage building` than as `church`, so both are the church family's (Gargle).
 */
const CLASS_ALIASES: ReadonlyMap<string, string> = new Map([
  ["church", "church-chapel"],
  ["heritage building", "church-chapel"],
  ["river", "grindylow"],
]);

/**
 * Maps a detector class name to the catalogue id of the Local living in it, or `null` when none does: its alias's
 * species or family, else the species of the same name in kebab-case. Same-named classes (a visual and a text
 * prompt) map to the same id.
 */
export function speciesIdForClass(className: string): string | null {
  const name = className.trim().toLowerCase();
  const alias = CLASS_ALIASES.get(name);
  if (alias !== undefined) return MARKER_IDS.has(alias) ? alias : null;
  const id = name.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return SPECIES_IDS.has(id) ? id : null;
}

/** The detection's box in dp; the detector reports it as `screenBoundingBox` on iOS and Android. */
export function screenBox(d: ViroDetectedObject): Box | null {
  const b = d.screenBoundingBox;
  return b ? { x: b.x, y: b.y, width: b.width, height: b.height } : null;
}

/** The most confident detection of each species in one event, among those `keep` accepts (all, by default). */
function bestBySpecies(
  event: ViroDetectionEvent,
  keep: (species: string, d: ViroDetectedObject) => boolean = () => true,
): Map<string, ViroDetectedObject> {
  const best = new Map<string, ViroDetectedObject>();
  for (const d of event.detections) {
    const species = speciesIdForClass(d.label);
    if (!species || !keep(species, d)) continue;
    const prev = best.get(species);
    if (!prev || d.confidence > prev.confidence) best.set(species, d);
  }
  return best;
}

/** Whether a detection may count toward a "!" (`MARKER_CANDIDATES`): at or above its species' floor, and centred in the band. */
function isCandidate(species: string, d: ViroDetectedObject): boolean {
  const floor = MARKER_CANDIDATES.floors[species];
  if (floor === undefined || d.confidence < floor) return false;
  const [min, max] = MARKER_CANDIDATES.band;
  const centre = d.boundingBox.x + d.boundingBox.width / 2;
  return centre >= min && centre <= max;
}

/** The most confident "!" candidate of each species in one event: the only detections the tracker counts and the placement queue hit-tests. */
export function candidatesBySpecies(event: ViroDetectionEvent): Map<string, ViroDetectedObject> {
  return bestBySpecies(event, isCandidate);
}

/**
 * Debounces detections: a species gets one marker once it's a candidate in 3 of the last 5 events, and loses it once
 * it isn't one in `MARKER_EXPIRY_EVENTS` events in a row (unless held), after which 3-of-5 can give it a new one.
 */
export function createMarkerTracker(): MarkerTracker {
  const recent: Set<string>[] = [];
  /** Each marked label's misses: the events in a row it hasn't been a candidate in. */
  const misses = new Map<string, number>();
  const held = new Set<string>();
  return {
    push(event) {
      const best = candidatesBySpecies(event);
      recent.push(new Set(best.keys()));
      if (recent.length > WINDOW) recent.shift();
      for (const [label, count] of misses) {
        const next = best.has(label) || held.has(label) ? 0 : count + 1;
        if (next >= MARKER_EXPIRY_EVENTS) misses.delete(label);
        else misses.set(label, next);
      }
      const created: DetectedMarker[] = [];
      for (const [label, d] of best) {
        if (misses.has(label)) continue;
        const seen = recent.filter((labels) => labels.has(label)).length;
        const box = screenBox(d);
        if (seen < HITS || !box) continue;
        misses.set(label, 0);
        created.push({ label, confidence: d.confidence, box, source: "detected" });
      }
      return created;
    },
    has(label) {
      return misses.has(label);
    },
    hold(label) {
      held.add(label);
    },
    release(label) {
      held.delete(label);
    },
  };
}

/** The box's bottom-centre in physical pixels, rounded, for `performARHitTestWithPoint`. Returns `[x, y]`. */
export function hitTestPoint(box: Box, pixelRatio: number): [number, number] {
  return [Math.round((box.x + box.width / 2) * pixelRatio), Math.round((box.y + box.height) * pixelRatio)];
}

/** The marker whose box centre is nearest the screen centre (ties: highest confidence), or `null` if none. */
export function selectMarker<M extends Pick<Marker, "box" | "confidence">>(markers: M[], screenSize: ScreenSize): M | null {
  const cx = screenSize.width / 2;
  const cy = screenSize.height / 2;
  const distance = (m: M) => Math.hypot(m.box.x + m.box.width / 2 - cx, m.box.y + m.box.height / 2 - cy);
  let best: M | null = null;
  let bestDistance = Infinity;
  for (const m of markers) {
    const dist = distance(m);
    if (dist < bestDistance || (dist === bestDistance && best && m.confidence > best.confidence)) {
      best = m;
      bestDistance = dist;
    }
  }
  return best;
}

function contains(box: Box, p: Point): boolean {
  return p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height;
}

/** The most confident species whose most recent box contains the tap (dp), with that detection and box, or `null`. */
export function detectionAtTap(
  point: Point,
  recentDetections: ViroDetectionEvent[],
): { species: string; detection: ViroDetectedObject; box: Box } | null {
  const latest = new Map<string, ViroDetectedObject>();
  for (const event of recentDetections) {
    for (const [species, d] of bestBySpecies(event)) latest.set(species, d);
  }
  let hit: { species: string; detection: ViroDetectedObject; box: Box } | null = null;
  for (const [species, d] of latest) {
    const box = screenBox(d);
    if (box && contains(box, point) && (!hit || d.confidence > hit.detection.confidence)) hit = { species, detection: d, box };
  }
  return hit;
}

/** The species id whose most recent box contains the tap (dp), else `"unknown"`. */
export function labelForTap(point: Point, recentDetections: ViroDetectionEvent[]): string {
  return detectionAtTap(point, recentDetections)?.species ?? "unknown";
}
