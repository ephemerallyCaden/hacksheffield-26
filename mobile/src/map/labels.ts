/** A box on screen, in dp, y down. */
export type ScreenBox = { left: number; top: number; right: number; bottom: number };

/**
 * How far up (in dp, ≤ 0) to move a map label so the adventurer standing behind it stays visible: 0 when the label is
 * clear of the adventurer, else the shift that puts the label's bottom `gap` above the adventurer's head.
 */
export function clearOfPlayer(label: ScreenBox, player: ScreenBox, gap = 4): number {
  const overlaps =
    label.left < player.right && player.left < label.right && label.top < player.bottom && player.top - gap < label.bottom;
  return overlaps ? Math.min(0, player.top - gap - label.bottom) : 0;
}
