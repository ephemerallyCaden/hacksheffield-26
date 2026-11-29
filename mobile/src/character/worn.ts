import { useSyncExternalStore } from "react";
import { CosmeticSlot } from "../../../contracts/cosmetic";
import type { PlayerProfile } from "../../../contracts/player-profile";

type Equipped = PlayerProfile["equipped"];

/** What the player wears: from the profile the map last loaded, or from "Wear" in the shop (#234) as soon as it answers. */
let worn: Equipped;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Dresses the character on the map in `equipped` (`PlayerProfile.equipped`). */
export function wear(equipped: Equipped): void {
  if (CosmeticSlot.options.every((slot) => equipped?.[slot] === worn?.[slot])) return;
  worn = equipped;
  listeners.forEach((listener) => listener());
}

/** What the character on the map wears, kept up to date. */
export function useEquipped(): Equipped {
  return useSyncExternalStore(subscribe, () => worn);
}
