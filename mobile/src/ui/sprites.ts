import type { ImageSourcePropType } from "react-native";

/** The card sprites shipped in the app (`mobile/assets/sprites`), by catalogue sprite name (= the catalogue id). */
const SPRITES: Partial<Record<string, ImageSourcePropType>> = {
  cat: require("../../assets/sprites/cat.png"),
  "cathedral-angel": require("../../assets/sprites/cathedral-angel.png"),
  "cathedral-golem": require("../../assets/sprites/cathedral-golem.png"),
  "christmas-lights": require("../../assets/sprites/christmas-lights.png"),
  "flower-bluebell": require("../../assets/sprites/flower-bluebell.png"),
  "flower-daffodil": require("../../assets/sprites/flower-daffodil.png"),
  "flower-dandelion": require("../../assets/sprites/flower-dandelion.png"),
  "flower-foxglove": require("../../assets/sprites/flower-foxglove.png"),
  "flower-plant": require("../../assets/sprites/flower-plant.png"),
  "flower-poppy": require("../../assets/sprites/flower-poppy.png"),
  oddity: require("../../assets/sprites/oddity.png"),
  "potted-plant": require("../../assets/sprites/potted-plant.png"),
  "rubber-duck": require("../../assets/sprites/rubber-duck.png"),
  "street-furniture": require("../../assets/sprites/street-furniture.png"),
  "street-piano": require("../../assets/sprites/street-piano.png"),
  "traffic-cone": require("../../assets/sprites/traffic-cone.png"),
};

/** A Local's card sprite, or `undefined` until the art pipeline ships one for it. */
export function localSprite(sprite: string): ImageSourcePropType | undefined {
  return SPRITES[sprite];
}
