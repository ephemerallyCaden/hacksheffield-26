/** One speech bubble for a connected group of hint (or dead-zone) hexes: `id` names the group, `cell` is where it stands. */
export type GroupBubble = { id: string; cell: string };

/**
 * One bubble per connected group of `cells`, on the group's hex nearest the `player`'s cell, so a cluster of hints round
 * the player shows one "Uncharted?" rather than five (#344). A group keeps its `id` as the player moves.
 */
export function hintBubbles(cells: Iterable<string>, player: string): GroupBubble[] {
  void cells;
  void player;
  throw new Error("not implemented");
}
