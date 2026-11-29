import { useImage, type SkImage } from "@shopify/react-native-skia";
import { useEffect, useMemo } from "react";
import type { CosmeticSlot } from "../../../contracts/cosmetic";
import { COSMETIC_ANCHOR, cosmeticSprites } from "../../assets/sprites/cosmetics";
import sheetJson from "../../assets/sprites/player-sprites.json";
import type { Sprite } from "../map/draw";
import type { Figure } from "../map/MapBoard";
import type { PlayerSheet } from "../map/player";
import { useReleaseOnUnmount } from "../render/release";
import { characterLayers, type CharacterLayer } from "./layers";
import { useEquipped } from "./worn";

const sheet = sheetJson as PlayerSheet;
/** The cosmetic sprites the app ships (#237). */
const DRAWN = new Set(Object.keys(cosmeticSprites));
/** The cosmetics are drawn on the idle clip's frame, so at its scale. */
const COSMETIC_SCALE = sheet.clips.idle.pixelsPerMetre ?? sheet.pixelsPerMetre;
/** Worn cosmetics already logged as not drawn, so each is logged once. */
const undrawn = new Set<string>();

/** The bundled image of the sprite worn in `slot` (a module number, under Metro), or null when nothing is. */
function sourceOf(layers: CharacterLayer[], slot: CosmeticSlot): number | null {
  const layer = layers.find((each) => each.slot === slot);
  const source = layer && cosmeticSprites[layer.sprite]?.source;
  return typeof source === "number" ? source : null;
}

const failed = (slot: CosmeticSlot) => () => console.warn(`map: the worn ${slot}'s sprite didn't load; the character shows without it`);

/**
 * The cosmetics the player wears (#235), back to front, each as its image and where it's drawn over `player` (posed as
 * `frame`): with its anchor on the player's point, at the idle frame's scale. Each is drawn for the idle frame facing
 * south only, so every other frame and facing wears it where it sits on that one.
 */
export function useWorn(player: Sprite, frame: { anchor: number[]; pixelsPerMetre?: number }): Figure[] {
  const equipped = useEquipped();
  const layers = useMemo(() => characterLayers(equipped, DRAWN), [equipped]);
  useEffect(() => {
    const shown = new Set(layers.map((layer) => ("cosmeticId" in layer ? layer.cosmeticId : null)));
    for (const id of Object.values(equipped ?? {})) {
      if (shown.has(id) || undrawn.has(id)) continue;
      undrawn.add(id);
      console.log(`map: no sprite for the worn cosmetic ${id}; the character shows without it`);
    }
  }, [equipped, layers]);
  const images: Record<CosmeticSlot, SkImage | null> = {
    outfit: useImage(sourceOf(layers, "outfit"), failed("outfit")),
    accessory: useImage(sourceOf(layers, "accessory"), failed("accessory")),
    hat: useImage(sourceOf(layers, "hat"), failed("hat")),
  };
  useReleaseOnUnmount(images.outfit, images.accessory, images.hat);

  const scale = player.scale ?? 1;
  const cosmeticScale = COSMETIC_SCALE && frame.pixelsPerMetre ? (scale * frame.pixelsPerMetre) / COSMETIC_SCALE : scale;
  const x = player.x + frame.anchor[0] * scale - COSMETIC_ANCHOR[0] * cosmeticScale;
  const y = player.y + frame.anchor[1] * scale - COSMETIC_ANCHOR[1] * cosmeticScale;
  return layers.flatMap((layer) => {
    const image = layer.slot === "base" ? null : images[layer.slot];
    const box = cosmeticSprites[layer.sprite]?.box;
    if (!image || !box) return [];
    const rect = { x: box.x, y: box.y, w: box.width, h: box.height };
    return [{ image, sprite: { rect, x: x + box.x * cosmeticScale, y: y + box.y * cosmeticScale, scale: cosmeticScale } }];
  });
}
