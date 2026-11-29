import layout from "../../assets/sprites/avatars/avatars.json";
import type { CosmeticSlot } from "../../../contracts/cosmetic";
import type { Equipped } from "../api/shop";
import { seedFor } from "../ui/wobble";

/** A player's avatar (#439): the bust's colourway and the cosmetics it wears, by cosmetic id, in draw order. */
export type AvatarSpec = { colourway: string; cosmetics: string[] };

/** A cell of the avatar art, in art pixels: its top-left corner. */
export type AvatarCell = { x: number; y: number };

/** The bust's side, in art pixels (`node tools/icons/build.mjs avatars`). */
export const BUST = layout.bust;

const COLOURWAYS: Record<string, AvatarCell> = layout.colourways;
const COSMETICS: Record<string, AvatarCell & { slot: string }> = layout.cosmetics;
/** The player's own colours, with nothing on: what an avatar falls back to. */
const BASE = "base";
/** The slots, in the order they're drawn: a hat or hood over an outfit's collar, a brooch over an outfit. */
const DRAW_ORDER: readonly CosmeticSlot[] = ["outfit", "hat", "accessory"];

const inSlot = (slot: CosmeticSlot) => Object.keys(COSMETICS).filter((id) => COSMETICS[id]!.slot === slot);
const HATS = inSlot("hat");
const ACCESSORIES = inSlot("accessory");

/** A 32-bit hash of `text`: FNV-1a, then MurmurHash3's finaliser, so ids that differ by a character land far apart. */
function hash(text: string): number {
  let h = seedFor(text);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * The look `playerId` always gets, from the id alone: any colourway, then no hat or one of the hats and hoods, then no
 * brooch or one of them.
 */
export function avatarFor(playerId: string): AvatarSpec {
  let h = hash(`avatar:${playerId}`);
  /** One of `options` (or none, at index `options.length`), from the hash's next digit in base `count`. */
  const pick = (options: string[], count: number) => {
    const choice = options[h % count];
    h = Math.floor(h / count);
    return choice;
  };
  const colourway = pick(Object.keys(COLOURWAYS), Object.keys(COLOURWAYS).length)!;
  const cosmetics = [pick(HATS, HATS.length + 1), pick(ACCESSORIES, ACCESSORIES.length + 1)];
  return { colourway, cosmetics: cosmetics.filter((id) => id !== undefined) };
}

/**
 * `playerId`'s avatar. For `me`, the phone's own player, it's their colourway wearing `equipped` when the client knows
 * what they're wearing; otherwise their own look.
 */
export function avatarOf(playerId: string, me?: string | null, equipped?: Equipped): AvatarSpec {
  const look = avatarFor(playerId);
  if (playerId !== me || !equipped) return look;
  return { colourway: look.colourway, cosmetics: DRAW_ORDER.flatMap((slot) => equipped[slot] ?? []) };
}

const unknown = new Set<string>();

/**
 * The cells to draw, in order: the colourway's bust, then each cosmetic's layer. A colourway or cosmetic with no art
 * (an app older than the catalogue) draws the base bust instead, with a log line the first time (C2).
 */
export function avatarCells({ colourway, cosmetics }: AvatarSpec): AvatarCell[] {
  const missing = [...(Object.hasOwn(COLOURWAYS, colourway) ? [] : [colourway]), ...cosmetics.filter((id) => !Object.hasOwn(COSMETICS, id))];
  if (missing.length === 0) return [COLOURWAYS[colourway]!, ...cosmetics.map((id) => COSMETICS[id]!)];
  const variant = [colourway, ...cosmetics].join(" + ");
  if (!unknown.has(variant)) console.warn(`avatar: no art for ${missing.join(", ")} (in ${variant}); drawing the base bust`);
  unknown.add(variant);
  return [COLOURWAYS[BASE]!];
}

/**
 * The bust drawn about `size` dp across at `ratio` device pixels per dp: `zoom` device pixels per art pixel, as many
 * whole ones as fit (at least one), so nearest-neighbour sampling keeps every pixel sharp, and its `size` in dp.
 */
export function avatarZoom(size: number, ratio: number): { zoom: number; size: number } {
  const zoom = Math.max(1, Math.floor((size * ratio) / BUST));
  return { zoom, size: (BUST * zoom) / ratio };
}
