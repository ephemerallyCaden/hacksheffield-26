import { Atlas, Canvas, FilterMode, MipmapMode, Skia, useImage, type SkImage } from "@shopify/react-native-skia";
import React, { useEffect, useMemo } from "react";
import { PixelRatio, StyleSheet, View } from "react-native";
import { avatarCells, avatarZoom, BUST, type AvatarSpec } from "./avatar";

const NEAREST = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };

/** The avatars' art once it has loaded, kept while the app runs so a screen opened again draws its avatars at once. */
let loaded: SkImage | null = null;

/**
 * The avatars' art (`node tools/icons/build.mjs avatars`) for the screen that shows them: null until it has first
 * loaded, and if it can't load, the avatars stay blank with a log line (C2).
 */
export function useAvatarArt(): SkImage | null {
  const image = useImage(loaded ? null : require("../../assets/sprites/avatars/avatars.png"), (error) => {
    console.warn(`avatar: the avatar art didn't load, so the avatars are blank: ${String(error)}`);
  });
  useEffect(() => {
    if (image) loaded = image;
  }, [image]);
  return image ?? loaded;
}

type Props = {
  /** `useAvatarArt()`'s image. */
  art: SkImage | null;
  avatar: AvatarSpec;
  /** The room it has, in dp: the bust is drawn as large as fits at a whole-pixel zoom. */
  size: number;
};

/**
 * A player's bust (#439): world art on the paper, unboxed, drawn nearest-neighbour at a whole number of device pixels
 * per art pixel so it stays sharp. Decorative: the row or header around it names the player.
 */
export function PlayerAvatar({ art, avatar, size }: Props) {
  const ratio = PixelRatio.get();
  const { zoom, size: side } = avatarZoom(size, ratio);
  const sprites = useMemo(() => avatarCells(avatar).map(({ x, y }) => Skia.XYWHRect(x, y, BUST, BUST)), [avatar]);
  const transforms = useMemo(() => {
    const scale = Skia.RSXform(zoom / ratio, 0, 0, 0);
    return sprites.map(() => scale);
  }, [sprites, zoom, ratio]);
  return (
    <View style={[styles.room, { width: size, height: size }]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Canvas style={{ width: side, height: side }}>
        <Atlas image={art} sprites={sprites} transforms={transforms} sampling={NEAREST} />
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  room: { alignItems: "center", justifyContent: "center" },
});
