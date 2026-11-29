import { areNeighborCells, gridDistance } from "h3-js";

/** One speech bubble for a connected group of hint (or dead-zone) hexes: `id` names the group, `cell` is where it stands. */
export type GroupBubble = { id: string; cell: string };

/** Hexes apart, or Infinity when h3 can't say (cells too far apart, or across a pentagon). */
function hexesApart(a: string, b: string): number {
  try {
    return gridDistance(a, b);
  } catch {
    return Infinity;
  }
}

function touching(a: string, b: string): boolean {
  try {
    return areNeighborCells(a, b);
  } catch {
    return false;
  }
}

/**
 * One bubble per connected group of `cells`, on the group's hex nearest the `player`'s cell, so a cluster of hints round
 * the player shows one "Uncharted?" rather than five (#344). A group's `id` is its first cell in sort order, so it stays
 * the same as the player moves and its bubble doesn't show again.
 */
export function hintBubbles(cells: Iterable<string>, player: string): GroupBubble[] {
  const all = [...new Set(cells)].sort();
  const grouped = new Set<string>();
  const bubbles: GroupBubble[] = [];
  for (const first of all) {
    if (grouped.has(first)) continue;
    const group = [first];
    grouped.add(first);
    for (let i = 0; i < group.length; i++) {
      for (const cell of all) {
        if (!grouped.has(cell) && touching(group[i]!, cell)) {
          grouped.add(cell);
          group.push(cell);
        }
      }
    }
    const nearest = group.reduce((best, cell) => (hexesApart(cell, player) < hexesApart(best, player) ? cell : best));
    bubbles.push({ id: first, cell: nearest });
  }
  return bubbles;
}
