export type Size = { width: number; height: number };

/** The size to resize a grabbed AR view to: its longest side 1024 px, its aspect ratio kept; a smaller grab keeps its size. */
export function snapshotSize(source: Size): Size {
  void source;
  throw new Error("not implemented");
}

/** The `file://` URI of the JPEG `takeScreenshot` wrote, from its `{ success, url, errorCode }` result, or `null` when it failed. */
export function screenshotUri(result: unknown): string | null {
  void result;
  throw new Error("not implemented");
}
