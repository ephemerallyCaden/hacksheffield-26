import type { ViroDetectionEvent } from "@reactvision/react-viro";
import { z } from "zod";
import type { Marker } from "../../../contracts/marker";
import { LOCAL_HEIGHT, LOCAL_SCALE, POPOUT_REST } from "../find/popout";
import { candidatesBySpecies, screenBox, selectMarker, type DetectedMarker, type Point, type ScreenSize } from "./markers";

/** A world position in metres, as `performARHitTestWithPoint` reports it. */
type Anchor = Marker["anchor"];

/** A touch point in dp, with its time in ms. */
export type TouchPoint = Point & { time: number };

/** How far above its anchor a "!" floats, in metres (SPEC → AR). */
const MARKER_LIFT = 0.15;

/** How close (in dp) a tap must land to a "!" on screen to count as a tap on it. */
const MARKER_TAP_RADIUS = 48;

/** A touch that moves more than this (dp) or lasts longer than this (ms) isn't a tap. */
const TAP_SLOP = 10;
const TAP_MAX_MS = 500;

/** A resting Local's front stays at least this far (m) from the camera: any nearer and it fills the lens with colour. */
const POPOUT_CLEARANCE = 0.4;

/** The most of the view's height (radians) a resting Local spans: a phone's portrait AR view is about 60° tall. */
const VIEW_FIT = (50 * Math.PI) / 180;

/** How far (m) a Local's spot moves at a time while it looks for room. */
const ROOM_STEP = 0.01;

/** A popped-out Local rests this far (m) in front of its spot, towards the camera: the settle step at `LOCAL_SCALE` (motion.md §3). */
const REST_FORWARD = POPOUT_REST.position[2] * LOCAL_SCALE;

const Vec3 = z.tuple([z.number(), z.number(), z.number()]);

/** The fields we read from Viro's hit-test results; the Android bridge also sends `type`, `rotation`, `scale` and `_hitResultId`. */
const HitTestResults = z.array(z.object({ transform: z.object({ position: Vec3 }) }));

/** What `arSceneNavigator.project(point)` resolves to on Android: the point on screen, in px. */
const Projection = z.object({ screenPosition: z.tuple([z.number(), z.number()]) });

/** The field we read from `ViroARScene.getCameraOrientationAsync()`, which also resolves `rotation`, `forward` and `up`. */
const CameraOrientation = z.object({ position: Vec3 });

/** Where a marker's "!" renders: `MARKER_LIFT` above its anchor. */
export function markerPosition(anchor: Anchor): Anchor {
  return [anchor[0], anchor[1] + MARKER_LIFT, anchor[2]];
}

/** The position of the first (nearest) result of `performARHitTestWithPoint`, or `null` when it hit nothing. */
export function anchorFromHitTest(results: unknown): Anchor | null {
  const parsed = HitTestResults.safeParse(results);
  return parsed.success && parsed.data.length > 0 ? parsed.data[0].transform.position : null;
}

interface PlacementQueue {
  /** Takes the tracker's new markers for `event`; returns the waiting markers to hit-test now, each with its box from `event`. */
  next(event: ViroDetectionEvent, created: DetectedMarker[]): DetectedMarker[];
  /** Ends a label's hit test, or its wait once any "!" covers it: placed leaves the queue, a miss waits for the label's next candidate. */
  settle(label: string, placed: boolean): void;
}

/** Detected markers waiting for a surface: the tracker emits each label once, so a missed hit test retries on the label's next candidate. */
export function createPlacementQueue(): PlacementQueue {
  const waiting = new Set<string>();
  const inFlight = new Set<string>();
  return {
    next(event, created) {
      for (const m of created) waiting.add(m.label);
      if (waiting.size === 0) return [];
      const seen = candidatesBySpecies(event);
      const ready: DetectedMarker[] = [];
      for (const label of waiting) {
        const d = seen.get(label);
        const box = d && screenBox(d);
        if (inFlight.has(label) || !d || !box) continue;
        inFlight.add(label);
        ready.push({ label, confidence: d.confidence, box, source: "detected" });
      }
      return ready;
    },
    settle(label, placed) {
      inFlight.delete(label);
      if (placed) waiting.delete(label);
    },
  };
}

/** The straight-line distance (m) between two world positions. */
export const distance = (a: Anchor, b: Anchor) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Adds a marker unless its species already has one; returns the same array when nothing is added. */
export function addMarker(markers: Marker[], marker: Marker): Marker[] {
  return markers.some((m) => m.label === marker.label) ? markers : [...markers, marker];
}

/**
 * What a tap acts on (#19): the marker whose "!" projects nearest the tap (dp) within `MARKER_TAP_RADIUS`, from
 * `project()` results (px), or `null`. A tap anywhere else does nothing: only the detector places a "!".
 */
