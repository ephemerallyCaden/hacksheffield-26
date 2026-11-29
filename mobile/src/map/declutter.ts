import type { ScreenBox } from "./labels";

/** A label on screen: higher `priority` is placed first and keeps its spot; `rect` is where it wants to stand. */
export type Placeable = { id: string; priority: number; rect: ScreenBox };

/** The space left between a moved label and what it moved clear of. */
const GAP = 4;
/** How many new spots a label tries above what it hits, then below, before it is hidden. */
const TRIES = 3;

const overlaps = (a: ScreenBox, b: ScreenBox) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const shifted = (rect: ScreenBox, dy: number): ScreenBox => ({ ...rect, top: rect.top + dy, bottom: rect.bottom + dy });

/**
 * The shift that puts `rect` clear of everything `taken`: its own spot, else just above the highest box it hits (then
 * the next), else just below; never more than two of its heights away, so it still reads as its place's label.
 * Undefined when nowhere fits.
 */
function shiftClear(rect: ScreenBox, taken: readonly ScreenBox[]): number | undefined {
  const most = 2 * (rect.bottom - rect.top);
  for (const direction of [-1, 1]) {
    let dy = 0;
    for (let i = 0; i < TRIES; i++) {
      const hits = taken.filter((box) => overlaps(shifted(rect, dy), box));
      if (hits.length === 0) return dy;
      dy = direction < 0 ? Math.min(...hits.map((box) => box.top)) - GAP - rect.bottom : Math.max(...hits.map((box) => box.bottom)) + GAP - rect.top;
      if (Math.abs(dy) > most) break;
    }
  }
  return undefined;
}

/**
 * Places labels so none overlaps another or the chrome (`obstacles`: the HUD, chips and sheet, the player). In priority
 * order each label keeps its spot, or moves up or down clear of what it hits, or is hidden. Returns the vertical shift
 * (dp) of each label shown; a hidden label is missing.
 */
export function declutter(labels: readonly Placeable[], obstacles: readonly ScreenBox[]): Map<string, number> {
  const taken = [...obstacles];
  const shifts = new Map<string, number>();
  for (const label of [...labels].sort((a, b) => b.priority - a.priority)) {
    const dy = shiftClear(label.rect, taken);
    if (dy === undefined) continue;
    shifts.set(label.id, dy);
    taken.push(shifted(label.rect, dy));
  }
  return shifts;
}
