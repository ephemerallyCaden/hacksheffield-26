import economy from "../../../catalogue/economy.v1.json";
import { Cosmetic, type CosmeticSlot } from "../../../contracts/cosmetic";
import type { PlayerProfile } from "../../../contracts/player-profile";

/** One sprite of the character on the map, back to front: the base character (#102), then each cosmetic worn over it. */
export type CharacterLayer = { slot: "base"; sprite: "player" } | { slot: CosmeticSlot; cosmeticId: string; sprite: string };

/** The cosmetics the shops sell (#232), by id, validated once. */
const COSMETICS = new Map(Cosmetic.array().parse(economy.cosmetics).map((cosmetic) => [cosmetic.id, cosmetic]));

/** The slots worn over the character, back to front: the outfit on the body, the accessory pinned on it, the hat on top. */
const WORN_ORDER: readonly CosmeticSlot[] = ["outfit", "accessory", "hat"];

/**
 * The character's sprite layers for what it wears (`PlayerProfile.equipped`), back to front: the base character, then
 * the outfit, the accessory and the hat. A slot left empty, or worn with a cosmetic the app doesn't know (not in the
 * catalogue in that slot, or with no sprite in `drawn`), shows the base character there.
 */
export function characterLayers(equipped: PlayerProfile["equipped"], drawn: ReadonlySet<string>): CharacterLayer[] {
  const worn = WORN_ORDER.flatMap((slot): CharacterLayer[] => {
    const cosmetic = COSMETICS.get(equipped?.[slot] ?? "");
    if (!cosmetic || cosmetic.slot !== slot || !drawn.has(cosmetic.sprite)) return [];
    return [{ slot, cosmeticId: cosmetic.id, sprite: cosmetic.sprite }];
  });
  return [{ slot: "base", sprite: "player" }, ...worn];
}
