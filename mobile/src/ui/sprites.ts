import type { ImageSourcePropType } from "react-native";

/** The card sprites shipped in the app (`mobile/assets/sprites`), by catalogue sprite name (= the catalogue id). */
const SPRITES: Partial<Record<string, ImageSourcePropType>> = {
  "flower-plant": require("../../assets/sprites/flower-plant.png"),
  oddity: require("../../assets/sprites/oddity.png"),
  "potted-plant": require("../../assets/sprites/potted-plant.png"),
  "rubber-duck": require("../../assets/sprites/rubber-duck.png"),
  "street-furniture": require("../../assets/sprites/street-furniture.png"),
  "traffic-cone": require("../../assets/sprites/traffic-cone.png"),
};

/** A Local's card sprite, or `undefined` until the art pipeline ships one for it. */
export function localSprite(sprite: string): ImageSourcePropType | undefined {
  return SPRITES[sprite];
}
