import type { ViroDetectionEvent } from "@reactvision/react-viro";
import type { Marker } from "../../../contracts/marker";
import { candidatesBySpecies, screenBox, type Box } from "./markers";

/** A species' box stays drawn for this long (ms) after its last "!" candidate. */
export const BOX_HOLD_MS = 1_000;

/** Each species' latest "!" candidate box (dp), and when it was seen (ms). */
export type Sightings = ReadonlyMap<string, { box: Box; at: number }>;

/** A box to draw around a "!"'s object, in dp. */
export type MarkerBox = { label: string; box: Box };

/** The sightings after one `onDetection` event at `now` (ms): each species' most confident "!" candidate (#228) replaces its box. */
export function seeBoxes(sightings: Sightings, event: ViroDetectionEvent, now: number): Sightings {
  const next = new Map(sightings);
  for (const [species, d] of candidatesBySpecies(event)) {
    const box = screenBox(d);
    if (box) next.set(species, { box, at: now });
  }
  return next;
}

/**
 * The boxes to draw at `now` (ms): one per detected "!", its species' latest candidate box, until the species has gone
 * `BOX_HOLD_MS` unseen. A tapped "!" has no detection, so no box; none while the "!"s are hidden (the Interact grab, #20).
 */
export function markerBoxes(scene: { markers: readonly Marker[]; markersVisible: boolean }, sightings: Sightings, now: number): MarkerBox[] {
  if (!scene.markersVisible) return [];
  return scene.markers.flatMap((m) => {
    const seen = m.source === "detected" ? sightings.get(m.label) : undefined;
    return seen && now - seen.at < BOX_HOLD_MS ? [{ label: m.label, box: seen.box }] : [];
  });
}
