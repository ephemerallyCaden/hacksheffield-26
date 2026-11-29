import type { CosmeticSlot } from "../../../contracts/cosmetic";
import type { PlayerProfile } from "../../../contracts/player-profile";

/** One sprite of the character on the map, back to front: the base character (#102), then each cosmetic worn over it. */
export type CharacterLayer = { slot: "base"; sprite: "player" } | { slot: CosmeticSlot; cosmeticId: string; sprite: string };

/**
 * The character's sprite layers for what it wears (`PlayerProfile.equipped`), back to front: the base character, then
 * the outfit, the accessory and the hat. A slot left empty, or worn with a cosmetic the app doesn't know (not in the
 * catalogue in that slot, or with no sprite in `drawn`), shows the base character there.
 */
export function characterLayers(_equipped: PlayerProfile["equipped"], _drawn: ReadonlySet<string>): CharacterLayer[] {
  throw new Error("not implemented");
}
