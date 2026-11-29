// Freeing the map's Skia memory when it goes (#369): Skia's images and pictures hold GPU memory until they're
// disposed, and `useImage` never disposes, so without this they wait for the next GC, which may come after AR opens.
import { useEffect, useRef } from "react";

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
  throw new Error("not implemented");
}
