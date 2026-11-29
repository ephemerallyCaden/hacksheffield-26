import { z } from "zod";

export type Size = { width: number; height: number };

/** An uploaded snapshot's longest side, in px (SPEC.md → AR). */
const LONGEST_SIDE = 1024;

/** What `takeScreenshot` resolves with on Android (`MediaCapture.encodeScreenshot`): `url` is an absolute path. */
const ScreenshotResult = z.object({ success: z.literal(true), url: z.string().min(1) });

/** The size to resize a grabbed AR view to: its longest side 1024 px, its aspect ratio kept; a smaller grab keeps its size. */
export function snapshotSize(source: Size): Size {
  const longest = Math.max(source.width, source.height);
  if (longest <= LONGEST_SIDE) return { width: source.width, height: source.height };
  const scale = LONGEST_SIDE / longest;
  return { width: Math.round(source.width * scale), height: Math.round(source.height * scale) };
}

/** The `file://` URI of the JPEG `takeScreenshot` wrote, from its `{ success, url, errorCode }` result, or `null` when it failed. */
export function screenshotUri(result: unknown): string | null {
  const parsed = ScreenshotResult.safeParse(result);
  if (!parsed.success) return null;
  const { url } = parsed.data;
  return url.includes("://") ? url : `file://${url}`;
}
