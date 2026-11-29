// Freeing the map's Skia memory when it goes (#369): Skia's images and pictures hold GPU memory until they're
// disposed, and `useImage` never disposes, so without this they wait for the next GC, which may come after AR opens.
import { useEffect, useRef, useState } from "react";

type Disposable = { dispose(): void } | null | undefined;

/** Disposes `objects` (the latest of each) when the component unmounts, so their memory goes then and not at the next GC. */
export function useReleaseOnUnmount(...objects: Disposable[]): void {
  const held = useRef<Disposable[]>(objects);
  useEffect(() => {
    held.current = objects;
  });
  useEffect(
    () => () => {
      for (const object of held.current) object?.dispose();
    },
    [],
  );
}

/**
 * The Skia objects a component holds now, for `useReleaseReplaced`: `hold` takes the latest and disposes those it held
 * that aren't among them, `release` disposes the rest.
 */
export function releaser(): { hold(objects: readonly Disposable[]): void; release(): void } {
  let held = new Set<NonNullable<Disposable>>();
  return {
    hold(objects) {
      const now = new Set(objects.filter((object) => object != null));
      for (const object of held) if (!now.has(object)) object.dispose();
      held = now;
    },
    release() {
      for (const object of held) object.dispose();
      held = new Set();
    },
  };
}

/**
 * Disposes each of `objects` once the component has moved on from it (a memo made a new one, #467) and the last of
 * them when it unmounts, so a picture re-recorded every tick doesn't wait on a GC that native memory never triggers.
 * Pass only objects the component made itself, and don't pass them to `useReleaseOnUnmount` as well.
 */
export function useReleaseReplaced(...objects: Disposable[]): void {
  const [held] = useState(releaser);
  useEffect(() => held.hold(objects));
  useEffect(() => () => held.release(), [held]);
}
