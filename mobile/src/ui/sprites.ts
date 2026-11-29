import type { ImageSourcePropType } from "react-native";
import catalogue from "../../../catalogue/locals.v1.json";
import type { CatalogueEntry } from "../../../contracts/local-catalogue";
import { cardSprites } from "../../assets/sprites";

/** A Local's card sprite, or `undefined` until the art pipeline ships one for it. */
export function localSprite(sprite: string): ImageSourcePropType | undefined {
  return Object.hasOwn(cardSprites, sprite) ? cardSprites[sprite] : undefined;
}

/** The card sprite of the Local `localId`, by its catalogue entry's sprite (else its id), or `undefined` without one. */
export function spriteForLocal(localId: string): ImageSourcePropType | undefined {
  const entry = (catalogue as readonly CatalogueEntry[]).find((e) => e.id === localId);
  return localSprite(entry?.sprite ?? localId);
}
