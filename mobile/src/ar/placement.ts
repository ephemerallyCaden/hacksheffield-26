import type { ViroDetectionEvent } from "@reactvision/react-viro";
import { z } from "zod";
import type { Marker } from "../../../contracts/marker";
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

const Vec3 = z.tuple([z.number(), z.number(), z.number()]);

/** The fields we read from Viro's hit-test results; the Android bridge also sends `type`, `rotation`, `scale` and `_hitResultId`. */
const HitTestResults = z.array(z.object({ transform: z.object({ position: Vec3 }) }));

/** What `arSceneNavigator.project(point)` resolves to on Android: the point on screen, in px. */
const Projection = z.object({ screenPosition: z.tuple([z.number(), z.number()]) });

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

/** Adds a marker unless its species already has one; returns the same array when nothing is added. */
export function addMarker(markers: Marker[], marker: Marker): Marker[] {
  return markers.some((m) => m.label === marker.label) ? markers : [...markers, marker];
}

/** Where each marker's "!" is on screen now (dp), from `project()` results (px); a "!" that didn't project is left out. */
function onScreen<M>(projected: { marker: M; projection: unknown }[], pixelRatio: number): { marker: M; x: number; y: number }[] {
  return projected.flatMap(({ marker, projection }) => {
    const parsed = Projection.safeParse(projection);
    if (!parsed.success) return [];
    const [x, y] = parsed.data.screenPosition.map((px) => px / pixelRatio);
    return [{ marker, x, y }];
  });
}

/**
 * What a tap acts on (#19): the marker whose "!" projects nearest the tap (dp) within `MARKER_TAP_RADIUS`, from
 * `project()` results (px), or `null`. A tap anywhere else does nothing: only the detector places a "!".
 */
export function tapTarget<M>(tap: Point, projected: { marker: M; projection: unknown }[], pixelRatio: number): M | null {
  let best: M | null = null;
  let bestDistance = MARKER_TAP_RADIUS;
  for (const { marker, x, y } of onScreen(projected, pixelRatio)) {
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
  const inView = onScreen(projected, pixelRatio)
    .filter(({ x, y }) => x >= 0 && y >= 0 && x <= screen.width && y <= screen.height)
    .map(({ marker, x, y }) => ({ marker, confidence: marker.confidence, box: { x, y, width: 0, height: 0 } }));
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

/** Whether a touch from `start` to `end` is a tap: short and still, not a drag or a long press. */
export function isTap(start: TouchPoint, end: TouchPoint): boolean {
  return Math.hypot(end.x - start.x, end.y - start.y) <= TAP_SLOP && end.time - start.time <= TAP_MAX_MS;
}
