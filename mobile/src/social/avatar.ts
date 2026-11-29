import type { Equipped } from "../api/shop";

/** A player's avatar (#439): the bust's colourway and the cosmetics it wears, by cosmetic id, in draw order. */
export type AvatarSpec = { colourway: string; cosmetics: string[] };

/** A cell of the avatar art, in art pixels: its top-left corner. */
export type AvatarCell = { x: number; y: number };

export function avatarFor(_playerId: string): AvatarSpec {
  throw new Error("not implemented");
}

export function avatarOf(_playerId: string, _equipped?: Equipped): AvatarSpec {
  throw new Error("not implemented");
}

export function avatarCells(_spec: AvatarSpec): AvatarCell[] {
  throw new Error("not implemented");
}

export function avatarZoom(_size: number, _ratio: number): { zoom: number; size: number } {
  throw new Error("not implemented");
}