export function tapTarget<M>(tap: Point, projected: { marker: M; projection: unknown }[], pixelRatio: number): M | null {
  let best: M | null = null;
  let bestDistance = MARKER_TAP_RADIUS;
  for (const { marker, projection } of projected) {
    const parsed = Projection.safeParse(projection);
    if (!parsed.success) continue;
    const [x, y] = parsed.data.screenPosition.map((px) => px / pixelRatio);
    const d = Math.hypot(x - tap.x, y - tap.y);
    if (d <= bestDistance) {
      best = marker;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * The marker Interact acts on: of the markers whose "!" projects onto the screen now (`project()` results, px),
 * the one `selectMarker` picks as nearest the screen centre (dp), or `null` when none is in view.
 */
export function interactMarker<M extends Pick<Marker, "confidence">>(
  projected: { marker: M; projection: unknown }[],
  screen: ScreenSize,
  pixelRatio: number,
): M | null {
  const inView: { marker: M; confidence: number; box: Marker["box"] }[] = [];
  for (const { marker, projection } of projected) {
    const at = screenPoint(projection, screen, pixelRatio);
    if (at) inView.push({ marker, confidence: marker.confidence, box: { ...at, width: 0, height: 0 } });
  }
  return selectMarker(inView, screen)?.marker ?? null;
}

/**
 * With no surface, what Interact acts on: the "!" candidate in `event` nearest the screen centre (dp), popping out flat
 * at its box's bottom-centre, or `null` when there's none. It never falls back to `unknown`, which would go to the AI.
 */
export function flatTarget(event: ViroDetectionEvent | null, screen: ScreenSize): { label: string; at: Point } | null {
  if (!event) return null;
  const detected = [...candidatesBySpecies(event)].flatMap(([label, d]) => {
    const box = screenBox(d);
    return box ? [{ label, confidence: d.confidence, box }] : [];
  });
  const nearest = selectMarker(detected, screen);
  if (!nearest) return null;
  const { label, box } = nearest;
  return { label, at: { x: box.x + box.width / 2, y: box.y + box.height } };
}

/**
 * What a press of Interact or a tap on the hint acts on now: the "!" that projects nearest the screen centre, else
 * (with no surface found) the flat pop-out, else nothing. A "!" off screen is never chosen: its first-detection box
 * says nothing about where the phone points now, so the grab would show the wrong view.
 */
export function interactTarget<M extends Pick<Marker, "confidence">>(
  projected: { marker: M; projection: unknown }[],
  screen: ScreenSize,
  pixelRatio: number,
  noSurface: boolean,
): { marker: M } | "flat" | null {
  const marker = interactMarker(projected, screen, pixelRatio);
  if (marker) return { marker };
  return noSurface ? "flat" : null;
}

/** Where a `project()` result (px) lands on the screen (dp), or `null` when it's off the screen or didn't project. */
export function screenPoint(projection: unknown, screen: ScreenSize, pixelRatio: number): Point | null {
  const parsed = Projection.safeParse(projection);
  if (!parsed.success) return null;
  const [x, y] = parsed.data.screenPosition.map((px) => px / pixelRatio);
  return x < 0 || y < 0 || x > screen.width || y > screen.height ? null : { x, y };
}

/** A Local's size in metres: its height, and how far across it stands on the floor (front to back and side to side). */
export type LocalSize = { height: number; footprint: number };

/** Every Local as AR shows it: its native 50 cm by 35 cm across at `LOCAL_SCALE`. */
export const LOCAL_SIZE: LocalSize = { height: LOCAL_HEIGHT * LOCAL_SCALE, footprint: 0.35 * LOCAL_SCALE };

/** The unit direction across the floor (x, z) from `from` to `to`, and how far; straight up or down, Viro's first forward (-z). */
function acrossFloor(from: Anchor, to: Anchor) {
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  const far = Math.hypot(dx, dz);
  return far > 0 ? { far, x: dx / far, z: dz / far } : { far, x: 0, z: -1 };
}

/**
 * Where a Local popping out of the object at `anchor` stands: on the anchor's floor height, pushed away from the
 * `camera` along the floor until its resting front is `POPOUT_CLEARANCE` from the lens and it spans at most `VIEW_FIT`
 * of the view's height. Then, while it's within a footprint of a Local already `standing`, it slides sideways (right
 * first, never further back, where the other Local would hide it). It never rescales the Local to fit: `size` is the
 * size AR shows it at (`LOCAL_SIZE`).
 */
export function popoutSpot(anchor: Anchor, camera: Anchor, standing: readonly Anchor[], size: LocalSize): Anchor {
  const floor = anchor[1];
  const below = floor - camera[1];
  const away = acrossFloor(camera, anchor);
  const inset = REST_FORWARD + size.footprint / 2;
  let reach = Math.max(away.far, POPOUT_CLEARANCE + inset);
  while (Math.atan2(below + size.height, reach - inset) - Math.atan2(below, reach - inset) > VIEW_FIT) reach += ROOM_STEP;
  const push = reach - away.far;
  const at = (side: number): Anchor => [anchor[0] + away.x * push - away.z * side, floor, anchor[2] + away.z * push + away.x * side];
  const crowded = (spot: Anchor) => standing.some((s) => Math.hypot(s[0] - spot[0], s[2] - spot[2]) < size.footprint);
  let spot = at(0);
  for (let i = 1; crowded(spot); i++) spot = at((i % 2 === 1 ? 1 : -1) * Math.ceil(i / 2) * ROOM_STEP);
  return spot;
}

/** The middle of a Local at rest: `REST_FORWARD` from its `spot` towards the `camera`, half its height up. */
export function restCentre(spot: Anchor, camera: Anchor): Anchor {
  const back = acrossFloor(spot, camera);
  return [spot[0] + back.x * REST_FORWARD, spot[1] + LOCAL_SIZE.height / 2, spot[2] + back.z * REST_FORWARD];
}

/** The camera's world position from `getCameraOrientationAsync()`, or `null` when it didn't resolve to one. */
export function cameraPosition(orientation: unknown): Anchor | null {
  const parsed = CameraOrientation.safeParse(orientation);
  return parsed.success ? parsed.data.position : null;
}

/** Whether a touch from `start` to `end` is a tap: short and still, not a drag or a long press. */
export function isTap(start: TouchPoint, end: TouchPoint): boolean {
  return Math.hypot(end.x - start.x, end.y - start.y) <= TAP_SLOP && end.time - start.time <= TAP_MAX_MS;
}
