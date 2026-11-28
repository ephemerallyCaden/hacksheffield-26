import { z } from "zod";

/** One faked position on the demo walk: `offsetMs` from the start of the walk, and a latitude and longitude. */
export type TrackPosition = { offsetMs: number; lat: number; lng: number };

/** The app's "Simulate walk" track (#158). App-only data: it is never sent to the server (P1). */
export type DemoTrack = TrackPosition[];

export const DemoTrack = z.custom<DemoTrack>(() => {
  throw new Error("not implemented");
});
