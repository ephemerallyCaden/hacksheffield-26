import { z } from "zod";

/** One object from `ViroObjectDetector`'s `onDetections`, as typed in @reactvision/react-viro 3.3.0. */
export const DetectedObject = z.object({
  /** The detector's raw class name (`traffic cone`), never sent to the server. */
  label: z.string(),
  confidence: z.number().min(0).max(1),
  /** Normalised [0, 1] box. */
  boundingBox: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }),
  worldPosition: z.object({ x: z.number(), y: z.number(), z: z.number() }).optional(),
  /** Box in dp, aligned to the AR camera preview. */
  screenBoundingBox: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).optional(),
});

/** A recording of `onDetections` events, in the order the detector fired them (app-only). */
export const DetectionRecording = z.strictObject({
  /** True for a hand-made stand-in; a real device recording (#14) leaves this false or absent. */
  synthetic: z.boolean().optional(),
  note: z.string().optional(),
  /** The AR view's size in dp when recorded. */
  screen: z.strictObject({ width: z.number().positive(), height: z.number().positive() }),
  events: z.array(z.object({ detections: z.array(DetectedObject) })),
});
export type DetectionRecording = z.infer<typeof DetectionRecording>;
