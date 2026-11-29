import type { ImageSourcePropType } from "react-native";
import { cardSprites } from "../../assets/sprites";

/** A Local's card sprite, or `undefined` until the art pipeline ships one for it. */
export function localSprite(sprite: string): ImageSourcePropType | undefined {
  return Object.hasOwn(cardSprites, sprite) ? cardSprites[sprite] : undefined;
}
